"""
AuraOS — MCP System Tools: Hardware & Process Monitoring
"""

import platform
import psutil


def get_system_info() -> dict:
    """Return a full snapshot of CPU, RAM, disk, and GPU usage. Risk: LOW."""
    try:
        info = {
            "success": True,
            "platform": platform.system(),
            "cpu": {
                "percent":        psutil.cpu_percent(interval=0.5),
                "logical_cores":  psutil.cpu_count(logical=True),
                "physical_cores": psutil.cpu_count(logical=False),
                "freq_mhz":       psutil.cpu_freq().current if psutil.cpu_freq() else None,
            },
            "ram": {
                "total_gb":     round(psutil.virtual_memory().total / (1024**3), 2),
                "used_gb":      round(psutil.virtual_memory().used  / (1024**3), 2),
                "available_gb": round(psutil.virtual_memory().available / (1024**3), 2),
                "percent":      psutil.virtual_memory().percent,
            },
            "disk": [],
            "gpu": _get_gpu_info(),
        }

        # Disk partitions
        for partition in psutil.disk_partitions(all=False):
            try:
                usage = psutil.disk_usage(partition.mountpoint)
                info["disk"].append({
                    "device":     partition.device,
                    "mountpoint": partition.mountpoint,
                    "total_gb":   round(usage.total / (1024**3), 2),
                    "used_gb":    round(usage.used  / (1024**3), 2),
                    "free_gb":    round(usage.free  / (1024**3), 2),
                    "percent":    usage.percent,
                })
            except (PermissionError, SystemError, OSError):
                continue

        return info

    except Exception as e:
        print(f"SYSTEM TOOL ERROR: {str(e)}")
        return {"success": False, "error": str(e)}

def get_thermal_data() -> dict:
    """Return CPU and GPU temperatures. Risk: LOW."""
    result = {"success": True, "cpu_temps": [], "gpu_temps": []}

    # CPU temperatures via psutil
    try:
        temps = psutil.sensors_temperatures()
        if temps:
            for sensor_name, entries in temps.items():
                for entry in entries:
                    result["cpu_temps"].append({
                        "sensor": sensor_name,
                        "label":  entry.label or "N/A",
                        "current_c": entry.current,
                        "high_c":    entry.high,
                        "critical_c": entry.critical,
                    })
        else:
            result["cpu_temps"] = [{"note": "Temperature sensors not available on this OS (Windows requires third-party tools)."}]
    except AttributeError:
        result["cpu_temps"] = [{"note": "psutil.sensors_temperatures not supported on this platform."}]

    # GPU temperatures via pynvml
    result["gpu_temps"] = _get_gpu_temps()

    return result


def list_processes(sort_by: str = "cpu") -> dict:
    """Return all running processes sorted by CPU%, memory%, or name. Risk: LOW."""
    try:
        processes = []
        for proc in psutil.process_iter(["pid", "name", "cpu_percent", "memory_percent", "status"]):
            try:
                processes.append({
                    "pid":        proc.info["pid"],
                    "name":       proc.info["name"],
                    "cpu_pct":    round(proc.info["cpu_percent"] or 0.0, 2),
                    "mem_pct":    round(proc.info["memory_percent"] or 0.0, 2),
                    "status":     proc.info["status"],
                })
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue

        sort_key = {"cpu": "cpu_pct", "memory": "mem_pct", "name": "name"}.get(sort_by, "cpu_pct")
        processes.sort(key=lambda x: x[sort_key], reverse=(sort_by != "name"))

        return {
            "success":   True,
            "count":     len(processes),
            "sort_by":   sort_by,
            "processes": processes,
        }
    except Exception as e:
        return {"error": str(e), "success": False}


def kill_process(pid: int, force: bool = False) -> dict:
    """
    Terminate a process by PID. Risk: HIGH.
    This function only runs after explicit human approval.
    """
    try:
        proc = psutil.Process(pid)
        name = proc.name()

        if force:
            proc.kill()   # SIGKILL
            method = "SIGKILL (force)"
        else:
            proc.terminate()  # SIGTERM
            method = "SIGTERM (graceful)"

        return {
            "success": True,
            "pid":     pid,
            "name":    name,
            "method":  method,
        }
    except psutil.NoSuchProcess:
        return {"error": f"Process {pid} does not exist.", "success": False}
    except psutil.AccessDenied:
        return {"error": f"Access denied when trying to terminate PID {pid}.", "success": False}
    except Exception as e:
        return {"error": str(e), "success": False}


# ── Private helpers ────────────────────────────────────────────────────────────

def _get_gpu_info() -> list:
    """Try pynvml for NVIDIA GPU info. Falls back gracefully."""
    try:
        import pynvml
        pynvml.nvmlInit()
        device_count = pynvml.nvmlDeviceGetCount()
        gpus = []
        
        for i in range(device_count):
            try:
                handle = pynvml.nvmlDeviceGetHandleByIndex(i)
                
                # Name — may return bytes or fail with format errors
                try:
                    name = pynvml.nvmlDeviceGetName(handle)
                    if isinstance(name, bytes):
                        name = name.decode("utf-8", errors="replace")
                except Exception:
                    name = f"GPU {i}"
                
                # Memory info
                try:
                    mem_info = pynvml.nvmlDeviceGetMemoryInfo(handle)
                    vram_used = round(mem_info.used / (1024**2), 1)
                    vram_total = round(mem_info.total / (1024**2), 1)
                except Exception:
                    vram_used = 0
                    vram_total = 0
                
                # Utilization
                try:
                    util = pynvml.nvmlDeviceGetUtilizationRates(handle)
                    util_pct = util.gpu
                except Exception:
                    util_pct = 0
                
                gpus.append({
                    "index": i,
                    "name": name,
                    "util_pct": util_pct,
                    "vram_used_mb": vram_used,
                    "vram_total_mb": vram_total,
                })
            except Exception:
                gpus.append({"index": i, "name": f"GPU {i}", "note": "Partial info unavailable"})
            
        pynvml.nvmlShutdown()
        return gpus
        
    except Exception as e:
        # If the library isn't installed or the GPU isn't found, fail safely.
        return [{"note": f"GPU info unavailable: {e}"}]

def _get_gpu_temps() -> list:
    """Try pynvml for GPU temperatures."""
    try:
        import pynvml
        pynvml.nvmlInit()
        device_count = pynvml.nvmlDeviceGetCount()
        temps = []
        for i in range(device_count):
            handle = pynvml.nvmlDeviceGetHandleByIndex(i)
            temp_c = pynvml.nvmlDeviceGetTemperature(handle, pynvml.NVML_TEMPERATURE_GPU)
            name = pynvml.nvmlDeviceGetName(handle)
            temps.append({"index": i, "name": name, "temp_c": temp_c})
        pynvml.nvmlShutdown()
        return temps
    except Exception:
        return [{"note": "GPU temperature unavailable."}]
