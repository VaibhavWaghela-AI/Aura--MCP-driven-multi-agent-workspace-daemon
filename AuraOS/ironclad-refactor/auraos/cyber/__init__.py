"""AuraOS Personal Protector — local EDR / SOC toolset.

This package exposes defensive endpoint tools for a machine you own and
administer, plus a guardrailed authorized-assessment module.

Modules:
  behavioral            — cyber_analyze_process_tree (deep process forensics)
  lotl_detector         — cyber_scan_lotl_abuse (LOLBin abuse detection)
  incident_response     — cyber_quarantine_threat / cyber_release_quarantine
  authorized_assessment — scoped, non-intrusive attack-surface auditing

Design note: AuraOS does not ship autonomous exploitation. Offensive-adjacent
capability is intentionally limited to authorized, non-intrusive assessment
gated behind an explicit AuthorizationScope.
"""

from .behavioral import cyber_analyze_process_tree
from .lotl_detector import cyber_scan_lotl_abuse
from .incident_response import (
    cyber_quarantine_threat,
    cyber_release_quarantine,
)
from .authorized_assessment import (
    AuthorizationScope,
    assess_reachable_ports,
    assess_tls_certificate,
    assess_http_security_headers,
)

__all__ = [
    "cyber_analyze_process_tree",
    "cyber_scan_lotl_abuse",
    "cyber_quarantine_threat",
    "cyber_release_quarantine",
    "AuthorizationScope",
    "assess_reachable_ports",
    "assess_tls_certificate",
    "assess_http_security_headers",
]

# MCP registration metadata. Feed this to your MCP server so the LLM sees
# each tool with an accurate, safety-aware description.
MCP_TOOL_MANIFEST = [
    {
        "name": "cyber_analyze_process_tree",
        "callable": cyber_analyze_process_tree,
        "description": "Deep behavioral analysis of a PID: ancestry, "
                       "descendants, cmdlines, on-disk location heuristics, "
                       "signing status, and outbound connections. Read-only.",
        "args": {"pid": "int", "max_depth": "int (optional)"},
        "mutating": False,
    },
    {
        "name": "cyber_scan_lotl_abuse",
        "callable": cyber_scan_lotl_abuse,
        "description": "Scan running processes for Living-off-the-Land binary "
                       "abuse (encoded PowerShell, certutil downloads, etc.) "
                       "with MITRE ATT&CK mapping. Read-only.",
        "args": {"extra_binaries": "list[str] (optional)",
                 "min_severity": "str (optional)"},
        "mutating": False,
    },
    {
        "name": "cyber_quarantine_threat",
        "callable": cyber_quarantine_threat,
        "description": "Contain an identified local threat by SUSPENDING it "
                       "(memory preserved) and optionally firewall-blocking a "
                       "remote IP. Dry-run by default; live run requires "
                       "confirm_token='CONFIRM_QUARANTINE'. MUTATING.",
        "args": {"pid": "int", "block_ip": "str (optional)",
                 "dry_run": "bool (default True)",
                 "confirm_token": "str (required for live)",
                 "reason": "str"},
        "mutating": True,
    },
    {
        "name": "cyber_release_quarantine",
        "callable": cyber_release_quarantine,
        "description": "Reverse a quarantine: resume the process and remove "
                       "the firewall rule. Requires confirm_token. MUTATING.",
        "args": {"pid": "int", "remove_ip": "str (optional)",
                 "confirm_token": "str (required)"},
        "mutating": True,
    },
]
