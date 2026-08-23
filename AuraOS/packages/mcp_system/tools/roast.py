import psutil
import platform
import os

def get_system_roast_stats() -> dict:
    """Collects system stats (CPU, RAM, Disk, active processes) to be roasted by the AI."""
    try:
        cpu_usage = psutil.cpu_percent(interval=1)
        
        mem = psutil.virtual_memory()
        ram_total = round(mem.total / (1024**3), 2)
        ram_used = round(mem.used / (1024**3), 2)
        ram_percent = mem.percent
        
        disk = psutil.disk_usage('/')
        disk_total = round(disk.total / (1024**3), 2)
        disk_free = round(disk.free / (1024**3), 2)
        disk_percent = disk.percent
        
        # Get top 5 RAM hogging processes
        processes = []
        for proc in psutil.process_iter(['name', 'memory_percent']):
            try:
                processes.append(proc.info)
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                pass
                
        top_procs = sorted([p for p in processes if p['memory_percent'] is not None], 
                           key=lambda x: x['memory_percent'], reverse=True)[:5]
        
        top_proc_names = [f"{p['name']} ({round(p['memory_percent'], 1)}%)" for p in top_procs]
        
        os_info = platform.system() + " " + platform.release()

        stats_string = (
            f"OS: {os_info}\n"
            f"CPU Usage: {cpu_usage}%\n"
            f"RAM: {ram_used}GB / {ram_total}GB used ({ram_percent}%)\n"
            f"Disk: {disk_free}GB free of {disk_total}GB ({disk_percent}% full)\n"
            f"Top RAM Hogs: {', '.join(top_proc_names)}"
        )
        
        return {
            "success": True, 
            "system_stats": stats_string,
            "instruction_for_llm": "Read the system_stats above. You must aggressively and sarcastically roast the user's computer habits. Make fun of their open apps, lack of RAM, or disk space. Be funny, mean, and technically accurate."
        }
    except Exception as e:
        return {"success": False, "error": str(e)}
