"""
AuraOS — MCP System Tools: Advanced Windows Automation
Contains robust Python wrappers for native Windows operations.
"""

import os
import subprocess
import ctypes
import winreg

def _run_ps(cmd: str) -> str:
    """Helper to run a PowerShell command and return stdout."""
    try:
        result = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", cmd],
            capture_output=True, text=True, check=True
        )
        return result.stdout.strip()
    except subprocess.CalledProcessError as e:
        raise Exception(f"Command failed: {e.stderr.strip() or e.stdout.strip() or str(e)}")

# ── 1. Wallpaper ────────────────────────────────────────────────────────────
def set_desktop_wallpaper(image_path: str) -> dict:
    """Change the Windows desktop wallpaper. Risk: HIGH."""
    try:
        if not os.path.isabs(image_path):
            image_path = os.path.abspath(image_path)
        if not os.path.exists(image_path):
            return {"success": False, "error": f"File not found: {image_path}"}
        
        # SPI_SETDESKWALLPAPER = 20
        result = ctypes.windll.user32.SystemParametersInfoW(20, 0, image_path, 3)
        if result:
            return {"success": True, "message": f"Wallpaper set to {image_path}"}
        return {"success": False, "error": "SystemParametersInfoW failed."}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 2. Uninstall Application ────────────────────────────────────────────────
def uninstall_application(app_name: str) -> dict:
    """Uninstall software via WMI (Win32_Product). Risk: HIGH."""
    try:
        # Note: Win32_Product can be slow. Winget is an alternative.
        ps_cmd = f"Get-WmiObject -Class Win32_Product | Where-Object Name -match '{app_name}' | Invoke-WmiMethod -Name Uninstall"
        out = _run_ps(ps_cmd)
        return {"success": True, "message": f"Uninstall triggered for {app_name}.", "details": out}
    except Exception as e:
        # Fallback to winget if WMI fails or app not found in WMI
        try:
            out = _run_ps(f"winget uninstall --name '{app_name}' --silent")
            return {"success": True, "message": f"Uninstall triggered for {app_name} via winget.", "details": out}
        except Exception as e2:
            return {"success": False, "error": str(e), "winget_error": str(e2)}

# ── 3. Brightness ───────────────────────────────────────────────────────────
def set_display_brightness(level: int) -> dict:
    """Set screen brightness (0-100). Risk: MEDIUM."""
    try:
        level = max(0, min(100, int(level)))
        ps_cmd = f"(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1,{level})"
        _run_ps(ps_cmd)
        return {"success": True, "message": f"Brightness set to {level}%."}
    except Exception as e:
        return {"success": False, "error": f"Failed to set brightness (not supported on all external monitors): {str(e)}"}

# ── 4. Volume ───────────────────────────────────────────────────────────────
def set_system_volume(level: int = None, mute: bool = None) -> dict:
    """Set master volume (0-100) or mute state. Risk: MEDIUM."""
    try:
        # Using a tiny inline C# script via PowerShell is the most reliable way without external pycaw dependency
        script = """
        Add-Type -TypeDefinition @'
        using System.Runtime.InteropServices;
        [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        public interface IAudioEndpointVolume {
            int f(); int g(); int h(); int i();
            int SetMasterVolumeLevelScalar(float fLevel, System.Guid pguidEventContext);
            int j();
            int GetMasterVolumeLevelScalar(out float pfLevel);
            int k(); int l(); int m(); int n();
            int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, System.Guid pguidEventContext);
            int GetMute(out bool pbMute);
        }
        [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        public interface IMMDevice {
            int Activate(ref System.Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev);
        }
        [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        public interface IMMDeviceEnumerator {
            int f();
            int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
        }
        [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] public class MMDeviceEnumeratorComObject { }
        public class Audio {
            public static IAudioEndpointVolume Vol() {
                var enumerator = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
                IMMDevice dev = null;
                Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out dev));
                IAudioEndpointVolume epv = null;
                var epvid = typeof(IAudioEndpointVolume).GUID;
                Marshal.ThrowExceptionForHR(dev.Activate(ref epvid, 23, 0, out epv));
                return epv;
            }
            public static void SetVol(float v) { Vol().SetMasterVolumeLevelScalar(v, System.Guid.Empty); }
            public static void SetMute(bool m) { Vol().SetMute(m, System.Guid.Empty); }
        }
'@
        """
        
        commands = [script]
        if level is not None:
            lvl = max(0, min(100, int(level))) / 100.0
            commands.append(f"[Audio]::SetVol({lvl})")
        if mute is not None:
            mute_str = "$true" if mute else "$false"
            commands.append(f"[Audio]::SetMute({mute_str})")
            
        _run_ps("\n".join(commands))
        
        msg = []
        if level is not None: msg.append(f"Volume set to {level}%")
        if mute is not None: msg.append("Muted" if mute else "Unmuted")
        
        return {"success": True, "message": " and ".join(msg)}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 5. Wireless Network ─────────────────────────────────────────────────────
def get_wireless_network_status() -> dict:
    """Get current Wi-Fi connection details. Risk: LOW."""
    try:
        out = _run_ps("netsh wlan show interfaces")
        return {"success": True, "details": out}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 6. Windows Updates ──────────────────────────────────────────────────────
def manage_windows_updates(action: str = "check") -> dict:
    """Check or install Windows Updates. Risk: HIGH."""
    try:
        if action == "check":
            # Just use COM to search for updates
            ps_cmd = "$Session = New-Object -ComObject Microsoft.Update.Session; $Searcher = $Session.CreateUpdateSearcher(); $Result = $Searcher.Search('IsInstalled=0'); $Result.Updates | Select-Object Title"
            out = _run_ps(ps_cmd)
            return {"success": True, "pending_updates": out or "System is up to date."}
        else:
            return {"success": False, "error": "Automated installation via COM requires elevated privileges and complex scripting. Please run 'Start-Process ms-settings:windowsupdate' instead."}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 7. Windows Services ─────────────────────────────────────────────────────
def manage_windows_services(service_name: str, action: str) -> dict:
    """Start, stop, or restart a Windows service. Risk: HIGH."""
    try:
        if action not in ["start", "stop", "restart"]:
            return {"success": False, "error": "Action must be start, stop, or restart"}
        
        ps_cmd = f"{action.capitalize()}-Service -Name '{service_name}'"
        _run_ps(ps_cmd)
        return {"success": True, "message": f"Service {service_name} successfully {action}ed."}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 8. Firewall Rules ───────────────────────────────────────────────────────
def manage_firewall_rules(rule_name: str, action: str, port: int = None, protocol: str = "TCP") -> dict:
    """Add or remove a firewall rule. Risk: HIGH."""
    try:
        if action == "add":
            if not port: return {"success": False, "error": "Port is required to add a rule"}
            cmd = f"netsh advfirewall firewall add rule name='{rule_name}' dir=in action=allow protocol={protocol} localport={port}"
        elif action == "remove":
            cmd = f"netsh advfirewall firewall delete rule name='{rule_name}'"
        else:
            return {"success": False, "error": "Action must be add or remove"}
            
        out = _run_ps(cmd)
        return {"success": True, "message": f"Firewall rule {action}ed.", "details": out}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 9. Get Startup Programs ─────────────────────────────────────────────────
def get_startup_programs() -> dict:
    """List applications that start on boot. Risk: LOW."""
    try:
        programs = []
        reg_path = r"Software\\Microsoft\\Windows\\CurrentVersion\\Run"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, reg_path) as key:
            try:
                i = 0
                while True:
                    name, value, _ = winreg.EnumValue(key, i)
                    programs.append({"name": name, "command": value})
                    i += 1
            except OSError:
                pass
        return {"success": True, "programs": programs}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 10. Manage Startup Programs ─────────────────────────────────────────────
def manage_startup_programs(action: str, name: str, command: str = None) -> dict:
    """Add or remove a program from Windows startup. Risk: HIGH."""
    try:
        reg_path = r"Software\\Microsoft\\Windows\\CurrentVersion\\Run"
        if action == "add":
            if not command: return {"success": False, "error": "Command is required to add."}
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, reg_path, 0, winreg.KEY_WRITE) as key:
                winreg.SetValueEx(key, name, 0, winreg.REG_SZ, command)
            return {"success": True, "message": f"Added {name} to startup."}
        elif action == "remove":
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, reg_path, 0, winreg.KEY_WRITE) as key:
                winreg.DeleteValue(key, name)
            return {"success": True, "message": f"Removed {name} from startup."}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 11. Clear System Cache ──────────────────────────────────────────────────
def clear_system_cache() -> dict:
    """Clears Windows Temp directory to free space. Risk: MEDIUM."""
    try:
        temp_dir = os.environ.get('TEMP', r'C:\\Windows\\Temp')
        # Use PowerShell to forcefully delete contents without confirming, ignoring errors
        ps_cmd = f"Remove-Item -Path '{temp_dir}\\*' -Recurse -Force -ErrorAction SilentlyContinue"
        _run_ps(ps_cmd)
        return {"success": True, "message": "System temp cache cleared."}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 12. Get Battery Status ──────────────────────────────────────────────────
def get_battery_status() -> dict:
    """Get laptop battery percentage and health. Risk: LOW."""
    try:
        import psutil
        battery = psutil.sensors_battery()
        if battery:
            return {
                "success": True,
                "percent": battery.percent,
                "plugged_in": battery.power_plugged,
                "time_left_mins": battery.secsleft / 60 if not battery.power_plugged else "N/A"
            }
        return {"success": False, "error": "No battery detected (desktop PC?)."}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 13. Manage Local Users ──────────────────────────────────────────────────
def manage_local_users(action: str, username: str = None, password: str = None) -> dict:
    """List, add, or delete local Windows users. Risk: HIGH."""
    try:
        if action == "list":
            out = _run_ps("Get-LocalUser | Select-Object Name, Enabled, Description | ConvertTo-Json")
            import json
            return {"success": True, "users": json.loads(out) if out else []}
        elif action == "add":
            if not username or not password: return {"success": False, "error": "Username and password required"}
            ps_cmd = f"$Password = ConvertTo-SecureString '{password}' -AsPlainText -Force; New-LocalUser -Name '{username}' -Password $Password"
            _run_ps(ps_cmd)
            return {"success": True, "message": f"User {username} created."}
        elif action == "remove":
            if not username: return {"success": False, "error": "Username required"}
            _run_ps(f"Remove-LocalUser -Name '{username}'")
            return {"success": True, "message": f"User {username} deleted."}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 14. Flush DNS ───────────────────────────────────────────────────────────
def flush_dns_cache() -> dict:
    """Flushes the Windows DNS resolver cache. Risk: LOW."""
    try:
        out = _run_ps("ipconfig /flushdns")
        return {"success": True, "message": out}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 15. Lock Workstation ────────────────────────────────────────────────────
def lock_workstation() -> dict:
    """Instantly locks the Windows PC. Risk: LOW."""
    try:
        ctypes.windll.user32.LockWorkStation()
        return {"success": True, "message": "Workstation locked."}
    except Exception as e:
        return {"success": False, "error": str(e)}

# ── 16. Power Plan ──────────────────────────────────────────────────────────
def set_power_plan(plan: str) -> dict:
    """Switch power plans (balanced, high, saver). Risk: MEDIUM."""
    plans = {
        "balanced": "381b4222-f694-41f0-9685-ff5bb260df2e",
        "high": "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c",
        "saver": "a1841308-3541-4fab-bc81-f71556f20b4a"
    }
    guid = plans.get(plan.lower())
    if not guid:
        return {"success": False, "error": "Plan must be 'balanced', 'high', or 'saver'."}
    try:
        _run_ps(f"powercfg -setactive {guid}")
        return {"success": True, "message": f"Power plan set to {plan}."}
    except Exception as e:
        return {"success": False, "error": str(e)}
