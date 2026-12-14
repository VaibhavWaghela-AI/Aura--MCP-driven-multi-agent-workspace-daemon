"""
AuraOS — Orchestrator Entry Point
Exposes the LangGraph graph via FastAPI for the API Gateway (Teammate 2) to call.
"""

import os
import uuid
import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from langchain_core.messages import HumanMessage

from graph.builder import build_graph

load_dotenv()

# ── Build the graph on startup ─────────────────────────────────────────────────
graph_app = build_graph(use_memory_checkpointer=True)


# ── FastAPI app ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="AuraOS Orchestrator",
    description="LangGraph multi-agent orchestrator for AuraOS",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3001"],  # API Gateway only
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Request / Response models ──────────────────────────────────────────────────
class TaskRequest(BaseModel):
    task_id:  str
    prompt:   str


class TaskResponse(BaseModel):
    task_id:  str
    status:   str
    response: str | None = None
    error:    str | None = None


# ── Routes ────────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"status": "ok", "service": "auraos-orchestrator"}


@app.post("/run", response_model=TaskResponse)
async def run_task(req: TaskRequest):
    """
    Submit a task to the LangGraph graph and run it to completion (or first interrupt).
    """
    config = {"configurable": {"thread_id": req.task_id}}

    initial_state = {
        "messages":          [HumanMessage(content=req.prompt)],
        "next_agent":        "supervisor",
        "task_id":           req.task_id,
        "task_prompt":       req.prompt,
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

    try:
        final_state = await graph_app.ainvoke(initial_state, config=config)
        return TaskResponse(
            task_id=req.task_id,
            status="completed" if not final_state.get("error") else "error",
            response=final_state.get("final_response") or _extract_last_response(final_state),
            error=final_state.get("error"),
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/approve/{task_id}", response_model=TaskResponse)
async def approve_task(task_id: str, action: str = "approve"):
    """
    Resume a paused graph after a human approval decision.
    action: "approve" | "deny"
    """
    config = {"configurable": {"thread_id": task_id}}
    approval_status = "approved" if action == "approve" else "denied"

    try:
        final_state = await graph_app.ainvoke(
            {"approval_status": approval_status},
            config=config,
        )
        return TaskResponse(
            task_id=task_id,
            status="completed",
            response=_extract_last_response(final_state),
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


def _extract_last_response(state: dict) -> str:
    """Pull the last AI message content as the response summary."""
    messages = state.get("messages", [])
    for msg in reversed(messages):
        if hasattr(msg, "content") and msg.content:
            return msg.content
    return "Task completed."


# ── Dev runner ────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("ORCHESTRATOR_PORT", 8000))
    uvicorn.run("main:app", host="127.0.0.1", port=port, reload=True)
