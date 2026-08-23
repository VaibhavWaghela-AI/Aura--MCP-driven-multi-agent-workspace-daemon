"""
AuraOS — Pre-Execution Hook & Conditional Routing
This module implements the security-critical gate between an agent's intent
and actual tool execution. Risk classification happens here — in code, not in prompts.
"""

from graph.state import AgentState


# ── Pre-Execution Hook ─────────────────────────────────────────────────────────
def pre_execution_hook(state: AgentState) -> dict:
    """
    Evaluates the pending tool call and decides if the graph should be
    interrupted for human approval.

    Returns a dict that updates the graph state.
    Called automatically by the graph builder before any tool-executing node.
    """
    pending = state.get("pending_tool_call")

    if not pending:
        # No tool pending — nothing to gate
        return {"approval_status": None}

    risk = pending.get("risk_level", "HIGH")  # Default to HIGH if unknown

    if risk == "HIGH":
        # Always interrupt — no exceptions
        print(f"[PRE-EXEC HOOK] HIGH risk tool '{pending['name']}' — interrupting for approval.")
        return {"approval_status": "pending"}

    if risk == "MEDIUM":
        # In Phase 1 we auto-approve MEDIUM; Phase 2 will make this configurable per user
        print(f"[PRE-EXEC HOOK] 🟡 MEDIUM risk tool '{pending['name']}' — auto-approved.")
        return {"approval_status": "approved"}

    # LOW risk — execute silently
    print(f"[PRE-EXEC HOOK] 🟢 LOW risk tool '{pending['name']}' — executing.")
    return {"approval_status": "approved"}


# ── Supervisor Routing ─────────────────────────────────────────────────────────
def route_from_supervisor(state: AgentState) -> str:
    """
    Conditional edge function called after the Supervisor node executes.
    Reads state['next_agent'] and returns the name of the next node.
    """
    next_agent = state.get("next_agent", "END")

    if next_agent == "sys_admin":
        return "sys_admin"
    elif next_agent == "web_operator":
        return "web_operator"
    elif next_agent == "END":
        return "END"
    else:
        print(f"[ROUTER] Unknown next_agent: '{next_agent}' — defaulting to END.")
        return "END"


# ── Approval Gate ──────────────────────────────────────────────────────────────
def route_from_approval_gate(state: AgentState) -> str:
    """
    Conditional edge after the Pre-Execution Hook.
    If approval is pending, the graph is interrupted (LangGraph handles this
    via interrupt_before). This function handles the RESUME path.
    """
    status = state.get("approval_status")

    if status == "approved":
        return "execute_tool"
    elif status == "denied":
        # Route back to supervisor so it can re-plan
        return "supervisor"
    else:
        # Still pending — this path should not be reached in normal flow
        return "supervisor"


# ── Agent Loop Routing ────────────────────────────────────────────────────────
def route_after_agent(state: AgentState) -> str:
    """
    After an agent (sys_admin or web_operator) finishes a step,
    always return to the Supervisor for evaluation.
    """
    return "supervisor"
