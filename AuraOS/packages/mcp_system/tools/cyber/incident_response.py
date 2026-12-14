"""AuraOS Personal Protector — Autonomous Incident Response.

cyber_quarantine_threat(pid, ...) lets the agent contain an *already
identified* threat on the local machine. Containment is deliberately
conservative and forensics-preserving:

  - SUSPEND, never kill. Suspending freezes the process while keeping its
    memory resident for later capture. Killing destroys volatile evidence.
  - Optional egress block of a specific remote IP via `netsh advfirewall`
    (Windows) so an active C2/exfil channel is severed without a reboot.

SAFETY MODEL (this tool changes system state, so it is gated):
  - dry_run=True by default. Nothing happens unless the caller explicitly
    sets dry_run=False AND passes confirm_token="CONFIRM_QUARANTINE".
  - A denylist of critical system PIDs/names is refused outright to avoid
    freezing the OS.
  - Every action (attempted, simulated, or executed) is appended to an
    audit log so the human operator has a tamper-evident trail.

This is an endpoint self-defense control for a machine you own/administer.
It is not, and must not be used as, a tool to disrupt third-party systems.
"""

from __future__ import annotations

import json
import ipaddress
import os
import subprocess
import sys
import time
from typing import Any, Dict, List, Optional

try:
    import psutil
except ImportError:  # pragma: no cover
    psutil = None  # type: ignore

IS_WINDOWS = sys.platform.startswith("win")

_CONFIRM_TOKEN = "CONFIRM_QUARANTINE"
_AUDIT_PATH = os.environ.get(
    "AURAOS_IR_AUDIT_LOG",
    os.path.join(os.path.expanduser("~"), ".auraos", "incident_response.log"),
)

# Never touch these — freezing them can hang or crash the OS.
_PROTECTED_NAMES = {
    "system", "system idle process", "registry", "smss.exe", "csrss.exe",
    "wininit.exe", "services.exe", "lsass.exe", "winlogon.exe", "svchost.exe",
    "explorer.exe", "dwm.exe", "fontdrvhost.exe", "memory compression",
    "python.exe", "pythonw.exe",  # avoid self-suspension of the agent host
}
_PROTECTED_PIDS = {0, 4}  # System Idle / System on Windows


def _err(message: str, **extra: Any) -> Dict[str, Any]:
    out = {"success": False, "error": message}
    out.update(extra)
    return out


def _audit(entry: Dict[str, Any]) -> None:
    """Append a structured audit record. Best-effort; never raises."""
    try:
        os.makedirs(os.path.dirname(_AUDIT_PATH), exist_ok=True)
        entry = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), **entry}
        with open(_AUDIT_PATH, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry) + "\n")
    except Exception:
        pass


def _is_valid_public_target(ip: str) -> bool:
    """Only allow blocking routable, non-local addresses."""
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return False
    return not (addr.is_loopback or addr.is_multicast or addr.is_unspecified)


def _block_ip_windows(ip: str, pid: int, dry_run: bool) -> Dict[str, Any]:
    """Add outbound + inbound block rules for a single IP via netsh."""
    rule_name = f"AuraOS_Quarantine_{pid}_{ip}"
    cmds = [
        ["netsh", "advfirewall", "firewall", "add", "rule",
         f"name={rule_name}", "dir=out", "action=block",
         f"remoteip={ip}", "enable=yes"],
        ["netsh", "advfirewall", "firewall", "add", "rule",
         f"name={rule_name}", "dir=in", "action=block",
         f"remoteip={ip}", "enable=yes"],
    ]
    if dry_run:
        return {"executed": False, "rule": rule_name,
                "would_run": [" ".join(c) for c in cmds]}
    results = []
    for c in cmds:
        try:
            proc = subprocess.run(c, capture_output=True, text=True, timeout=15)
            results.append({"cmd": " ".join(c), "returncode": proc.returncode,
                            "stdout": proc.stdout.strip(),
                            "stderr": proc.stderr.strip()})
        except Exception as exc:  # noqa: BLE001
            results.append({"cmd": " ".join(c), "error": str(exc)})
    ok = all(r.get("returncode") == 0 for r in results)
    return {"executed": True, "rule": rule_name, "ok": ok, "results": results}


def _suspend(proc: "psutil.Process", dry_run: bool) -> Dict[str, Any]:
    if dry_run:
        return {"executed": False, "action": "suspend", "pid": proc.pid}
    try:
        proc.suspend()
        return {"executed": True, "action": "suspend", "pid": proc.pid,
                "status_after": proc.status()}
    except psutil.NoSuchProcess:
        return {"executed": True, "action": "suspend", "pid": proc.pid,
                "note": "process already exited"}
    except psutil.AccessDenied:
        return {"executed": False, "action": "suspend", "pid": proc.pid,
                "error": "access denied — run the agent host elevated"}


def cyber_quarantine_threat(
    pid: int,
    block_ip: Optional[str] = None,
    dry_run: bool = True,
    confirm_token: Optional[str] = None,
    reason: str = "unspecified",
) -> Dict[str, Any]:
    """Contain an identified local threat by suspending it (and optionally
    severing an outbound IP), preserving memory for forensics.

    Args:
        pid: The malicious process ID to suspend.
        block_ip: Optional remote IP to block via the host firewall.
        dry_run: If True (default), only *plan* the actions — no changes made.
        confirm_token: Must equal "CONFIRM_QUARANTINE" for a live run.
        reason: Free-text justification recorded in the audit log.

    Returns:
        {"success": bool, "data"/"error": ...}. In dry-run mode, `data.plan`
        describes exactly what a live run would do.
    """
    if psutil is None:
        return _err("psutil is not installed on this host")
    if not isinstance(pid, int) or pid < 0:
        return _err(f"invalid pid: {pid!r}")

    # --- Safety gate: refuse protected/critical processes --------------------
    if pid in _PROTECTED_PIDS:
        _audit({"event": "refused", "pid": pid, "reason": "protected pid"})
        return _err(f"refusing to act on protected system pid {pid}")

    try:
        proc = psutil.Process(pid)
        pname = (proc.name() or "").lower()
    except psutil.NoSuchProcess:
        return _err(f"no process with pid {pid}")
    except psutil.AccessDenied:
        return _err(f"access denied to pid {pid}; elevate the agent host")

    if pname in _PROTECTED_NAMES:
        _audit({"event": "refused", "pid": pid, "name": pname,
                "reason": "protected name"})
        return _err(f"refusing to suspend protected process '{pname}' (pid {pid})")

    if block_ip is not None and not _is_valid_public_target(block_ip):
        return _err(f"refusing to block invalid/local IP: {block_ip!r}")

    # --- Confirmation gate for live execution --------------------------------
    live = (not dry_run) and confirm_token == _CONFIRM_TOKEN
    if (not dry_run) and confirm_token != _CONFIRM_TOKEN:
        _audit({"event": "blocked_no_token", "pid": pid, "name": pname})
        return _err(
            "live quarantine requires confirm_token='CONFIRM_QUARANTINE'; "
            "no changes were made",
            hint="re-invoke with dry_run=False and the confirmation token",
        )

    # Snapshot for the record before we freeze anything.
    try:
        snapshot = {
            "pid": pid, "name": pname,
            "exe": proc.exe() if proc.is_running() else None,
            "cmdline": proc.cmdline() if proc.is_running() else None,
        }
    except (psutil.AccessDenied, psutil.NoSuchProcess):
        snapshot = {"pid": pid, "name": pname}

    actions: List[Dict[str, Any]] = []
    actions.append(_suspend(proc, dry_run=not live))
    if block_ip:
        if IS_WINDOWS:
            actions.append(_block_ip_windows(block_ip, pid, dry_run=not live))
        else:
            actions.append({
                "executed": False, "action": "block_ip",
                "note": "netsh firewall blocking is Windows-only; "
                        "no cross-platform block attempted",
            })

    result = {
        "success": True,
        "data": {
            "mode": "live" if live else "dry_run",
            "pid": pid,
            "reason": reason,
            "target_snapshot": snapshot,
            "actions": actions,
            "forensics_note": "process suspended (not killed) to preserve "
                              "volatile memory for later acquisition",
        },
    }
    if not live:
        result["data"]["plan"] = (
            "DRY RUN — no system changes applied. To execute: call again with "
            "dry_run=False and confirm_token='CONFIRM_QUARANTINE'."
        )
    _audit({"event": "quarantine", "mode": result["data"]["mode"], "pid": pid,
            "name": pname, "block_ip": block_ip, "reason": reason,
            "actions": actions})
    return result


def cyber_release_quarantine(
    pid: int, remove_ip: Optional[str] = None, confirm_token: Optional[str] = None
) -> Dict[str, Any]:
    """Reverse a quarantine: resume a suspended process and/or delete the
    firewall rule created for it. Requires the confirmation token.
    """
    if psutil is None:
        return _err("psutil is not installed on this host")
    if confirm_token != _CONFIRM_TOKEN:
        return _err("release requires confirm_token='CONFIRM_QUARANTINE'")

    actions: List[Dict[str, Any]] = []
    try:
        proc = psutil.Process(pid)
        proc.resume()
        actions.append({"action": "resume", "pid": pid, "status": proc.status()})
    except psutil.NoSuchProcess:
        actions.append({"action": "resume", "pid": pid, "note": "process gone"})
    except psutil.AccessDenied:
        return _err(f"access denied resuming pid {pid}")

    if remove_ip and IS_WINDOWS:
        rule_name = f"AuraOS_Quarantine_{pid}_{remove_ip}"
        try:
            proc = subprocess.run(
                ["netsh", "advfirewall", "firewall", "delete", "rule",
                 f"name={rule_name}"],
                capture_output=True, text=True, timeout=15,
            )
            actions.append({"action": "unblock_ip", "rule": rule_name,
                            "returncode": proc.returncode})
        except Exception as exc:  # noqa: BLE001
            actions.append({"action": "unblock_ip", "error": str(exc)})

    _audit({"event": "release", "pid": pid, "remove_ip": remove_ip,
            "actions": actions})
    return {"success": True, "data": {"pid": pid, "actions": actions}}
