"""
AuraOS — Orchestrator HTTP Server
=================================
FastAPI wrapper that exposes the LangGraph engine to the Node.js API Gateway.

This file is the ONLY entry point for the orchestrator. It imports and uses
the existing graph (graph/builder.py), agents, and state — without modifying them.

Routes (matched to what apps/api-gateway/src/middleware/orchestrator.js expects):
  GET  /health                       → {"status": "ok", ...}
  POST /run                          → Run a task to completion
  POST /approve/{task_id}?action=... → Resume a paused graph after approval

Start with:
  cd packages/orchestrator
  python server.py
"""

import os
import sys
import json
import traceback
from datetime import datetime, timezone

# Force UTF-8 output on Windows (cp1252 can't encode emoji like ✅ ⚠ 📂)
if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if sys.stderr.encoding and sys.stderr.encoding.lower() != "utf-8":
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from langchain_core.messages import HumanMessage, AIMessage

# ── Load env from the project root ────────────────────────────────────────────
root_env = os.path.join(os.path.dirname(__file__), "..", "..", ".env")
load_dotenv(root_env)
load_dotenv()  # also check local .env


# ── Import the existing graph builder (NOT modified) ──────────────────────────
from graph.builder import build_graph

# ── Build the graph once at startup ───────────────────────────────────────────
print("[SERVER] Building LangGraph state machine...")
graph_app = build_graph(use_memory_checkpointer=True)
print("[SERVER] ✅ Graph compiled and ready.\n")


# ── FastAPI app ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="AuraOS Orchestrator",
    description="LangGraph multi-agent orchestrator for AuraOS",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",   # API Gateway
        "http://127.0.0.1:3000",
        "http://localhost:5173",   # Vite dev server (future frontend)
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Request / Response schemas ────────────────────────────────────────────────
class TaskRequest(BaseModel):
    task_id: str
    prompt: str

class TaskResponse(BaseModel):
    task_id: str
    status: str                       # "completed" | "error" | "awaiting_approval"
    response: str | None = None       # Final AI response text
    error: str | None = None          # Error message if status == "error"
    approval_required: dict | None = None  # Pending tool call details if paused


# ── Helper: build the initial graph state from a prompt ───────────────────────
def _build_initial_state(task_id: str, prompt: str) -> dict:
    """
    Construct the AgentState dict expected by graph/state.py.
    This matches every field in the AgentState TypedDict.
    """
    return {
        "messages":          [HumanMessage(content=prompt)],
        "next_agent":        "supervisor",
        "task_id":           task_id,
        "task_prompt":       prompt,
        "task_plan":         [],
        "current_step":      0,
        "pending_tool_call": None,
        "approval_status":   None,
        "last_tool_result":  None,
        "final_response":    None,
        "persona":           "default",
        "error":             None,
        "retry_count":       0,
    }


# ── Helper: extract the final human-readable response ─────────────────────────
def _extract_response(state: dict) -> str:
    """
    Walk backward through the message list and return the last
    meaningful AI message as the response string.
    """
    # Prefer an explicit final_response if the graph set one
    if state.get("final_response"):
        return state["final_response"]

    # Otherwise, find the last AI message with content
    messages = state.get("messages", [])
    for msg in reversed(messages):
        content = getattr(msg, "content", None)
        if content and isinstance(content, str) and len(content) > 5:
            return content

    return "Task processed — no detailed response available."


# ── Helper: detect if the graph paused for approval ───────────────────────────
def _check_for_pending_approval(state: dict) -> dict | None:
    """
    If the graph was interrupted (interrupt_before on agent nodes),
    return the pending tool call details so the gateway can present
    an approval prompt to the user.
    """
    pending = state.get("pending_tool_call")
    approval = state.get("approval_status")

    if pending and approval == "pending":
        return {
            "tool_name":  pending.get("name", "unknown"),
            "arguments":  pending.get("args", {}),
            "risk_level": pending.get("risk_level", "HIGH"),
        }

    return None


# ══════════════════════════════════════════════════════════════════════════════
#  ROUTES
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/health")
def health():
    """Health check — the Node gateway calls this to verify we're alive."""
    return {
        "status": "ok",
        "service": "auraos-orchestrator",
        "version": "0.2.0",
        "llm_provider": os.getenv("LLM_PROVIDER", "mock"),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/run", response_model=TaskResponse)
async def run_task(req: TaskRequest):
    """
    Run a user prompt through the full LangGraph pipeline.

    The graph will either:
      1. Complete fully → status="completed", response=<AI summary>
      2. Pause at a HIGH-risk tool → status="awaiting_approval", approval_required={...}
      3. Error out → status="error", error=<message>

    The Node gateway (POST /api/chat) calls this endpoint.
    """
    task_id = req.task_id
    prompt = req.prompt.strip()
    config = {"configurable": {"thread_id": task_id}}

    print(f"\n{'='*60}")
    print(f"[TASK] {task_id} — \"{prompt[:80]}...\"")
    print(f"{'='*60}")

    try:
        initial_state = _build_initial_state(task_id, prompt)

        # Run the graph — it will execute until it hits END or an interrupt
        final_state = await graph_app.ainvoke(initial_state, config=config)

        # ── Check if the graph paused for approval ────────────────────────
        pending_approval = _check_for_pending_approval(final_state)
        if pending_approval:
            print(f"[TASK] {task_id} — ⛔ PAUSED for approval: {pending_approval['tool_name']}")
            return TaskResponse(
                task_id=task_id,
                status="awaiting_approval",
                response=f"Action requires your approval: {pending_approval['tool_name']}({json.dumps(pending_approval['arguments'])})",
                approval_required=pending_approval,
            )

        # ── Check for errors ──────────────────────────────────────────────
        if final_state.get("error"):
            print(f"[TASK] {task_id} — ❌ Error: {final_state['error']}")
            return TaskResponse(
                task_id=task_id,
                status="error",
                response=_extract_response(final_state),
                error=final_state["error"],
            )

        # ── Success ───────────────────────────────────────────────────────
        response_text = _extract_response(final_state)
        print(f"[TASK] {task_id} — ✅ Completed")
        print(f"[TASK] Response preview: {response_text[:120]}...")

        return TaskResponse(
            task_id=task_id,
            status="completed",
            response=response_text,
        )

    except Exception as e:
        error_detail = f"{type(e).__name__}: {str(e)}"
        print(f"[TASK] {task_id} — 💥 Exception: {error_detail}")
        traceback.print_exc()

        return TaskResponse(
            task_id=task_id,
            status="error",
            error=error_detail,
        )


# ── Streaming endpoint ────────────────────────────────────────────────────────

from fastapi.responses import StreamingResponse
import asyncio

@app.post("/stream")
async def stream_task(req: TaskRequest):
    """
    Stream a user prompt through the LangGraph pipeline using NDJSON.

    Instead of blocking until completion, this endpoint streams one JSON
    object per line as each graph node starts/ends, tools are selected,
    results arrive, or approval is needed.

    The Node.js gateway reads this stream line-by-line and broadcasts
    each event to connected WebSocket clients in real-time.

    Content-Type: application/x-ndjson
    """
    task_id = req.task_id
    prompt = req.prompt.strip()
    config = {"configurable": {"thread_id": task_id}}

    print(f"\n{'='*60}")
    print(f"[STREAM] {task_id} — \"{prompt[:80]}\"")
    print(f"{'='*60}")

    async def event_generator():
        """Async generator that yields NDJSON lines."""
        try:
            initial_state = _build_initial_state(task_id, prompt)

            # Emit task_started
            yield _ndjson({"event": "task_started", "task_id": task_id})

            # Track which nodes we've seen to emit proper start/end events
            active_nodes = set()
            last_response = ""
            hit_interrupt = False

            async for event in graph_app.astream_events(
                initial_state, config=config, version="v2"
            ):
                kind = event.get("event", "")
                name = event.get("name", "")
                tags = event.get("tags", [])

                # ── Node lifecycle events ────────────────────────────────
                if kind == "on_chain_start" and name in (
                    "supervisor", "sys_admin", "web_operator",
                    "approval_gate", "execute_tool"
                ):
                    active_nodes.add(name)
                    label = {
                        "supervisor":    "Planning...",
                        "sys_admin":     "Sys-Admin executing...",
                        "web_operator":  "Web browsing...",
                        "approval_gate": "Approval required",
                        "execute_tool":  "Running approved tool...",
                    }.get(name, name)
                    yield _ndjson({
                        "event": "node_start",
                        "task_id": task_id,
                        "node": name,
                        "label": label,
                    })

                elif kind == "on_chain_end" and name in (
                    "supervisor", "sys_admin", "web_operator",
                    "approval_gate", "execute_tool"
                ):
                    active_nodes.discard(name)
                    output = event.get("data", {}).get("output", {})

                    # Extract useful routing info from supervisor
                    node_data = {}
                    if name == "supervisor":
                        node_data["next_agent"] = output.get("next_agent", "")
                        # Check if this is the final response
                        msgs = output.get("messages", [])
                        for m in msgs:
                            content = getattr(m, "content", "")
                            if "Task complete" in content or "Task concluded" in content:
                                last_response = content

                    # Detect tool selection from sys_admin output
                    if name == "sys_admin":
                        last_result = output.get("last_tool_result")
                        pending = output.get("pending_tool_call")

                        if last_result and isinstance(last_result, dict):
                            tool_name = last_result.get("tool_name", "unknown")
                            risk = last_result.get("risk_level", "LOW")
                            success = last_result.get("success")

                            yield _ndjson({
                                "event": "tool_selected",
                                "task_id": task_id,
                                "tool": tool_name,
                                "args": {},
                                "risk": risk,
                            })
                            yield _ndjson({
                                "event": "tool_result",
                                "task_id": task_id,
                                "tool": tool_name,
                                "success": success is True,
                                "data": {k: v for k, v in last_result.items()
                                         if k not in ("tool_name", "risk_level")},
                            })

                        # Check if approval is pending
                        if pending and output.get("approval_status") == "pending":
                            hit_interrupt = True
                            yield _ndjson({
                                "event": "approval_required",
                                "task_id": task_id,
                                "tool": pending.get("name", "unknown"),
                                "args": pending.get("args", {}),
                                "risk": pending.get("risk_level", "HIGH"),
                            })

                    if name == "execute_tool":
                        last_result = output.get("last_tool_result")
                        if last_result and isinstance(last_result, dict):
                            yield _ndjson({
                                "event": "tool_result",
                                "task_id": task_id,
                                "tool": last_result.get("tool_name", "approved_tool"),
                                "success": last_result.get("success") is True,
                                "data": {k: v for k, v in last_result.items()
                                         if k not in ("tool_name", "risk_level")},
                            })

                    yield _ndjson({
                        "event": "node_end",
                        "task_id": task_id,
                        "node": name,
                        "data": node_data,
                    })

            # ── Stream ended — determine final outcome ────────────────────
            if hit_interrupt:
                # Graph paused for approval — the client should wait
                # for the user to approve/deny, then call /approve/{task_id}
                print(f"[STREAM] {task_id} — Paused for approval")
                # Don't emit task_complete — the approval_required event
                # already told the client what to do
            else:
                # Graph completed — extract the final response
                # Get the final state from the checkpointer
                final_state_snapshot = await asyncio.to_thread(
                    lambda: graph_app.get_state(config)
                )
                final_state = final_state_snapshot.values if final_state_snapshot else {}

                response_text = _extract_response(final_state)

                if final_state.get("error"):
                    yield _ndjson({
                        "event": "task_error",
                        "task_id": task_id,
                        "error": final_state["error"],
                    })
                    print(f"[STREAM] {task_id} — Error: {final_state['error']}")
                else:
                    yield _ndjson({
                        "event": "task_complete",
                        "task_id": task_id,
                        "response": response_text,
                    })
                    print(f"[STREAM] {task_id} — Completed")

        except Exception as e:
            error_detail = f"{type(e).__name__}: {str(e)}"
            print(f"[STREAM] {task_id} — Exception: {error_detail}")
            traceback.print_exc()
            yield _ndjson({
                "event": "task_error",
                "task_id": task_id,
                "error": error_detail,
            })

    return StreamingResponse(
        event_generator(),
        media_type="application/x-ndjson",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",  # Disable nginx buffering if present
        },
    )


def _ndjson(obj: dict) -> str:
    """Serialize a dict to a newline-delimited JSON string."""
    return json.dumps(obj, default=str, ensure_ascii=False) + "\n"

@app.post("/approve/{task_id}", response_model=TaskResponse)
async def approve_task(
    task_id: str,
    action: str = Query(default="approve", description="'approve' or 'deny'"),
):
    """
    Resume a paused graph after a human approval decision.

    The Node gateway calls this when the user clicks APPROVE or DENY
    in the Approval Queue UI.

    If approved  → the paused tool executes, graph continues.
    If denied    → the Supervisor receives the denial and re-plans.
    """
    config = {"configurable": {"thread_id": task_id}}
    approval_status = "approved" if action == "approve" else "denied"

    print(f"\n[APPROVAL] Task {task_id} — {'✅ APPROVED' if action == 'approve' else '❌ DENIED'}")

    try:
        # Resume the graph with the updated approval status
        final_state = await graph_app.ainvoke(
            {"approval_status": approval_status},
            config=config,
        )

        response_text = _extract_response(final_state)

        # The graph may hit ANOTHER approval gate after resuming
        pending_approval = _check_for_pending_approval(final_state)
        if pending_approval:
            return TaskResponse(
                task_id=task_id,
                status="awaiting_approval",
                response=f"Another action requires approval: {pending_approval['tool_name']}",
                approval_required=pending_approval,
            )

        return TaskResponse(
            task_id=task_id,
            status="completed",
            response=response_text,
        )

    except Exception as e:
        error_detail = f"{type(e).__name__}: {str(e)}"
        traceback.print_exc()
        return TaskResponse(
            task_id=task_id,
            status="error",
            error=error_detail,
        )


@app.post("/approve-stream/{task_id}")
async def approve_task_stream(
    task_id: str,
    action: str = Query(default="approve", description="'approve' or 'deny'"),
):
    """
    Resume a paused graph and STREAM the execution events via NDJSON.

    This is the streaming counterpart of /approve/{task_id}.
    After the user approves/denies, the gateway calls this endpoint and
    pipes the NDJSON events through WebSocket to the React client — exactly
    like /stream does for the initial prompt.
    """
    config = {"configurable": {"thread_id": task_id}}
    approval_status = "approved" if action == "approve" else "denied"

    print(f"\n[APPROVAL-STREAM] Task {task_id} — {'APPROVED' if action == 'approve' else 'DENIED'}")

    async def approval_event_generator():
        try:
            # Emit the approval decision event
            yield _ndjson({
                "event": "task_approved" if action == "approve" else "task_denied",
                "task_id": task_id,
                "action": action,
            })

            if action != "approve":
                # Denied — emit task_complete with denial message
                yield _ndjson({
                    "event": "task_complete",
                    "task_id": task_id,
                    "response": "Action was denied by the user. The agent will re-plan.",
                })
                return

            # Resume the graph with approval and stream events
            active_nodes = set()
            hit_interrupt = False

            # Update the state as if approval_gate completed
            await asyncio.to_thread(
                lambda: graph_app.update_state(
                    config, 
                    {"approval_status": approval_status}, 
                    as_node="approval_gate"
                )
            )

            async for event in graph_app.astream_events(
                None,
                config=config,
                version="v2",
            ):
                kind = event.get("event", "")
                name = event.get("name", "")

                if kind == "on_chain_start" and name in (
                    "supervisor", "sys_admin", "web_operator",
                    "approval_gate", "execute_tool"
                ):
                    active_nodes.add(name)
                    label = {
                        "supervisor":    "Planning...",
                        "sys_admin":     "Sys-Admin executing...",
                        "web_operator":  "Web browsing...",
                        "approval_gate": "Approval required",
                        "execute_tool":  "Running approved tool...",
                    }.get(name, name)
                    yield _ndjson({
                        "event": "node_start",
                        "task_id": task_id,
                        "node": name,
                        "label": label,
                    })

                elif kind == "on_chain_end" and name in (
                    "supervisor", "sys_admin", "web_operator",
                    "approval_gate", "execute_tool"
                ):
                    active_nodes.discard(name)
                    output = event.get("data", {}).get("output", {})
                    node_data = {}

                    if name == "supervisor":
                        node_data["next_agent"] = output.get("next_agent", "")

                    if name == "sys_admin":
                        last_result = output.get("last_tool_result")
                        pending = output.get("pending_tool_call")
                        if last_result and isinstance(last_result, dict):
                            yield _ndjson({
                                "event": "tool_selected",
                                "task_id": task_id,
                                "tool": last_result.get("tool_name", "unknown"),
                                "args": {},
                                "risk": last_result.get("risk_level", "LOW"),
                            })
                            yield _ndjson({
                                "event": "tool_result",
                                "task_id": task_id,
                                "tool": last_result.get("tool_name", "unknown"),
                                "success": last_result.get("success") is True,
                                "data": {k: v for k, v in last_result.items()
                                         if k not in ("tool_name", "risk_level")},
                            })
                        if pending and output.get("approval_status") == "pending":
                            hit_interrupt = True
                            yield _ndjson({
                                "event": "approval_required",
                                "task_id": task_id,
                                "tool": pending.get("name", "unknown"),
                                "args": pending.get("args", {}),
                                "risk": pending.get("risk_level", "HIGH"),
                            })

                    if name == "execute_tool":
                        last_result = output.get("last_tool_result")
                        if last_result and isinstance(last_result, dict):
                            yield _ndjson({
                                "event": "tool_result",
                                "task_id": task_id,
                                "tool": last_result.get("tool_name", "approved_tool"),
                                "success": last_result.get("success") is True,
                                "data": {k: v for k, v in last_result.items()
                                         if k not in ("tool_name", "risk_level")},
                            })

                    yield _ndjson({
                        "event": "node_end",
                        "task_id": task_id,
                        "node": name,
                        "data": node_data,
                    })

            # Stream ended
            if not hit_interrupt:
                final_state_snapshot = await asyncio.to_thread(
                    lambda: graph_app.get_state(config)
                )
                final_state = final_state_snapshot.values if final_state_snapshot else {}
                response_text = _extract_response(final_state)

                if final_state.get("error"):
                    yield _ndjson({
                        "event": "task_error",
                        "task_id": task_id,
                        "error": final_state["error"],
                    })
                else:
                    yield _ndjson({
                        "event": "task_complete",
                        "task_id": task_id,
                        "response": response_text,
                    })

        except Exception as e:
            error_detail = f"{type(e).__name__}: {str(e)}"
            print(f"[APPROVAL-STREAM] {task_id} — Exception: {error_detail}")
            traceback.print_exc()
            yield _ndjson({
                "event": "task_error",
                "task_id": task_id,
                "error": error_detail,
            })

    return StreamingResponse(
        approval_event_generator(),
        media_type="application/x-ndjson",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )

# ══════════════════════════════════════════════════════════════════════════════
#  ENTRY POINT
# ══════════════════════════════════════════════════════════════════════════════

if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("ORCHESTRATOR_PORT", 8000))

    print("")
    print("╔══════════════════════════════════════════════════╗")
    print("║       AuraOS Orchestrator — Starting             ║")
    print(f"║  Port:         {port}                              ║")
    print(f"║  LLM Provider: {os.getenv('LLM_PROVIDER', 'mock'):<33} ║")
    print(f"║  LLM Model:    {os.getenv('LLM_MODEL', 'N/A (mock)'):<33} ║")
    print("╚══════════════════════════════════════════════════╝")
    print("")

    uvicorn.run(
        "server:app",
        host="127.0.0.1",
        port=port,
        reload=True,
        log_level="info",
    )
