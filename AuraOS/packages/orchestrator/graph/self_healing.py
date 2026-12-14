"""
AuraOS — Self-Healing Failure Analysis & Remediation Nodes
==========================================================

Ported from Fable 5's ``self_healing_graph.py`` into the AuraOS package
architecture.  These nodes plug into the existing
``supervisor → agent → approval_gate → execute_tool`` graph.

When ``execute_tool`` detects a tool failure it populates
``state['active_failure']``.  The conditional edge then routes to
``analyze_failure`` → ``remediate`` (or ``escalate``), giving the system
a chance to fix the issue and retry automatically before falling back to
human escalation.

Key ideas:
  * Deterministic *playbooks* (regex → remediation) handle known errors
    (port-in-use, missing directory, permission denied, command-not-found).
  * ``remediate`` executes the fix via subprocess, then re-queues the
    ORIGINAL tool call for a transparent retry.
  * A per-failure budget (``MAX_REMEDIATION_ATTEMPTS``) guarantees
    termination.  When exhausted, ``escalate`` produces a human-readable
    post-mortem instead of looping forever.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from dataclasses import dataclass
from typing import Any, Callable, Optional

from langchain_core.messages import AIMessage, SystemMessage

from graph.state import AgentState

MAX_REMEDIATION_ATTEMPTS = 3

# ---------------------------------------------------------------------------
# Output classifier
# ---------------------------------------------------------------------------

_EXIT_CODE_RE = re.compile(r"exit(?:\s*code)?[:=\s]+(-?\d+)", re.IGNORECASE)
_ERROR_MARKERS = (
    "EXCEPTION:",
    "ERROR:",
    "Traceback (most recent call last)",
    "FAILED",
)


def _classify(output: str) -> tuple[bool, Optional[int]]:
    """Classify tool output as ``(success, exit_code)``."""
    m = _EXIT_CODE_RE.search(output)
    exit_code = int(m.group(1)) if m else None
    if exit_code not in (None, 0):
        return False, exit_code
    if any(marker in output for marker in _ERROR_MARKERS):
        return False, exit_code
    return True, exit_code


# ---------------------------------------------------------------------------
# Deterministic remediation playbooks
# ---------------------------------------------------------------------------


@dataclass
class Playbook:
    """A known failure pattern and its programmatic fix."""

    name: str
    pattern: re.Pattern
    diagnose: Callable[[dict, re.Match], str]
    build_fix: Callable[[dict, re.Match], Optional[list[str]]]


def _port_in_use_fix(failure: dict, match: re.Match) -> Optional[list[str]]:
    """Find and kill the PID holding a port (Windows + POSIX)."""
    port = match.group("port")
    if sys.platform == "win32":
        return [
            "powershell",
            "-NoProfile",
            "-Command",
            f"$p = (Get-NetTCPConnection -LocalPort {port} -State Listen "
            f"-ErrorAction SilentlyContinue).OwningProcess; "
            f"if ($p) {{ Stop-Process -Id $p -Force; 'killed PID ' + $p }} "
            f"else {{ 'no process found on port {port}' }}",
        ]
    return [
        "bash", "-c",
        f'pid=$(lsof -ti tcp:{port}); [ -n "$pid" ] && kill -9 $pid && echo killed $pid || echo no process on {port}',
    ]


def _make_dir_fix(failure: dict, match: re.Match) -> Optional[list[str]]:
    """Create a missing directory."""
    path = match.group("path")
    if sys.platform == "win32":
        return [
            "powershell", "-NoProfile", "-Command",
            f"New-Item -ItemType Directory -Force -Path '{path}' | Out-Null; 'created {path}'",
        ]
    return ["mkdir", "-p", path]


PLAYBOOKS: list[Playbook] = [
    Playbook(
        name="port_in_use",
        pattern=re.compile(
            r"(?:EADDRINUSE|address already in use|Only one usage of each socket address)"
            r".*?(?::|port\s*)(?P<port>\d{2,5})",
            re.IGNORECASE | re.DOTALL,
        ),
        diagnose=lambda f, m: f"Port {m.group('port')} is occupied by another process.",
        build_fix=_port_in_use_fix,
    ),
    Playbook(
        name="missing_directory",
        pattern=re.compile(
            r"(?:No such file or directory|cannot find the path specified)"
            r""".*?['"](?P<path>[^'"]+)['"]""",
            re.IGNORECASE | re.DOTALL,
        ),
        diagnose=lambda f, m: f"Target directory '{m.group('path')}' does not exist.",
        build_fix=_make_dir_fix,
    ),
    Playbook(
        name="permission_denied",
        pattern=re.compile(r"(?:Permission denied|Access is denied)", re.IGNORECASE),
        diagnose=lambda f, m: "Permission denied. No safe automatic fix; requires elevation.",
        build_fix=lambda f, m: None,
    ),
    Playbook(
        name="command_not_found",
        pattern=re.compile(
            r"(?:command not found|is not recognized as an internal or external command)",
            re.IGNORECASE,
        ),
        diagnose=lambda f, m: "The executable is not installed or not on PATH.",
        build_fix=lambda f, m: None,
    ),
]


# ---------------------------------------------------------------------------
# Graph nodes
# ---------------------------------------------------------------------------


def analyze_failure_node(state: AgentState) -> dict:
    """Diagnose a tool failure using deterministic playbooks.

    Reads ``state['active_failure']``, checks every playbook for a regex
    match against the error output, and populates ``diagnosis`` and
    ``remediation_cmd`` on the failure dict.  If no playbook matches the
    failure is returned as-is so the supervisor can re-plan.
    """
    failure: dict = state["active_failure"]
    error_output: str = failure.get("error_output", "")

    for pb in PLAYBOOKS:
        m = pb.pattern.search(error_output)
        if m:
            failure["diagnosis"] = f"[playbook:{pb.name}] {pb.diagnose(failure, m)}"
            failure["remediation_cmd"] = pb.build_fix(failure, m)
            return {"active_failure": failure}

    # No playbook matched — leave diagnosis/remediation_cmd as None so the
    # supervisor can decide on an alternative strategy.
    failure["diagnosis"] = "No known playbook matched this failure."
    failure["remediation_cmd"] = None
    return {"active_failure": failure}


def remediate_node(state: AgentState) -> dict:
    """Execute the remediation command and re-queue the original tool call.

    Runs the fix command via ``subprocess``, emits a ``SystemMessage``
    describing the action, and stores the original call in
    ``retry_tool_call`` so ``execute_tool`` can pick it up on the next
    iteration.
    """
    failure: dict = state["active_failure"]
    remediation_cmd: list[str] = failure["remediation_cmd"]
    failure["attempts"] = failure.get("attempts", 0) + 1

    try:
        proc = subprocess.run(
            remediation_cmd,
            capture_output=True,
            text=True,
            timeout=30,
        )
        fix_report = (proc.stdout + proc.stderr).strip() or f"exit {proc.returncode}"
    except Exception as exc:  # noqa: BLE001
        fix_report = f"remediation raised: {exc}"

    note = SystemMessage(content=(
        f"[AURA SELF-HEAL] Failure in `{failure['tool_name']}` diagnosed: "
        f"{failure.get('diagnosis', 'unknown')}. "
        f"Applied fix `{' '.join(remediation_cmd)}` -> {fix_report}. "
        "Retrying the original tool call."
    ))

    retry_call = {
        "name": failure["tool_name"],
        "args": failure.get("args", {}),
        "risk_level": "HIGH",
    }

    return {
        "messages": [note],
        "active_failure": failure,
        "retry_tool_call": retry_call,
    }


def escalate_node(state: AgentState) -> dict:
    """Create a human-readable post-mortem and clear the failure state.

    When the remediation budget is exhausted (or no fix was possible),
    this node produces an ``AIMessage`` describing the situation so the
    user can intervene manually.
    """
    failure: dict = state.get("active_failure") or {}

    report = AIMessage(content=(
        "I hit an unrecoverable failure and I'm stopping rather than looping.\n\n"
        f"**Tool:** `{failure.get('tool_name', 'unknown')}`\n"
        f"**Args:** `{json.dumps(failure.get('args', {}), default=str)}`\n"
        f"**Diagnosis:** {failure.get('diagnosis') or 'unknown'}\n"
        f"**Remediation attempts:** {failure.get('attempts', 0)}/{MAX_REMEDIATION_ATTEMPTS}\n"
        f"**Last error:**\n```\n{failure.get('error_output', '')[-1500:]}\n```\n"
        "Please resolve this manually or tell me how to proceed."
    ))

    return {
        "messages": [report],
        "active_failure": None,
        "retry_tool_call": None,
    }
