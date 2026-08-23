"""
AuraOS — Self-Healing ReAct Orchestrator (LangGraph)
=====================================================

Architecture
------------
The classic ReAct loop (agent -> tools -> agent) is extended with a
failure-analysis subgraph. Tool executions are wrapped in a custom node
that classifies outcomes, so the graph can route deterministically:

    ┌─────────┐
    │  agent  │◄─────────────────────────────┐
    └────┬────┘                              │
         │ tool_calls?                       │ success /
         ▼                                   │ remediated
    ┌─────────┐   failure   ┌───────────────┴──┐
    │  tools  ├────────────►│ analyze_failure  │
    └────┬────┘             └────────┬─────────┘
         │ success                   │ fix found?
         ▼                           ▼
      (agent)               ┌─────────────┐   no / budget
                            │  remediate  │──────────────┐
                            └──────┬──────┘              ▼
                                   │ retry        ┌────────────┐
                                   ▼              │  escalate  │──► END
                                (tools)           └────────────┘

Key ideas:
  * Failures never bubble raw exceptions to the LLM. They are converted
    into a structured `ToolFailure` and routed to `analyze_failure`.
  * `analyze_failure` first consults a deterministic *playbook* (regex ->
    remediation) for known errors (port in use, missing dir, perms, ...).
    Only if no playbook matches does it fall back to an LLM diagnosis.
  * `remediate` executes the fix programmatically (e.g. kill blocking PID),
    then re-queues the ORIGINAL tool call for a retry.
  * A per-failure remediation budget (`MAX_REMEDIATION_ATTEMPTS`) guarantees
    termination. When exhausted, `escalate` produces a human-readable
    post-mortem instead of an infinite loop.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from dataclasses import dataclass, field
from typing import Annotated, Any, Callable, Literal, Optional, Sequence, TypedDict

from langchain_core.messages import (
    AIMessage,
    AnyMessage,
    SystemMessage,
    ToolMessage,
)
from langchain_core.tools import BaseTool
from langgraph.graph import END, StateGraph
from langgraph.graph.message import add_messages

MAX_REMEDIATION_ATTEMPTS = 3

# ---------------------------------------------------------------------------
# Failure model
# ---------------------------------------------------------------------------


@dataclass
class ToolFailure:
    """Structured record of a failed tool execution."""

    tool_name: str
    tool_call_id: str
    args: dict[str, Any]
    error_output: str
    exit_code: Optional[int] = None
    diagnosis: Optional[str] = None
    remediation_cmd: Optional[list[str]] = None
    attempts: int = 0

    def signature(self) -> str:
        return f"{self.tool_name}:{json.dumps(self.args, sort_keys=True, default=str)}"


class OrchestratorState(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]
    # The failure currently being handled (None when healthy).
    active_failure: Optional[ToolFailure]
    # Tool call queued for retry after remediation.
    retry_tool_call: Optional[dict[str, Any]]


# ---------------------------------------------------------------------------
# Deterministic remediation playbooks
# ---------------------------------------------------------------------------


@dataclass
class Playbook:
    """A known failure pattern and its programmatic fix."""

    name: str
    pattern: re.Pattern
    diagnose: Callable[[ToolFailure, re.Match], str]
    build_fix: Callable[[ToolFailure, re.Match], Optional[list[str]]]


def _port_in_use_fix(failure: ToolFailure, match: re.Match) -> Optional[list[str]]:
    """Find and kill the PID holding a port (Windows + POSIX)."""
    port = match.group("port")
    if sys.platform == "win32":
        # Resolve PID via netstat, then taskkill. Executed by `remediate`.
        return [
            "powershell",
            "-NoProfile",
            "-Command",
            f"$p = (Get-NetTCPConnection -LocalPort {port} -State Listen "
            f"-ErrorAction SilentlyContinue).OwningProcess; "
            f"if ($p) {{ Stop-Process -Id $p -Force; 'killed PID ' + $p }} "
            f"else {{ 'no process found on port {port}' }}",
        ]
    return ["bash", "-c", f"pid=$(lsof -ti tcp:{port}); [ -n \"$pid\" ] && kill -9 $pid && echo killed $pid || echo no process on {port}"]


def _make_dir_fix(failure: ToolFailure, match: re.Match) -> Optional[list[str]]:
    path = match.group("path")
    if sys.platform == "win32":
        return ["powershell", "-NoProfile", "-Command", f"New-Item -ItemType Directory -Force -Path '{path}' | Out-Null; 'created {path}'"]
    return ["mkdir", "-p", path]


PLAYBOOKS: list[Playbook] = [
    Playbook(
        name="port_in_use",
        pattern=re.compile(
            r"(?:EADDRINUSE|address already in use|Only one usage of each socket address).*?(?::|port\s*)(?P<port>\d{2,5})",
            re.IGNORECASE | re.DOTALL,
        ),
        diagnose=lambda f, m: f"Port {m.group('port')} is occupied by another process.",
        build_fix=_port_in_use_fix,
    ),
    Playbook(
        name="missing_directory",
        pattern=re.compile(
            r"(?:No such file or directory|cannot find the path specified).*?['\"](?P<path>[^'\"]+)['\"]",
            re.IGNORECASE | re.DOTALL,
        ),
        diagnose=lambda f, m: f"Target directory '{m.group('path')}' does not exist.",
        build_fix=_make_dir_fix,
    ),
    Playbook(
        name="permission_denied",
        pattern=re.compile(r"(?:Permission denied|Access is denied)", re.IGNORECASE),
        diagnose=lambda f, m: "Permission denied. No safe automatic fix; requires elevation.",
        build_fix=lambda f, m: None,  # unrecoverable programmatically
    ),
    Playbook(
        name="command_not_found",
        pattern=re.compile(r"(?:command not found|is not recognized as an internal or external command)", re.IGNORECASE),
        diagnose=lambda f, m: "The executable is not installed or not on PATH.",
        build_fix=lambda f, m: None,  # let the LLM choose an alternative tool
    ),
]


# ---------------------------------------------------------------------------
# Graph nodes
# ---------------------------------------------------------------------------


def build_self_healing_graph(
    llm,
    tools: Sequence[BaseTool],
    *,
    guard=None,  # optional auraos.guardrails.loop_breaker.ToolCallGuard
):
    """Compile the self-healing orchestrator graph.

    Parameters
    ----------
    llm:    A chat model supporting `.bind_tools(...)`.
    tools:  The MCP-backed tools to expose.
    guard:  Optional ToolCallGuard for loop prevention (system #3).
    """

    tool_registry: dict[str, BaseTool] = {t.name: t for t in tools}
    llm_with_tools = llm.bind_tools(list(tools))

    # -- agent ---------------------------------------------------------------

    async def agent(state: OrchestratorState) -> dict:
        response = await llm_with_tools.ainvoke(state["messages"])
        return {"messages": [response]}

    # -- tools (failure-aware executor) ---------------------------------------

    async def execute_tools(state: OrchestratorState) -> dict:
        """Execute pending tool calls; classify each outcome.

        Instead of LangGraph's stock ToolNode, this executor captures failures
        into `active_failure` so routing is deterministic.
        """
        # A remediation retry takes priority over new LLM tool calls.
        retry = state.get("retry_tool_call")
        if retry is not None:
            tool_calls = [retry]
        else:
            last = state["messages"][-1]
            tool_calls = list(getattr(last, "tool_calls", []) or [])

        messages: list[AnyMessage] = []
        failure: Optional[ToolFailure] = None

        for call in tool_calls:
            name, args, call_id = call["name"], call.get("args", {}), call["id"]

            # Guardrail hook (system #3): may veto the call entirely.
            if guard is not None:
                verdict = guard.check(name, args)
                if verdict is not None:
                    messages.append(ToolMessage(content=verdict, tool_call_id=call_id, name=name))
                    continue

            tool = tool_registry.get(name)
            if tool is None:
                messages.append(ToolMessage(content=f"ERROR: unknown tool '{name}'", tool_call_id=call_id, name=name))
                continue

            try:
                result = await tool.ainvoke(args)
                text = result if isinstance(result, str) else json.dumps(result, default=str)
            except Exception as exc:  # noqa: BLE001 — must never crash the graph
                text = f"EXCEPTION: {exc}"

            ok, exit_code = _classify(text)
            if guard is not None:
                guard.record(name, args, output=text, is_error=not ok)

            messages.append(ToolMessage(content=text, tool_call_id=call_id, name=name))

            if not ok and failure is None:
                prev = state.get("active_failure")
                attempts = prev.attempts if prev and prev.signature() == f"{name}:{json.dumps(args, sort_keys=True, default=str)}" else 0
                failure = ToolFailure(
                    tool_name=name,
                    tool_call_id=call_id,
                    args=args,
                    error_output=text[-4000:],
                    exit_code=exit_code,
                    attempts=attempts,
                )

        return {
            "messages": messages,
            "active_failure": failure,
            "retry_tool_call": None,
        }

    # -- analyze_failure -------------------------------------------------------

    async def analyze_failure(state: OrchestratorState) -> dict:
        failure = state["active_failure"]
        assert failure is not None

        # 1) Deterministic playbooks first — fast, free, reliable.
        for pb in PLAYBOOKS:
            m = pb.pattern.search(failure.error_output)
            if m:
                failure.diagnosis = f"[playbook:{pb.name}] {pb.diagnose(failure, m)}"
                failure.remediation_cmd = pb.build_fix(failure, m)
                return {"active_failure": failure}

        # 2) LLM diagnosis fallback for unknown failures.
        prompt = SystemMessage(content=(
            "You are a failure-diagnosis subsystem. A tool call failed.\n"
            f"Tool: {failure.tool_name}\nArgs: {json.dumps(failure.args, default=str)}\n"
            f"Error output:\n{failure.error_output}\n\n"
            "Respond with STRICT JSON: {\"diagnosis\": str, \"fix_command\": [str, ...] | null}. "
            "fix_command must be a safe, non-destructive shell command that removes the "
            "blocker (never rm -rf, format, or registry edits). Use null if no safe fix exists."
        ))
        try:
            response = await llm.ainvoke([prompt])
            raw = response.content
            data = json.loads(re.search(r"\{.*\}", raw, re.DOTALL).group(0))
            failure.diagnosis = f"[llm] {data.get('diagnosis', 'unknown')}"
            fix = data.get("fix_command")
            failure.remediation_cmd = fix if isinstance(fix, list) and fix else None
        except Exception:
            failure.diagnosis = "[llm] diagnosis failed to parse"
            failure.remediation_cmd = None

        return {"active_failure": failure}

    # -- remediate --------------------------------------------------------------

    async def remediate(state: OrchestratorState) -> dict:
        failure = state["active_failure"]
        assert failure is not None and failure.remediation_cmd is not None
        failure.attempts += 1

        try:
            import asyncio
            proc = await asyncio.create_subprocess_exec(
                *failure.remediation_cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            try:
                stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=30.0)
                fix_report = (stdout.decode() + stderr.decode()).strip() or f"exit {proc.returncode}"
            except asyncio.TimeoutError:
                proc.kill()
                fix_report = "remediation timed out"
        except Exception as exc:  # noqa: BLE001
            fix_report = f"remediation raised: {exc}"

        note = SystemMessage(content=(
            f"[AURA SELF-HEAL] Failure in `{failure.tool_name}` diagnosed: {failure.diagnosis} "
            f"Applied fix `{' '.join(failure.remediation_cmd)}` -> {fix_report}. "
            "Retrying the original tool call."
        ))

        # Re-queue the ORIGINAL call for a transparent retry.
        retry_call = {
            "name": failure.tool_name,
            "args": failure.args,
            "id": f"{failure.tool_call_id}-retry{failure.attempts}",
        }
        return {"messages": [note], "active_failure": failure, "retry_tool_call": retry_call}

    # -- escalate -----------------------------------------------------------------

    async def escalate(state: OrchestratorState) -> dict:
        failure = state["active_failure"]
        assert failure is not None
        report = AIMessage(content=(
            "I hit an unrecoverable failure and I'm stopping rather than looping.\n\n"
            f"**Tool:** `{failure.tool_name}`\n"
            f"**Args:** `{json.dumps(failure.args, default=str)}`\n"
            f"**Diagnosis:** {failure.diagnosis or 'unknown'}\n"
            f"**Remediation attempts:** {failure.attempts}/{MAX_REMEDIATION_ATTEMPTS}\n"
            f"**Last error:**\n```\n{failure.error_output[-1500:]}\n```\n"
            "Please resolve this manually or tell me how to proceed."
        ))
        return {"messages": [report], "active_failure": None, "retry_tool_call": None}

    # -- routing ---------------------------------------------------------------

    def route_from_agent(state: OrchestratorState) -> Literal["tools", "__end__"]:
        last = state["messages"][-1]
        return "tools" if getattr(last, "tool_calls", None) else END

    def route_after_tools(state: OrchestratorState) -> Literal["agent", "analyze_failure"]:
        return "analyze_failure" if state.get("active_failure") else "agent"

    def route_after_analysis(state: OrchestratorState) -> Literal["remediate", "escalate", "agent"]:
        failure = state["active_failure"]
        if failure.attempts >= MAX_REMEDIATION_ATTEMPTS:
            return "escalate"
        if failure.remediation_cmd:
            return "remediate"
        # No programmatic fix — hand the diagnosis to the agent so it can
        # change strategy (e.g. use a different tool) instead of retrying.
        return "agent"

    # -- assemble ----------------------------------------------------------------

    graph = StateGraph(OrchestratorState)
    graph.add_node("agent", agent)
    graph.add_node("tools", execute_tools)
    graph.add_node("analyze_failure", analyze_failure)
    graph.add_node("remediate", remediate)
    graph.add_node("escalate", escalate)

    graph.set_entry_point("agent")
    graph.add_conditional_edges("agent", route_from_agent)
    graph.add_conditional_edges("tools", route_after_tools)
    graph.add_conditional_edges("analyze_failure", route_after_analysis)
    graph.add_edge("remediate", "tools")
    graph.add_edge("escalate", END)

    return graph.compile()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_EXIT_CODE_RE = re.compile(r"exit(?:\s*code)?[:=\s]+(-?\d+)", re.IGNORECASE)
_ERROR_MARKERS = ("EXCEPTION:", "ERROR:", "Traceback (most recent call last)", "FAILED")


def _classify(output: str) -> tuple[bool, Optional[int]]:
    """Classify tool output as (success, exit_code)."""
    try:
        import json
        data = json.loads(output)
        if isinstance(data, dict):
            if "success" in data and not data["success"]:
                return False, data.get("exit_code")
            if "error" in data and data["error"]:
                return False, data.get("exit_code")
            if "exit_code" in data and data["exit_code"] != 0:
                return False, data["exit_code"]
    except Exception:
        pass

    m = _EXIT_CODE_RE.search(output)
    exit_code = int(m.group(1)) if m else None
    if exit_code not in (None, 0):
        return False, exit_code
    if any(marker in output for marker in _ERROR_MARKERS):
        return False, exit_code
    if '"success": false' in output.lower():
        return False, exit_code
    return True, exit_code
