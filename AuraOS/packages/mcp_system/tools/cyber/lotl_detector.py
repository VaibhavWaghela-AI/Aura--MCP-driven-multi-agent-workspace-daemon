"""AuraOS Personal Protector — Living-off-the-Land (LOLBin) detection.

cyber_scan_lotl_abuse() enumerates running processes and flags legitimate
Windows binaries being driven with attacker-favored flags/patterns. It is a
read-only detective control; it does not stop or modify anything.

The detection model is a table of (binary -> signature list). Each signature
has a compiled regex, a MITRE ATT&CK technique reference, a severity, and a
human explanation, so the LLM can reason about *why* something fired.
"""

from __future__ import annotations

import base64
import re
import sys
import time
from typing import Any, Dict, List, Optional

try:
    import psutil
except ImportError:  # pragma: no cover
    psutil = None  # type: ignore

IS_WINDOWS = sys.platform.startswith("win")


class _Sig:
    __slots__ = ("pattern", "technique", "severity", "why")

    def __init__(self, pattern: str, technique: str, severity: str, why: str):
        self.pattern = re.compile(pattern, re.IGNORECASE)
        self.technique = technique
        self.severity = severity
        self.why = why


# Binary name (lowercased) -> list of suspicious-usage signatures.
_LOLBIN_SIGNATURES: Dict[str, List[_Sig]] = {
    "powershell.exe": [
        _Sig(r"-enc(odedcommand)?\b", "T1059.001", "high",
             "Base64-encoded command — common obfuscation to evade logging"),
        _Sig(r"-w(indowstyle)?\s+hidden", "T1564.003", "medium",
             "Hidden window — conceals execution from the user"),
        _Sig(r"-nop(rofile)?\b", "T1059.001", "low",
             "Skips profile — typical of non-interactive tradecraft"),
        _Sig(r"-exec(utionpolicy)?\s+bypass", "T1059.001", "medium",
             "Bypasses execution policy restrictions"),
        _Sig(r"downloadstring|downloadfile|net\.webclient|invoke-webrequest|iwr\b",
             "T1105", "high",
             "In-memory / remote payload download (ingress tool transfer)"),
        _Sig(r"iex\b|invoke-expression", "T1059.001", "high",
             "Dynamic execution of a downloaded/constructed string"),
        _Sig(r"frombase64string", "T1140", "high",
             "Runtime base64 decoding — payload de-obfuscation"),
        _Sig(r"-noni|-noninteractive", "T1059.001", "low",
             "Non-interactive session — automation/tradecraft indicator"),
    ],
    "pwsh.exe": [  # PowerShell Core shares the same tradecraft surface
        _Sig(r"-enc(odedcommand)?\b", "T1059.001", "high", "Base64-encoded command"),
        _Sig(r"downloadstring|invoke-webrequest|iwr\b", "T1105", "high",
             "Remote payload download"),
        _Sig(r"iex\b|invoke-expression", "T1059.001", "high", "Dynamic execution"),
    ],
    "cmd.exe": [
        _Sig(r"/c\s+.*(powershell|certutil|bitsadmin|mshta|regsvr32)",
             "T1059.003", "medium",
             "cmd chaining into another LOLBin — staged execution"),
        _Sig(r"echo\s+.*\|\s*(powershell|cmd)", "T1059.003", "medium",
             "Piping constructed input into a shell"),
        _Sig(r"&&|\|\|", "T1059.003", "low",
             "Command chaining — may indicate scripted multi-step activity"),
    ],
    "wscript.exe": [
        _Sig(r"\.(vbs|js|jse|wsf|vbe)\b", "T1059.005", "medium",
             "Script host executing a script file"),
        _Sig(r"\\(temp|appdata|downloads|public)\\", "T1059.005", "high",
             "Script executed from a commonly-abused directory"),
    ],
    "cscript.exe": [
        _Sig(r"\.(vbs|js|jse|wsf|vbe)\b", "T1059.005", "medium",
             "Console script host executing a script file"),
    ],
    "certutil.exe": [
        _Sig(r"-urlcache", "T1105", "high",
             "certutil abused as a file downloader"),
        _Sig(r"-decode|-encode", "T1140", "high",
             "certutil abused for payload encode/decode"),
        _Sig(r"-verifyctl.*-f.*http", "T1105", "high",
             "certutil fetching remote content"),
    ],
    "bitsadmin.exe": [
        _Sig(r"/transfer", "T1197", "high",
             "BITS job used to transfer a payload"),
    ],
    "mshta.exe": [
        _Sig(r"http|javascript:|vbscript:", "T1218.005", "high",
             "mshta executing remote or inline script"),
    ],
    "regsvr32.exe": [
        _Sig(r"/i:.*http|scrobj\.dll", "T1218.010", "high",
             "regsvr32 Squiblydoo — remote scriptlet execution"),
    ],
    "rundll32.exe": [
        _Sig(r"javascript:|url\.dll|shell32\.dll.*control_rundll",
             "T1218.011", "high",
             "rundll32 executing inline script / proxying execution"),
    ],
    "wmic.exe": [
        _Sig(r"process\s+call\s+create", "T1047", "medium",
             "WMI process creation — common lateral/execution primitive"),
        _Sig(r"/node:", "T1047", "high",
             "WMI targeting a remote node — possible lateral movement"),
    ],
    "msbuild.exe": [
        _Sig(r"\\(temp|appdata|public)\\", "T1127.001", "high",
             "MSBuild compiling/executing from an abused directory"),
    ],
}

_SEVERITY_RANK = {"low": 1, "medium": 2, "high": 3}


def _err(message: str) -> Dict[str, Any]:
    return {"success": False, "error": message}


def _try_decode_encoded(cmdline: str) -> Optional[str]:
    """If a -EncodedCommand blob is present, attempt to decode it for triage.

    PowerShell encoded commands are UTF-16LE base64. Returns the decoded text
    or None. Purely for defender visibility into what would have run.
    """
    m = re.search(r"-e(?:nc(?:odedcommand)?)?\s+([A-Za-z0-9+/=]{16,})", cmdline,
                  re.IGNORECASE)
    if not m:
        return None
    blob = m.group(1)
    try:
        padded = blob + "=" * (-len(blob) % 4)
        return base64.b64decode(padded).decode("utf-16-le", errors="replace").strip()
    except Exception:
        return None


def cyber_scan_lotl_abuse(
    extra_binaries: Optional[List[str]] = None,
    min_severity: str = "low",
) -> Dict[str, Any]:
    """Scan running processes for LOLBin abuse.

    Args:
        extra_binaries: Optional additional process names to treat as LOLBins
            (matched against the built-in signature table if known).
        min_severity: Filter findings below this severity ("low"/"medium"/"high").

    Returns:
        {"success": True, "data": {"findings": [...], "summary": {...}}}.
    """
    if psutil is None:
        return _err("psutil is not installed on this host")
    floor = _SEVERITY_RANK.get(min_severity.lower(), 1)

    watch = dict(_LOLBIN_SIGNATURES)
    findings: List[Dict[str, Any]] = []
    scanned = 0

    for proc in psutil.process_iter(["pid", "name", "cmdline", "ppid", "username"]):
        try:
            info = proc.info
            name = (info.get("name") or "").lower()
            if name not in watch and name not in (extra_binaries or []):
                continue
            scanned += 1
            cmd_list = info.get("cmdline") or []
            cmdline = " ".join(cmd_list)
            if not cmdline:
                continue

            hits: List[Dict[str, Any]] = []
            for sig in watch.get(name, []):
                if sig.pattern.search(cmdline):
                    if _SEVERITY_RANK[sig.severity] >= floor:
                        hits.append(
                            {
                                "matched": sig.pattern.pattern,
                                "technique": sig.technique,
                                "severity": sig.severity,
                                "explanation": sig.why,
                            }
                        )
            if not hits:
                continue

            decoded = _try_decode_encoded(cmdline)
            worst = max(
                (h["severity"] for h in hits),
                key=lambda s: _SEVERITY_RANK[s],
                default="low",
            )
            # get parent context for the analyst
            try:
                parent = psutil.Process(info.get("ppid")).name()
            except Exception:
                parent = None

            findings.append(
                {
                    "pid": info.get("pid"),
                    "binary": name,
                    "parent": parent,
                    "username": info.get("username"),
                    "cmdline": cmdline,
                    "decoded_command": decoded,
                    "signatures": hits,
                    "max_severity": worst,
                }
            )
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue

    findings.sort(key=lambda f: _SEVERITY_RANK[f["max_severity"]], reverse=True)
    summary = {
        "processes_scanned": scanned,
        "findings": len(findings),
        "high": sum(1 for f in findings if f["max_severity"] == "high"),
        "medium": sum(1 for f in findings if f["max_severity"] == "medium"),
        "low": sum(1 for f in findings if f["max_severity"] == "low"),
    }
    return {
        "success": True,
        "data": {
            "collected_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "platform": "windows" if IS_WINDOWS else sys.platform,
            "summary": summary,
            "findings": findings,
        },
    }
