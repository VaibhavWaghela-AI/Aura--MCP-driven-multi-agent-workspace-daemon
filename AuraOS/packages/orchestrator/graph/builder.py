"""
AuraOS — LangGraph Graph Builder
Assembles the multi-agent state machine with all nodes, edges, and checkpointing.
"""

import os
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver

from graph.state import AgentState
from graph.hooks import route_from_supervisor, route_from_approval_gate
from agents.supervisor import supervisor_node
from agents.sys_admin import sys_admin_node
from agents.web_operator import web_operator_node
from guardrails.loop_breaker import ToolCallGuard
from graph.self_healing import (
    analyze_failure_node,
    remediate_node,
    escalate_node,
    MAX_REMEDIATION_ATTEMPTS,
)


def build_graph(checkpointer=None):
    """
    Construct and compile the AuraOS LangGraph state machine.

    Args:
        checkpointer: An optional checkpoint saver (e.g. AsyncSqliteSaver) for persistent memory.

    Returns:
        A compiled LangGraph application ready to invoke.
    """

    # ── Graph definition ───────────────────────────────────────────────────────
    graph = StateGraph(AgentState)

    # ── Ironclad: Loop-prevention guardrail ─────────────────────────────────
    guard = ToolCallGuard(window_size=5, hard_loop_threshold=3, cooldown_calls=3)

    # ── Register nodes ─────────────────────────────────────────────────────────
    graph.add_node("supervisor",    supervisor_node)
    graph.add_node("sys_admin",     sys_admin_node)
    graph.add_node("web_operator",  web_operator_node)

    # Dummy nodes for the approval flow
    def approval_gate_node(state: AgentState):
        return {}

    async def execute_tool_node(state: AgentState):
        # We only get here if approved
        pending = state.get("pending_tool_call")
        if not pending:
            return {"approval_status": None}
        
        # Execute tool via direct subprocess (avoids anyio TaskGroup conflicts)
        import os, json, sys, asyncio
        from langchain_core.messages import AIMessage
        
        tool_name = pending["name"]
        tool_args = pending.get("args", {})

        # Ironclad: Check guardrail before execution
        veto = guard.check(tool_name, tool_args)
        if veto is not None:
            return {
                "messages": [AIMessage(content=f"⚠️ [Guardrail] {veto}")],
                "last_tool_result": {"error": veto, "success": False, "tool_name": tool_name},
                "pending_tool_call": None,
                "approval_status": None,
            }

        mcp_server_dir = os.path.abspath(os.path.join(
            os.path.dirname(__file__), "..", "..", "mcp_system"
        ))
        
        runner_script = f"""
import sys, json, os
sys.path.insert(0, {mcp_server_dir!r})
os.chdir({mcp_server_dir!r})
from server import TOOL_REGISTRY
entry = TOOL_REGISTRY.get({tool_name!r})
if not entry:
    print(json.dumps({{"error": "Unknown tool: {tool_name}", "success": False}}))
    sys.exit(0)
tool_fn = entry["fn"]
risk = entry["risk"]
args = json.loads({json.dumps(tool_args)!r})
try:
    result = tool_fn(**args)
    result["risk_level"] = risk
    result["tool_name"] = {tool_name!r}
    print(json.dumps(result, default=str))
except Exception as e:
    print(json.dumps({{"error": str(e), "tool_name": {tool_name!r}, "risk_level": risk, "success": False}}))
"""
        
        try:
            import subprocess
            def _run_sync():
                return subprocess.run(
                    [sys.executable, "-c", runner_script],
                    capture_output=True,
                    text=True,
                    timeout=300,
                    cwd=mcp_server_dir
                )
            
            proc = await asyncio.to_thread(_run_sync)
            
            if proc.returncode != 0:
                err_output = proc.stderr.strip() or proc.stdout.strip()
                tool_result_data = {"error": f"Process exited with {proc.returncode}. Output: {err_output[:300]}", "success": False}
            else:
                output = proc.stdout.strip()
                tool_result_data = {}
                
                if output:
                    for line in reversed(output.splitlines()):
                        line = line.strip()
                        if line.startswith("{"):
                            tool_result_data = json.loads(line)
                            break
                
                if not tool_result_data:
                    err_output = proc.stderr.strip()
                    tool_result_data = {"error": f"No JSON output. stderr: {err_output[:300]}", "success": False}
            
            tool_result_data.setdefault("tool_name", pending["name"])
            tool_result_data.setdefault("risk_level", pending.get("risk_level", "HIGH"))

            # Ironclad: Record tool execution for loop detection
            is_error = tool_result_data.get("success") is False
            guard.record(tool_name, tool_args, output=json.dumps(tool_result_data, default=str)[:2000], is_error=is_error)

            result_summary = json.dumps(tool_result_data, indent=2)[:50000]

            # Ironclad: Self-Healing — build active_failure when tool reports failure
            if tool_result_data.get("success") is False:
                msg_content = f"❌ [Tool Executor ERROR] Tool '{pending['name']}' failed.\nResult: {result_summary}"
                prev_failure = state.get("active_failure") or {}
                active_failure = {
                    "tool_name": tool_name,
                    "args": tool_args,
                    "error_output": json.dumps(tool_result_data, default=str)[:4000],
                    "exit_code": tool_result_data.get("exit_code"),
                    "diagnosis": None,
                    "remediation_cmd": None,
                    "attempts": (
                        prev_failure.get("attempts", 0)
                        if prev_failure.get("tool_name") == tool_name
                        else 0
                    ),
                }
            else:
                msg_content = f"✅ [Tool Executor] Tool '{pending['name']}' executed successfully.\nResult: {result_summary}"
                active_failure = None

            return {
                "messages": [AIMessage(content=msg_content)],
                "last_tool_result": tool_result_data,
                "pending_tool_call": None,
                "approval_status": None,
                "active_failure": active_failure,
                "retry_tool_call": None,
            }
        except Exception as e:
            return {
                "messages": [AIMessage(content=f"[Tool Executor ERROR] {str(e)}")],
                "error": str(e),
                "pending_tool_call": None,
                "approval_status": None,
                "active_failure": None,
                "retry_tool_call": None,
            }

    graph.add_node("approval_gate", approval_gate_node)
    graph.add_node("execute_tool", execute_tool_node)

    # ── Ironclad: Self-Healing nodes ───────────────────────────────────────
    graph.add_node("analyze_failure", analyze_failure_node)
    graph.add_node("remediate", remediate_node)
    graph.add_node("escalate", escalate_node)

    # ── Entry point ────────────────────────────────────────────────────────────
    graph.set_entry_point("supervisor")

    # ── Edges ──────────────────────────────────────────────────────────────────

    # After the Supervisor runs, route to the appropriate specialist agent (or END)
    graph.add_conditional_edges(
        "supervisor",
        route_from_supervisor,
        {
            "sys_admin":    "sys_admin",
            "web_operator": "web_operator",
            "END":          END,
        },
    )

    # Sys-Admin either finishes directly (LOW risk) or routes to approval gate (HIGH risk)
    def route_from_sys_admin(state: AgentState):
        if state.get("approval_status") == "pending":
            return "approval_gate"
        return "supervisor"
    
    graph.add_conditional_edges("sys_admin", route_from_sys_admin, ["approval_gate", "supervisor"])
    
    # Approval Gate routing
    graph.add_conditional_edges("approval_gate", route_from_approval_gate, ["execute_tool", "supervisor"])

    # After Tool Execution, route to self-healing or back to supervisor
    def route_after_execute(state: AgentState):
        if state.get("active_failure"):
            return "analyze_failure"
        return "supervisor"

    graph.add_conditional_edges(
        "execute_tool", route_after_execute, ["analyze_failure", "supervisor"]
    )

    # ── Ironclad: Self-Healing edges ───────────────────────────────────────
    def route_after_analysis(state: AgentState):
        failure = state.get("active_failure", {})
        if failure.get("attempts", 0) >= MAX_REMEDIATION_ATTEMPTS:
            return "escalate"
        if failure.get("remediation_cmd"):
            return "remediate"
        return "supervisor"  # No fix found, let agent re-plan

    graph.add_conditional_edges(
        "analyze_failure", route_after_analysis, ["remediate", "escalate", "supervisor"]
    )
    graph.add_edge("remediate", "execute_tool")
    graph.add_edge("escalate", "supervisor")

    # After Web Operator finishes a step, check if it needs approval
    def route_from_web_operator(state: AgentState):
        if state.get("approval_status") == "pending":
            return "approval_gate"
        return "supervisor"

    graph.add_conditional_edges("web_operator", route_from_web_operator, ["approval_gate", "supervisor"])

    # ── Compile ────────────────────────────────────────────────────────────────
    # interrupt_before=["approval_gate"] tells LangGraph to pause ONLY when
    # a tool requires human approval.
    app = graph.compile(
        checkpointer=checkpointer,
        interrupt_before=["approval_gate"],
    )

    return app
