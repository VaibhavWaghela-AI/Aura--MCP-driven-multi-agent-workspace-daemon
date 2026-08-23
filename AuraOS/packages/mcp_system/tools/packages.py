"""
AuraOS — MCP System Tools: Package Management
"""

import subprocess
import platform


def install_package(manager: str, package: str, version: str = None) -> dict:
    """
    Install a package using pip, npm, apt, winget, or conda.
    Risk: MEDIUM — logged and optionally requires user approval.
    """
    package_spec = f"{package}=={version}" if version else package

    cmd_map = {
        "pip":    ["pip", "install", package_spec],
        "npm":    ["npm", "install", "-g", package_spec],
        "apt":    ["sudo", "apt", "install", "-y", package],
        "winget": ["winget", "install", "--silent", package],
        "conda":  ["conda", "install", "-y", package_spec],
    }

    if manager not in cmd_map:
        return {
            "error":   f"Unsupported package manager: '{manager}'. Supported: pip, npm, apt, winget, conda.",
            "success": False,
        }

    # Guard: apt/winget should only run on the correct platform
    os_name = platform.system()
    if manager == "apt" and os_name != "Linux":
        return {"error": "apt is only available on Linux.", "success": False}
    if manager == "winget" and os_name != "Windows":
        return {"error": "winget is only available on Windows.", "success": False}

    cmd = cmd_map[manager]

    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=300,  # 5-minute timeout for large packages
        )
        return {
            "success":   result.returncode == 0,
            "manager":   manager,
            "package":   package,
            "version":   version,
            "stdout":    result.stdout.strip(),
            "stderr":    result.stderr.strip(),
            "exit_code": result.returncode,
        }
    except subprocess.TimeoutExpired:
        return {"error": "Package installation timed out (>5 min).", "success": False}
    except FileNotFoundError:
        return {"error": f"Package manager '{manager}' not found in PATH.", "success": False}
    except Exception as e:
        return {"error": str(e), "success": False}
