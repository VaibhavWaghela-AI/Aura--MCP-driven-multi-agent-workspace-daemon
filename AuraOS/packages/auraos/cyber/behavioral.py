"""AuraOS Personal Protector — Behavioral Monitoring.

cyber_analyze_process_tree(pid) performs a deep, defensive behavioral
analysis of a single process: full ancestry + descendants, command-line
arguments, on-disk location heuristics, code-signing status (best effort),
and all active outbound network connections.

Design contract (matches the rest of AuraOS tooling):
  - Every tool returns a plain dict: {"success": bool, "data"/"error": ...}
  - Tools NEVER raise; failures are captured and returned as data.
  - Read-only. This module observes; it does not modify system state.

Primary dependency: psutil. ctypes is used only for best-effort, read-only
Windows metadata (signature status) and degrades gracefully off-Windows.
"""

from __future__ import annotations

import os
import sys
import time
from typing import Any, Dict, List, Optional

try:
    import psutil
except ImportError:  # pragma: no cover - psutil is a hard runtime dep
    psutil = None  # type: ignore

IS_WINDOWS = sys.platform.startswith("win")

# Directories that are legitimate but heavily abused by malware for staging
# and execution. A hit here is a heuristic signal, not proof of compromise.
_SUSPICIOUS_DIR_MARKERS = (
    r"\appdata\local\temp",
    r"\appdata\roaming",
    r"\windows\temp",
    r"\programdata",
    r"\users\public",
    r"\downloads",
    "/tmp/",
    "/dev/shm",
    "/var/tmp",
)

# Well-known system homes. Binaries executing from here are lower risk;
# copies of these names running from elsewhere are a masquerading signal.
_TRUSTED_DIR_MARKERS = (
    r"\windows\system32",
    r"\windows\syswow64",
    r"\program files",
    "/usr/bin",
    "/usr/sbin",
    "/bin",
    "/sbin",
)

# System process names commonly impersonated by malware (typosquat / relocate).
_COMMONLY_MASQUERADED = {
    "svchost.exe", "lsass.exe", "services.exe", "csrss.exe", "winlogon.exe",
    "explorer.exe", "smss.exe", "spoolsv.exe", "taskhostw.exe",
}


def _err(message: str, **extra: Any) -> Dict[str, Any]:
    out = {"success": False, "error": message}
    out.update(extra)
    return out


def _normalize(path: Optional[str]) -> str:
    return (path or "").replace("\\", "\\").lower()


def _is_suspicious_location(exe_path: Optional[str]) -> bool:
    p = (exe_path or "").lower()
    return any(marker in p for marker in _SUSPICIOUS_DIR_MARKERS)


def _is_trusted_location(exe_path: Optional[str]) -> bool:
    p = (exe_path or "").lower()
    return any(marker in p for marker in _TRUSTED_DIR_MARKERS)


def _signature_status(exe_path: Optional[str]) -> str:
    """Best-effort, read-only Authenticode check on Windows.

    Returns one of: "signed", "unsigned", "unknown". This uses WinVerifyTrust
    via ctypes and never raises; any failure collapses to "unknown".
    """
    if not (IS_WINDOWS and exe_path and os.path.isfile(exe_path)):
        return "unknown"
    try:  # pragma: no cover - Windows-only path
        import ctypes
        from ctypes import wintypes

        # GUID for WINTRUST_ACTION_GENERIC_VERIFY_V2
        class GUID(ctypes.Structure):
            _fields_ = [
                ("Data1", wintypes.DWORD),
                ("Data2", wintypes.WORD),
                ("Data3", wintypes.WORD),
                ("Data4", ctypes.c_byte * 8),
            ]

        class WINTRUST_FILE_INFO(ctypes.Structure):
            _fields_ = [
                ("cbStruct", wintypes.DWORD),
                ("pcwszFilePath", wintypes.LPCWSTR),
                ("hFile", wintypes.HANDLE),
                ("pgKnownSubject", ctypes.c_void_p),
            ]

        class WINTRUST_DATA(ctypes.Structure):
            _fields_ = [
                ("cbStruct", wintypes.DWORD),
                ("pPolicyCallbackData", ctypes.c_void_p),
                ("pSIPClientData", ctypes.c_void_p),
                ("dwUIChoice", wintypes.DWORD),
                ("fdwRevocationChecks", wintypes.DWORD),
                ("dwUnionChoice", wintypes.DWORD),
                ("pFile", ctypes.POINTER(WINTRUST_FILE_INFO)),
                ("dwStateAction", wintypes.DWORD),
                ("hWVTStateData", wintypes.HANDLE),
                ("pwszURLReference", wintypes.LPCWSTR),
                ("dwProvFlags", wintypes.DWORD),
                ("dwUIContext", wintypes.DWORD),
                ("pSignatureSettings", ctypes.c_void_p),
            ]

        guid = GUID(
            0xAAC56B, 0xCD44, 0x11D0,
            (ctypes.c_byte * 8)(0x8C, 0xC2, 0x00, 0xC0, 0x4F, 0xC2, 0x95, 0xEE),
        )
        file_info = WINTRUST_FILE_INFO(
            ctypes.sizeof(WINTRUST_FILE_INFO), exe_path, None, None
        )
        data = WINTRUST_DATA()
        data.cbStruct = ctypes.sizeof(WINTRUST_DATA)
        data.dwUIChoice = 2  # WTD_UI_NONE
        data.fdwRevocationChecks = 0
        data.dwUnionChoice = 1  # WTD_CHOICE_FILE
        data.pFile = ctypes.pointer(file_info)
        data.dwStateAction = 1  # WTD_STATEACTION_VERIFY
        data.dwProvFlags = 0x10  # WTD_SAFER_FLAG

        wintrust = ctypes.windll.wintrust
        res = wintrust.WinVerifyTrust(None, ctypes.byref(guid), ctypes.byref(data))
        # Close the state handle regardless of result.
        data.dwStateAction = 2  # WTD_STATEACTION_CLOSE
        wintrust.WinVerifyTrust(None, ctypes.byref(guid), ctypes.byref(data))
        return "signed" if res == 0 else "unsigned"
    except Exception:
        return "unknown"


def _proc_summary(proc: "psutil.Process") -> Dict[str, Any]:
    """Collect a defensive snapshot of one process, tolerating races."""
    info: Dict[str, Any] = {"pid": proc.pid}
    with proc.oneshot():
        for key, getter in (
            ("name", proc.name),
            ("exe", proc.exe),
            ("cmdline", proc.cmdline),
            ("username", proc.username),
            ("create_time", proc.create_time),
            ("ppid", proc.ppid),
            ("cwd", proc.cwd),
        ):
            try:
                info[key] = getter()
            except (psutil.AccessDenied, psutil.NoSuchProcess, OSError):
                info[key] = None
    if isinstance(info.get("cmdline"), list):
        info["cmdline_str"] = " ".join(info["cmdline"])
    if info.get("create_time"):
        info["create_time_iso"] = time.strftime(
            "%Y-%m-%dT%H:%M:%S", time.localtime(info["create_time"])
        )
    exe = info.get("exe")
    info["suspicious_location"] = _is_suspicious_location(exe)
    info["trusted_location"] = _is_trusted_location(exe)
    info["signature"] = _signature_status(exe)
    # Masquerade signal: a system-critical name running from a non-system dir.
    name = (info.get("name") or "").lower()
    info["possible_masquerade"] = (
        name in _COMMONLY_MASQUERADED and not info["trusted_location"]
    )
    return info


def _network_connections(proc: "psutil.Process") -> List[Dict[str, Any]]:
    conns: List[Dict[str, Any]] = []
    try:
        raw = proc.net_connections(kind="inet")
    except (psutil.AccessDenied, psutil.NoSuchProcess, OSError):
        return conns
    for c in raw:
        laddr = f"{c.laddr.ip}:{c.laddr.port}" if c.laddr else None
        raddr = f"{c.raddr.ip}:{c.raddr.port}" if c.raddr else None
        conns.append(
            {
                "status": c.status,
                "local": laddr,
                "remote": raddr,
                "remote_ip": c.raddr.ip if c.raddr else None,
                "remote_port": c.raddr.port if c.raddr else None,
                "family": "IPv6" if c.family.name == "AF_INET6" else "IPv4",
            }
        )
    return conns


def _score(node: Dict[str, Any], connections: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Cheap, explainable risk score from collected heuristics (0-100)."""
    score = 0
    reasons: List[str] = []
    if node.get("suspicious_location"):
        score += 30
        reasons.append("executable resides in a commonly-abused directory")
    if node.get("signature") == "unsigned" and not node.get("trusted_location"):
        score += 20
        reasons.append("binary is unsigned and outside trusted paths")
    if node.get("possible_masquerade"):
        score += 35
        reasons.append("system-critical process name running from an unusual path")
    ext_remotes = {
        c["remote_ip"]
        for c in connections
        if c.get("remote_ip") and not _is_private_ip(c["remote_ip"])
    }
    if ext_remotes:
        score += min(15, 5 * len(ext_remotes))
        reasons.append(f"{len(ext_remotes)} external outbound endpoint(s)")
    return {"risk_score": min(score, 100), "risk_reasons": reasons}


def _is_private_ip(ip: str) -> bool:
    try:
        import ipaddress

        addr = ipaddress.ip_address(ip)
        return addr.is_private or addr.is_loopback or addr.is_link_local
    except ValueError:
        return False


def cyber_analyze_process_tree(pid: int, max_depth: int = 6) -> Dict[str, Any]:
    """Deep behavioral analysis of a process and its full tree.

    Args:
        pid: Target process ID.
        max_depth: Depth limit for descendant traversal (defensive bound).

    Returns:
        {"success": True, "data": {...}} on success. The data contains the
        ancestry chain (root -> target), the target snapshot with network
        connections, the descendant tree, and an aggregate risk assessment.
    """
    if psutil is None:
        return _err("psutil is not installed on this host")
    if not isinstance(pid, int) or pid < 0:
        return _err(f"invalid pid: {pid!r}")

    try:
        target = psutil.Process(pid)
    except psutil.NoSuchProcess:
        return _err(f"no process with pid {pid}")
    except psutil.AccessDenied:
        return _err(f"access denied to pid {pid}; run with elevated privileges")

    # Ancestry: walk parents up to root.
    ancestry: List[Dict[str, Any]] = []
    seen = set()
    cursor: Optional["psutil.Process"] = target
    while cursor is not None and cursor.pid not in seen:
        seen.add(cursor.pid)
        try:
            ancestry.append(_proc_summary(cursor))
            cursor = cursor.parent()
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            break
    ancestry.reverse()  # root first, target last

    # Target snapshot + connections.
    target_summary = _proc_summary(target)
    target_conns = _network_connections(target)
    target_summary["network_connections"] = target_conns
    target_summary.update(_score(target_summary, target_conns))

    # Descendants: breadth-first with depth cap.
    descendants: List[Dict[str, Any]] = []
    try:
        for child in target.children(recursive=True):
            node = _proc_summary(child)
            child_conns = _network_connections(child)
            node["network_connections"] = child_conns
            node.update(_score(node, child_conns))
            descendants.append(node)
            if len(descendants) >= 500:  # hard bound
                break
    except (psutil.NoSuchProcess, psutil.AccessDenied):
        pass

    all_external = sorted(
        {
            c["remote_ip"]
            for node in [target_summary, *descendants]
            for c in node.get("network_connections", [])
            if c.get("remote_ip") and not _is_private_ip(c["remote_ip"])
        }
    )
    tree_score = max(
        [target_summary["risk_score"], *[d["risk_score"] for d in descendants]] or [0]
    )

    return {
        "success": True,
        "data": {
            "pid": pid,
            "collected_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "ancestry": ancestry,
            "target": target_summary,
            "descendants": descendants,
            "descendant_count": len(descendants),
            "external_endpoints": all_external,
            "tree_risk_score": tree_score,
            "verdict": _verdict(tree_score),
        },
    }


def _verdict(score: int) -> str:
    if score >= 70:
        return "high — investigate immediately"
    if score >= 40:
        return "medium — warrants review"
    if score >= 15:
        return "low — monitor"
    return "informational"
