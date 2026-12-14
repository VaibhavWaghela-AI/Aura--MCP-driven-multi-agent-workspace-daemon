"""
AuraOS — FastAPI server (v2)
============================

Wires the five next-gen subsystems into the existing FastAPI + WebSocket app:

  1. UnifiedMemory (ChromaDB RAG)          -> app.state.memory
  2. Autonomous cross-pollinating supervisor -> build_supervisor_graph(...)
  3. Proactivity                            -> POST /api/orchestrate (daemon target)
  4. PluginLoader (AgentSkills)             -> app.state.plugins
  5. LLMFactory (Mixture of Agents)         -> app.state.llm

Two entry points share one execution path (`run_orchestration`):
  * WebSocket  /ws            — interactive user tasks (streams step events)
  * POST       /api/orchestrate — autonomous tasks from the proactive daemon

Every task run:
  RAG recall -> route model -> plan -> chain sub-agents -> synthesize
  -> persist episode back into memory.

This file shows the integration points; sub-agent executors are thin wrappers
you can back with `self_healing_graph.build_self_healing_graph(...)`.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager
from typing import Any, Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from auraos.memory import Episode, ToolAction, UnifiedMemory
from auraos.models import LLMFactory, TaskClass
from auraos.orchestrator import build_supervisor_graph
from auraos.plugins import PluginLoader

logging.basicConfig(level=logging.INFO, format="%(asctime)s [server_v2] %(levelname)s: %(message)s")
logger = logging.getLogger("auraos.server")


# --- Request/response schemas ---------------------------------------------


class TaskRequest(BaseModel):
    """Accepted by /api/orchestrate (and produced by the proactive daemon)."""

    goal: str
    source: str = "user"
    trigger: Optional[str] = None
    severity: Optional[str] = None
    context: dict[str, Any] = Field(default_factory=dict)
    autonomous: bool = False
    session_id: Optional[str] = None


class TaskResult(BaseModel):
    ok: bool
    task_class: str
    final: str
    steps: list[dict[str, Any]]
    memory_id: Optional[str] = None


# --- Sub-agent executors ---------------------------------------------------
# Each is an async (task, context) -> str callable. In production, back these
# with a compiled self-healing ReAct graph per agent. Here they demonstrate the
# contract and model routing.


def _make_sub_agent(name: str, factory: LLMFactory, task_class: TaskClass):
    async def _run(task: str, context: str) -> str:
        model = factory.get_langchain_model(task_class)
        from langchain_core.messages import HumanMessage, SystemMessage

        system = SystemMessage(content=(
            f"You are the AuraOS '{name}' sub-agent. Execute the assigned step "
            "precisely. If prior-step context is provided, build on it."
        ))
        prompt = task if not context else f"{context}\n\nYOUR STEP:\n{task}"
        try:
            resp = await model.ainvoke([system, HumanMessage(content=prompt)])
            return resp.content
        except Exception as exc:  # noqa: BLE001 — never crash the graph
            return f"ERROR: '{name}' sub-agent failed: {exc}"

    return _run


# --- App lifecycle ---------------------------------------------------------


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 5) Multi-model routing.
    app.state.llm = LLMFactory()

    # 1) Unified memory (ChromaDB) — warm up at boot.
    app.state.memory = UnifiedMemory()
    await app.state.memory.initialize()

    # 4) Plugin engine — scan plugins/ and expose AgentSkills.
    app.state.plugins = PluginLoader("plugins")
    app.state.plugins.load()

    # 2) Autonomous supervisor with cross-pollination + RAG.
    factory: LLMFactory = app.state.llm
    sub_agents = {
        "web_operator": _make_sub_agent("web_operator", factory, TaskClass.GENERAL),
        "sys_admin": _make_sub_agent("sys_admin", factory, TaskClass.CODING),
        "researcher": _make_sub_agent("researcher", factory, TaskClass.LONG_CONTEXT),
    }
    planner = factory.get_langchain_model(TaskClass.GENERAL)
    app.state.supervisor = build_supervisor_graph(
        planner, sub_agents, memory=app.state.memory
    )
    app.state.sub_agent_names = list(sub_agents)

    logger.info("AuraOS v2 online. Routing: %s", factory.describe_routing())
    yield
    logger.info("AuraOS v2 shutting down.")


app = FastAPI(title="AuraOS", version="2.0.0", lifespan=lifespan)


# --- Shared execution path -------------------------------------------------


async def run_orchestration(
    app: FastAPI, req: TaskRequest, emit=None
) -> TaskResult:
    """The one true task pipeline used by both WS and HTTP entry points.

    `emit` is an optional async callback(event: dict) for streaming progress
    to a WebSocket client.
    """
    memory: UnifiedMemory = app.state.memory
    factory: LLMFactory = app.state.llm
    supervisor = app.state.supervisor

    async def _emit(event: dict) -> None:
        if emit is not None:
            try:
                await emit(event)
            except Exception:  # noqa: BLE001 — a dead socket must not kill the task
                pass

    # Route model class for telemetry (the supervisor plans with GENERAL; each
    # sub-agent already routes internally, but we surface the top-level class).
    task_class = await factory.classify(req.goal)
    await _emit({"type": "routing", "task_class": task_class.value})

    import re
    # Inject UI rendering instructions for the planner
    ui_instructions = (
        "\n\n[SYSTEM: DYNAMIC UI RENDERING]\n"
        "You can render rich interactive UI by outputting JSON inside ```ui blocks.\n"
        "You MUST compose layouts using these atomic primitives (like Lego blocks):\n\n"
        "LAYOUT PRIMITIVES:\n"
        "- Card: Glassmorphic container. Props: gradient (array of 2 color names). Has children[].\n"
        "- HStack: Horizontal row. Props: justify, align, gap. Has children[].\n"
        "- VStack: Vertical stack. Props: align, gap. Has children[].\n"
        "- Grid: CSS Grid. Props: cols (number). Has children[].\n\n"
        "CONTENT PRIMITIVES:\n"
        "- Text: Props: content (string), size (xs/sm/md/lg/xl/2xl/3xl), color (white/muted/dim/cyan/magenta/green/red/amber/purple/blue/orange/pink or any hex), weight (normal/medium/semibold/bold), mono (bool).\n"
        "- Badge: Colored pill label. Props: label, color.\n"
        "- Icon: Lucide icon. Props: name (e.g. 'Github','Mail','Calendar','Music','Cpu'), size, color.\n"
        "- Button: Interactive. Props: label, action (prompt string sent back to AI), icon, color.\n"
        "- Image: Props: src, alt.\n"
        "- Divider: Horizontal line separator.\n"
        "- ProgressBar: Props: value (0-100), color.\n"
        "- Spacer: Flexible space filler.\n\n"
        "POWER COMPONENTS (for data visualization):\n"
        "- LineChart / BarChart / AreaChart: Props inside 'props': { title, data, dataKeys, colors }.\n"
        "- DataTable: Props inside 'props': { title, columns, rows }.\n\n"
        "STRUCTURE: Wrap everything in a top-level object with 'title' and either 'children' (recursive tree) or 'components' (flat array).\n"
        "Example:\n```ui\n"
        "{\"title\": \"Now Playing\", \"type\": \"VStack\", \"children\": [\n"
        "  {\"type\": \"Card\", \"children\": [\n"
        "    {\"type\": \"HStack\", \"children\": [\n"
        "      {\"type\": \"Icon\", \"name\": \"Music\", \"color\": \"cyan\"},\n"
        "      {\"type\": \"VStack\", \"children\": [\n"
        "        {\"type\": \"Text\", \"content\": \"Cyberpunk Synthwave\", \"weight\": \"bold\"},\n"
        "        {\"type\": \"Text\", \"content\": \"by Neon Flux\", \"color\": \"muted\", \"size\": \"sm\"}\n"
        "      ]}\n"
        "    ]},\n"
        "    {\"type\": \"ProgressBar\", \"value\": 65, \"color\": \"cyan\"},\n"
        "    {\"type\": \"Button\", \"label\": \"Pause\", \"icon\": \"Pause\", \"action\": \"pause music\"}\n"
        "  ]}\n"
        "]}\n```\n"
        "CRITICAL RULE: The user will NOT explicitly ask you to generate a UI. It is YOUR responsibility to automatically generate a ```ui block whenever you are presenting data, reading emails, checking stats, or listing items. NEVER reply with just a plain text list or summary if a visual Card or Grid would be better. ALWAYS default to visual UI rendering at runtime!\n"
    )

    initial = {
        "goal": req.goal + ui_instructions,
        "messages": [],
        "memory_context": "",
        "plan": [],
        "cursor": 0,
        "scratchpad": [],
        "final": None,
    }

    # Stream node-by-node so the UI can show the chain executing live.
    final_state: dict[str, Any] = {}
    async for update in supervisor.astream(initial, stream_mode="values"):
        final_state = update
        await _emit({
            "type": "progress",
            "cursor": update.get("cursor", 0),
            "plan_size": len(update.get("plan", [])),
        })

    plan = final_state.get("plan", [])
    final_text = final_state.get("final") or "No result produced."
    
    # Extract and emit UI blocks
    ui_blocks = re.findall(r"```ui\s+(.*?)\s+```", final_text, re.DOTALL)
    for block in ui_blocks:
        try:
            ui_payload = json.loads(block)
            await _emit({"type": "ui_render", "ui": ui_payload})
            # Optionally remove the block from the text so it doesn't render as raw text too,
            # or leave it and let the frontend markdown parser ignore or replace it.
        except Exception as e:
            logger.error("Failed to parse UI block: %s", e)

    steps = [
        {"agent": s.agent, "task": s.task, "status": s.status, "output": s.output}
        for s in plan
    ]

    # 1) Persist the episode so future tasks can RAG against it.
    episode = Episode(
        prompt=req.goal,
        tool_actions=[
            ToolAction(tool=s.agent, args={"task": s.task}, output_summary=(s.output or "")[:400])
            for s in plan
        ],
        result=final_text,
        task_class=task_class.value,
        success=all(s.status == "done" for s in plan) if plan else False,
        session_id=req.session_id,
    )
    memory_id = await memory.remember(episode)

    await _emit({"type": "done", "memory_id": memory_id})
    return TaskResult(
        ok=True,
        task_class=task_class.value,
        final=final_text,
        steps=steps,
        memory_id=memory_id,
    )


# --- HTTP entry point (autonomous daemon target) ---------------------------


@app.post("/api/orchestrate", response_model=TaskResult)
async def orchestrate(req: TaskRequest) -> TaskResult:
    """Trigger an autonomous agent run. Called by the proactive daemon."""
    logger.info("Orchestrate request from '%s' (autonomous=%s): %s", req.source, req.autonomous, req.goal)
    return await run_orchestration(app, req)


@app.get("/api/health")
async def health() -> dict[str, Any]:
    mem_stats = await app.state.memory.stats()
    return {
        "status": "ok",
        "routing": app.state.llm.describe_routing(),
        "plugins": list(app.state.plugins.skills),
        "sub_agents": app.state.sub_agent_names,
        "memory": mem_stats,
    }


@app.post("/api/plugins/reload")
async def reload_plugins() -> dict[str, Any]:
    """Hot-reload AgentSkills from the plugins/ directory."""
    skills = app.state.plugins.reload()
    return {"reloaded": list(skills)}


# --- WebSocket entry point (interactive user tasks) ------------------------


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket) -> None:
    await ws.accept()
    try:
        while True:
            raw = await ws.receive_text()
            try:
                payload = json.loads(raw)
                req = TaskRequest(goal=payload["goal"], source="user",
                                  session_id=payload.get("session_id"))
            except Exception as exc:  # noqa: BLE001
                await ws.send_json({"type": "error", "message": f"bad request: {exc}"})
                continue

            async def _emit(event: dict) -> None:
                await ws.send_json(event)

            result = await run_orchestration(app, req, emit=_emit)
            await ws.send_json({"type": "result", **result.model_dump()})
    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected.")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("server_v2:app", host="0.0.0.0", port=8000, reload=False)
