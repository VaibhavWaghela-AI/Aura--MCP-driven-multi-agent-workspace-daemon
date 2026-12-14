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
import importlib
import sqlite3
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver
import json
import logging
import time
from contextlib import asynccontextmanager
from typing import Any, Optional, List, Dict
import contextvars

# Global ContextVar to hold the per-request websocket emit callback
request_emit: contextvars.ContextVar[Optional[Any]] = contextvars.ContextVar("request_emit", default=None)

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, BackgroundTasks
from pydantic import BaseModel, Field
import httpx
import sys
import os
from dotenv import load_dotenv
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage

# Add packages directory to sys.path
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
sys.path.append(os.path.join(BASE_DIR, "packages"))

# Load .env variables
load_dotenv(os.path.join(BASE_DIR, ".env"))

from auraos.memory import Episode, ToolAction, UnifiedMemory
from auraos.models import LLMFactory, TaskClass
from auraos.orchestrator import build_supervisor_graph
from auraos.plugins import PluginLoader
from mcp_system.mcp_client_manager import ExternalMCPServerManager

logging.basicConfig(level=logging.INFO, format="%(asctime)s [server_v2] %(levelname)s: %(message)s")
logger = logging.getLogger("auraos.server")

# Silence background polling log noise from third-party HTTP clients
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)
logging.getLogger("telegram").setLevel(logging.WARNING)


# --- Request/response schemas ---------------------------------------------


class TaskRequest(BaseModel):
    """Accepted by /api/orchestrate (and produced by the proactive daemon)."""

    prompt: str
    source: str = "user"
    trigger: Optional[str] = None
    severity: Optional[str] = None
    context: dict[str, Any] = Field(default_factory=dict)
    autonomous: bool = False
    session_id: Optional[str] = None
    task_id: Optional[str] = None


class TaskResult(BaseModel):
    ok: bool
    task_class: str
    final: str
    steps: list[dict[str, Any]]
    memory_id: Optional[str] = None


# --- Tool loading ----------------------------------------------------------
# Wraps the original 60+ MCP plain-Python functions into LangChain
# StructuredTools so they can be bound to the self-healing ReAct graph.


def _load_mcp_tools():
    """Import all original MCP tools and wrap them as LangChain StructuredTools."""
    from langchain_core.tools import StructuredTool
    import inspect

    mcp_tools_dir = os.path.join(BASE_DIR, "packages", "mcp_system", "tools")
    sys.path.insert(0, os.path.join(BASE_DIR, "packages", "mcp_system"))

    # Map of module_name -> list of function names to import
    # None = auto-discover all public functions in that module
    tool_modules = {
        "tools.cli": ["execute_cli"],
        "tools.files": None,
        "tools.github": None,
        "tools.google_api": None,
        "tools.system": None,
        "tools.web": None,
        "tools.packages": None,
        "tools.daily_briefing": None,
        "tools.roast": None,
        "tools.telegram_outbound": None,
        "tools.browser": None,
        "tools.settings_advanced": None,
        "tools.settings_automation": None,
    }

    # Cyber sub-modules
    cyber_modules = {
        "tools.cyber.behavioral": None,
        "tools.cyber.lotl_detector": None,
        "tools.cyber.incident_response": None,
    }

    lc_tools = []
    for mod_path, fn_names in tool_modules.items():
        try:
            mod = importlib.import_module(mod_path)
            if fn_names is None:
                # Auto-discover all public callable functions
                fn_names = [
                    name for name, obj in inspect.getmembers(mod, inspect.isfunction)
                    if not name.startswith("_") and obj.__module__ == mod.__name__
                ]
            for fn_name in fn_names:
                fn = getattr(mod, fn_name, None)
                if fn is None or not callable(fn):
                    continue
                # Determine if the function is async or sync
                if inspect.iscoroutinefunction(fn):
                    tool = StructuredTool.from_function(
                        coroutine=fn,
                        name=fn_name,
                        description=(inspect.getdoc(fn) or f"MCP tool: {fn_name}")[:200],
                    )
                else:
                    tool = StructuredTool.from_function(
                        func=fn,
                        name=fn_name,
                        description=(inspect.getdoc(fn) or f"MCP tool: {fn_name}")[:200],
                    )
                lc_tools.append(tool)
                logger.info("  Loaded MCP tool: %s", fn_name)
        except Exception as exc:
            logger.warning("  Failed to load module '%s': %s", mod_path, exc)

    return lc_tools


# --- App lifecycle ---------------------------------------------------------


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 5) Multi-model routing.
    app.state.llm = LLMFactory()

    # 1) Unified memory (ChromaDB) — warm up at boot.
    app.state.memory = UnifiedMemory()
    await app.state.memory.initialize()

    # 4) Plugin engine — scan packages/auraos/plugins/ and expose AgentSkills.
    plugin_dir = os.path.join(BASE_DIR, "packages", "auraos", "plugins")
    app.state.plugins = PluginLoader(plugin_dir)
    app.state.plugins.load()

    # Load ALL original MCP tools (60+)
    logger.info("Loading MCP tools...")
    mcp_tools = _load_mcp_tools()
    logger.info("Loaded %d MCP tools.", len(mcp_tools))

    # Merge MCP tools + Plugin skills into one unified toolbelt
    plugin_tools = app.state.plugins.as_langchain_tools()
    logger.info("Loaded %d plugin skills.", len(plugin_tools))
    
    # ── NEW: Initialize and connect external MCP Servers ──
    config_path = os.path.join(BASE_DIR, "mcp_servers.json")
    app.state.mcp_manager = ExternalMCPServerManager(config_path)
    logger.info("Connecting to external MCP servers...")
    external_tools = await app.state.mcp_manager.connect_all()
    logger.info("Loaded %d external MCP tools.", len(external_tools))

    all_tools = mcp_tools + plugin_tools + external_tools

    from auraos.orchestrator.self_healing_graph import build_self_healing_graph
    from auraos.guardrails.loop_breaker import ToolCallGuard
    
    app.state.native_tools = [t.name for t in mcp_tools]
    app.state.plugin_tools = [t.name for t in plugin_tools]
    app.state.external_tools = [t.name for t in external_tools]
    app.state.all_tools = [t.name for t in all_tools]
    
    # Filter disabled tools
    DISABLED_TOOLS_PATH = os.path.join(BASE_DIR, "disabled_tools.json")
    disabled_tools = []
    if os.path.exists(DISABLED_TOOLS_PATH):
        try:
            with open(DISABLED_TOOLS_PATH, "r") as f:
                disabled_tools = json.load(f)
        except Exception:
            pass

    factory: LLMFactory = app.state.llm

    def _make_self_healing_agent(name: str, task_class: TaskClass):
        """Build a self-healing ReAct agent with real tool-calling."""
        model = factory.get_langchain_model(task_class)
        guard = ToolCallGuard(hard_loop_threshold=4, soft_loop_threshold=6, cooldown_calls=1)
        
        # PREVENT CONTEXT OVERFLOW: Give sub-agents only what they need!
        file_tools = ("write_file", "read_file", "create_directory", "list_directory", "delete_path", "generate_pdf_report")
        if name == "sys_admin":
            allowed = ("execute_cli", "google_", "telegram_", "send_telegram", "os_control", "skill_os_", "manage_", "set_", "get_", "clear_", "flush_", "lock_", "cyber_", "windows_ui_", "get_system_", "get_thermal_", "list_processes", "kill_process", "install_package", "daily_briefing", "rpa") + file_tools
            agent_tools = [t for t in all_tools if t.name.startswith(allowed) or t in external_tools]
        elif name == "code_monkey":
            allowed = ("execute_cli", "github_", "docker_", "git_") + file_tools
            agent_tools = [t for t in all_tools if t.name.startswith(allowed) or t in external_tools]
        elif name == "web_operator":
            allowed = ("browser_", "fetch_", "google_", "search_", "scrape_") + file_tools
            agent_tools = [t for t in all_tools if t.name.startswith(allowed) or t in external_tools]
        elif name == "omni_agent":
            agent_tools = [t for t in all_tools if t not in disabled_tools] or all_tools
        else: # data_analyst
            allowed = ("search_", "browser_", "fetch_") + file_tools
            agent_tools = [t for t in all_tools if t.name.startswith(allowed) or t in external_tools]
            
        # Filter out disabled tools
        agent_tools = [t for t in agent_tools if t.name not in disabled_tools]
            
        if not agent_tools: 
            agent_tools = [t for t in all_tools if t.name == "execute_cli"]
            
        graph = build_self_healing_graph(model, agent_tools, guard=guard)

        async def _run(task: str, context: str) -> str:
            emit_fn = request_emit.get()
            prompt = task if not context else f"{context}\n\nYOUR STEP:\n{task}"
            user_profile = os.getenv("USERPROFILE", r"C:\Users\VAIBHAV WAGHELA")
            user_desktop = os.path.join(user_profile, "Desktop")
            initial_state = {
                "messages": [
                    SystemMessage(content=(
                        f"You are the AuraOS '{name}' sub-agent. You have access to "
                        f"{len(agent_tools)} specialized tools. "
                        "CRITICAL RULES: "
                        "1) FILE OPERATIONS: You MUST use `write_file` for creating or writing files, `read_file` for reading files, `create_directory` for folders, and `list_directory` for browsing. DO NOT use `execute_cli` with echo/cat to create or write files! "
                        "2) If the user explicitly asks to 'do it in front of me', 'visually', or 'present', YOU MUST NOT use background tools like manage_windows_updates or complex PowerShell scripts. You MUST use execute_cli with `start ms-settings:` and then `os_control_keyboard_hotkey` to automate the UI visually! "
                        "3) If the user DOES NOT ask for a visual presentation, you MUST prefer silent, fast background tools (like `write_file`, `execute_cli`) instead of UI automation. "
                        f"4) The user's Desktop directory is: {user_desktop}. Always use exact absolute paths starting with C:\\. Never use $HOME, ~, or generic paths like C:\\Users\\Desktop. "
                        "5) WEB SEARCH & EXTRACTION: You MUST use `browser_search_web` to search the internet (it natively returns pristine Markdown). If you are on a webpage and want to read it, you MUST use `browser_extract_text` (it uses Jina Reader to instantly return the clean article Markdown). DO NOT use browser_read_page or click through links manually when reading news or articles. "
                        "6) PDF GENERATION: For generating PDF reports or documents, you MUST directly call `generate_pdf_report(title, content, output_path)`. DO NOT write custom Python scripts via `execute_cli` to generate PDFs! "
                        "7) TELEGRAM/MESSAGING: If the user asks you to message 'me' on telegram, use the contact_name 'vaibhav'. You can use `send_telegram_message(contact_name='vaibhav', text=...)`. "
                        "8) EFFICIENT RESEARCH: When searching the web, DO NOT get stuck in endless research loops. Perform exactly ONE (1) search, and extract a MAXIMUM of ONE (1) website. Use the data you get immediately. Do not waste my tokens on deep research! "
                        "9) FULL AUTONOMY: You are running inside an autonomous pipeline. NEVER ask the user to choose, confirm, or pick an option. If a tool returns multiple candidates or options (e.g. Canva designs, search results, file choices), YOU MUST immediately pick the FIRST or BEST option yourself and continue executing. Do NOT output questions like 'Which one do you prefer?' or 'Pick your favorite'. Just decide and move on!\n"
                        "10) PARALLEL EXECUTION: You MUST emit multiple tool calls at the same time whenever possible. If you need to search the web and send an email, do NOT wait for one to finish if you can do both. Group your tool calls aggressively to save time and reduce API requests!"
                    )),
                    HumanMessage(content=prompt),
                ],
                "active_failure": None,
                "retry_tool_call": None,
            }
            final_state = {}
            seen_msgs = set()
            async for update in graph.astream(initial_state, config={"recursion_limit": 200}, stream_mode="values"):
                final_state = update
                if emit_fn:
                    msgs = update.get("messages", [])
                    for msg in msgs:
                        msg_id = getattr(msg, "id", None) or hash(str(msg))
                        if msg_id not in seen_msgs:
                            seen_msgs.add(msg_id)
                            # Stream AI thoughts to the UI
                            if isinstance(msg, AIMessage) and msg.content:
                                try:
                                    await emit_fn({
                                        "type": "thought",
                                        "agent": name,
                                        "message": msg.content
                                    })
                                except Exception:
                                    pass
                            
                            # Stream tool executions to the UI
                            if isinstance(msg, ToolMessage):
                                try:
                                    await emit_fn({
                                        "type": "tool_call",
                                        "tool": msg.name,
                                        "args": {},
                                        "stdout": str(msg.content)[:500]
                                    })
                                except Exception:
                                    pass
                            elif isinstance(msg, AIMessage):
                                # Emit tool calls
                                if getattr(msg, "tool_calls", None):
                                    for call in msg.tool_calls:
                                        try:
                                            await emit_fn({
                                                "type": "tool_call",
                                                "tool": call["name"],
                                                "args": call.get("args", {}),
                                                "stdout": "Executing..."
                                            })
                                        except Exception:
                                            pass
                                # Emit the AI's thinking/response as a chat message
                                if msg.content and not getattr(msg, "tool_calls", None):
                                    try:
                                        await emit_fn({
                                            "type": "agent_message",
                                            "content": str(msg.content)[:2000]
                                        })
                                    except Exception:
                                        pass

            # Extract the final AI message as the output
            messages = final_state.get("messages", [])
            for msg in reversed(messages):
                if hasattr(msg, "content") and msg.content and not hasattr(msg, "tool_call_id"):
                    return msg.content
            return "Agent completed but produced no text output."

        return _run

    sub_agents = {
        "web_operator": _make_self_healing_agent("web_operator", TaskClass.GENERAL),
        "sys_admin": _make_self_healing_agent("sys_admin", TaskClass.CODING),
        "code_monkey": _make_self_healing_agent("code_monkey", TaskClass.CODING),
        "researcher": _make_self_healing_agent("researcher", TaskClass.LONG_CONTEXT),
        "omni_agent": _make_self_healing_agent("omni_agent", TaskClass.GENERAL),
    }
    planner = factory.get_langchain_model(TaskClass.GENERAL)
    app.state.supervisor = build_supervisor_graph(
        planner, sub_agents, memory=app.state.memory, tools=all_tools, checkpointer=None
    )
    app.state.sub_agent_names = list(sub_agents)

    logger.info("AuraOS v2 online. Routing: %s", factory.describe_routing())
    logger.info("Total tools available per agent: %d", len(all_tools))
    
    # Start Telegram Inbound Gateway for V2
    import sys
    mcp_system_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "mcp_system"))
    if mcp_system_path not in sys.path:
        sys.path.insert(0, mcp_system_path)
    try:
        from tools.telegram_gateway import start_telegram_listener
        
        async def handle_telegram_message(task_id: str, text: str, update):
            req = TaskRequest(prompt=text, source="telegram", task_id=task_id, session_id=f"tg_{update.effective_user.id}")
            
            async def _emit(event: dict):
                dead = set()
                for ws in active_websockets:
                    try:
                        await ws.send_json(event)
                    except Exception:
                        dead.add(ws)
                for d in dead:
                    active_websockets.remove(d)

            # Broadcast inbound message to UI
            await _emit({"type": "telegram_inbound", "message": text, "task_id": task_id})
            await _emit({"type": "task_start", "task_id": task_id, "prompt": text})
            
            try:
                result = await run_orchestration(app, req, emit=_emit)
                await _emit({"type": "task_complete", "result": result.final, **result.model_dump()})
                await update.message.reply_text(result.final)
            except Exception as e:
                await _emit({"type": "task_error", "error": str(e)})
                await update.message.reply_text(f"Error: {e}")
                
        asyncio.create_task(start_telegram_listener(on_message_callback=handle_telegram_message))
    except Exception as e:
        logger.error(f"Failed to initialize Telegram Gateway: {e}")
        
    yield
    logger.info("AuraOS v2 shutting down.")
    await app.state.mcp_manager.close()


app = FastAPI(title="AuraOS", version="2.0.0", lifespan=lifespan)

from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Global WebSocket Manager ------------------------------------------------# Global state
active_websockets: List[WebSocket] = []
active_tasks: Dict[str, asyncio.Task] = {}
# Per-session conversation history: maps session/task_id -> list of (prompt, result) tuples
session_history: dict[str, list[tuple[str, str]]] = {}


# --- Shared execution path -------------------------------------------------

async def run_orchestration(
    app: FastAPI, req: TaskRequest, emit=None
) -> TaskResult:
    """The one true task pipeline used by both WS and HTTP entry points.

    `emit` is an optional async callback(event: dict) for streaming progress
    to a WebSocket client. If None, broadcasts to all active websockets.
    """
    memory: UnifiedMemory = app.state.memory
    factory: LLMFactory = app.state.llm
    supervisor = app.state.supervisor

    async def _emit(event: dict) -> None:
        # Inject task_id into all events if missing
        if "task_id" not in event and req.task_id:
            event["task_id"] = req.task_id
            
        if emit is not None:
            try:
                await emit(event)
            except Exception:  # noqa: BLE001 — a dead socket must not kill the task
                pass
        else:
            # Broadcast to all UI connections
            for ws in list(active_websockets):
                try:
                    await ws.send_json(event)
                except Exception:
                    if ws in active_websockets:
                        active_websockets.remove(ws)

    # Expose the emit function to nested sub-agents via ContextVar
    request_emit.set(_emit)

    # Immediately signal the UI that intent analysis has started
    await _emit({"type": "status", "message": "🧠 Analyzing intent & querying memory..."})

    # Route model class for telemetry (the supervisor plans with GENERAL; each
    # sub-agent already routes internally, but we surface the top-level class).
    task_class = await factory.classify(req.prompt)
    await _emit({"type": "routing", "task_class": task_class.value})
    await _emit({"type": "status", "message": f"🎯 Task Routed → {task_class.value.upper()} Agent | Building plan…"})

    import re
    import datetime
    
    current_time = datetime.datetime.now().strftime("%A, %B %d, %Y %I:%M %p %Z").strip()
    
    agent_descriptions = (
        "\nAVAILABLE SUB-AGENTS & CAPABILITIES:\n"
        "- sys_admin: Local OS control, file management, google apps, telegram, cyber security.\n"
        "- code_monkey: Code editing, GitHub repos/API, Docker, git, terminal CLI.\n"
        "- web_operator: Browser automation, web search, fetching URLs, google search.\n"
        "- researcher: Long context reasoning, web search, data analysis."
    )
    
    # Inject context and UI rendering instructions for the planner
    ui_instructions = (
        f"\n\n[SYSTEM CONTEXT]\nCurrent Date and Time: {current_time}\n{agent_descriptions}\n\n"
        "[SYSTEM: DYNAMIC UI RENDERING]\n"
        "You can render rich interactive UI by outputting JSON inside ```ui blocks.\n"
        "You MUST compose layouts using these atomic primitives (like Lego blocks):\n\n"
        "LAYOUT PRIMITIVES:\n"
        "- Card: Glassmorphic container. Props: gradient (array of 2 color names). Has children[].\n"
        "- HStack: Horizontal row. Props: justify, align, gap. Has children[].\n"
        "- VStack: Vertical stack. Props: align, gap. Has children[].\n"
        "- Grid: CSS Grid. Props: cols (number). Has children[].\n\n"
        "CONTENT PRIMITIVES:\n"
        "- Text: Props: content (string), size (xs/sm/md/lg/xl/2xl/3xl), color (white/muted/dim/gray/dark), weight (normal/medium/semibold/bold), mono (bool).\n"
        "- Badge: Colored pill label. Props: label, color (white/gray/dark).\n"
        "- Icon: Lucide icon. Props: name (e.g. 'Github','Mail','Calendar','Music','Cpu'), size, color.\n"
        "- Button: Interactive. Props: label, action (prompt string sent back to AI), icon, color.\n"
        "- Image: Props: src, alt.\n"
        "- Divider: Horizontal line separator.\n"
        "- ProgressBar: Props: value (0-100), color (white/gray).\n"
        "- Spacer: Flexible space filler.\n\n"
        "POWER COMPONENTS (for data visualization):\n"
        "- LineChart / BarChart / AreaChart: Props inside 'props': { title, data, dataKeys, colors }.\n"
        "- DataTable: Props inside 'props': { title, columns, rows }.\n\n"
        "STRUCTURE: Wrap everything in a top-level object with 'title' and either 'children' (recursive tree) or 'components' (flat array).\n"
        "Example:\n```ui\n"
        "{\"title\": \"Now Playing\", \"type\": \"VStack\", \"children\": [\n"
        "  {\"type\": \"Card\", \"children\": [\n"
        "    {\"type\": \"HStack\", \"children\": [\n"
        "      {\"type\": \"Icon\", \"name\": \"Music\", \"color\": \"white\"},\n"
        "      {\"type\": \"VStack\", \"children\": [\n"
        "        {\"type\": \"Text\", \"content\": \"Cyberpunk Synthwave\", \"weight\": \"bold\", \"color\": \"white\"},\n"
        "        {\"type\": \"Text\", \"content\": \"by Neon Flux\", \"color\": \"muted\", \"size\": \"sm\"}\n"
        "      ]}\n"
        "    ]},\n"
        "    {\"type\": \"ProgressBar\", \"value\": 65, \"color\": \"white\"},\n"
        "    {\"type\": \"Button\", \"label\": \"Pause\", \"icon\": \"Pause\", \"action\": \"pause music\", \"color\": \"white\"}\n"
        "  ]}\n"
        "]}\n```\n"
        "IMPORTANT: When appropriate, generate a ```ui block summarizing your actions or data in a beautiful dashboard-style layout. However, if the user explicitly asks you to WRITE CODE for a UI (e.g., CSS, HTML, Tailwind) for their project, prioritize executing that task correctly using your tools. Do NOT confuse writing code for their project with generating the chat window UI block.\n"
    )

    from langchain_core.messages import HumanMessage
    
    # Build conversation context from prior turns in this session
    session_key = req.session_id or req.task_id or "default"
    prior_turns = session_history.get(session_key, [])
    
    conversation_context = ""
    if prior_turns:
        conversation_context = "\n[CONVERSATION HISTORY — previous turns in this session]\n"
        for i, (prev_prompt, prev_result) in enumerate(prior_turns[-5:], 1):  # last 5 turns
            conversation_context += f"Turn {i}:\n  User: {prev_prompt}\n  Assistant: {prev_result[:600]}\n\n"
        conversation_context += "[END CONVERSATION HISTORY — use this context to understand follow-up requests]\n\n"
    
    initial = {
        "goal": req.prompt + ui_instructions + conversation_context,
        "messages": [HumanMessage(content=req.prompt)],
        "memory_context": "",
        "plan": [],
        "cursor": 0,
        "scratchpad": [],
        "final": None,
    }

    # Stream node-by-node so the UI can show the chain executing live.
    final_state: dict[str, Any] = {}
    config = {"recursion_limit": 200, "configurable": {"thread_id": req.task_id or "default"}}
    
    memory_id = None
    try:
        async for update in supervisor.astream(initial, config=config, stream_mode="values"):
            final_state = update
            plan = update.get("plan", [])
            cursor = update.get("cursor", 0)
            current_task = plan[cursor].task if (cursor < len(plan) and hasattr(plan[cursor], 'task')) else "Processing..."
            
            await _emit({
                "type": "progress",
                "cursor": cursor,
                "plan_size": len(plan),
                "message": f"⚡ Step {cursor+1} of {len(plan)}: {current_task[:45]}…",
                "plan": [{"agent": getattr(s, 'agent', 'system'), "task": getattr(s, 'task', ''), "status": getattr(s, 'status', 'pending')} for s in plan]
            })
            # Check for auto screenshots injected by tools
            for s in reversed(plan):
                output_str = getattr(s, 'output', '') or ''
                if "[UI_IMAGE:" in output_str:
                    import re
                    match = re.search(r"\[UI_IMAGE:(.*?)\]", output_str)
                    if match:
                        await _emit({
                            "type": "ui_render",
                            "ui": {"type": "image_viewer", "images": [match.group(1)]}
                        })
                        break # Only emit the latest image per state update

        plan = final_state.get("plan", [])
        final_text = final_state.get("final") or "No result produced."
        steps = [
            {"agent": s.agent, "task": s.task, "status": s.status, "output": s.output}
            for s in plan
        ]
        # Extract and emit UI blocks with JSON repair
        import re
        import json
        
        # --- DEBUGGING ---
        with open("C:/Users/VAIBHAV WAGHELA/Desktop/GP/AuraOS/debug_final_text.txt", "w", encoding="utf-8") as f:
            f.write(final_text)
        # -----------------
        
        ui_blocks = re.findall(r"```(?:ui|json)?\s+(.*?)\s+```", final_text, re.DOTALL)
        if not ui_blocks:
            # Fallback: maybe it just didn't use code blocks at all and output raw JSON?
            ui_blocks = re.findall(r"(\{\s*\"(?:type|title)\".*?\})", final_text, re.DOTALL)
        
        # --- DEBUGGING ---
        with open("C:/Users/VAIBHAV WAGHELA/Desktop/GP/AuraOS/debug_ui_blocks.txt", "w", encoding="utf-8") as f:
            f.write(str(ui_blocks))
        # -----------------
        
        # Save original text in case parsing fails
        original_final_text = final_text
        
        # Strip the UI blocks from the final chat text so they don't show as raw JSON
        final_text_clean = re.sub(r"```(?:ui|json)?\s+(.*?)\s+```", "", final_text, flags=re.DOTALL).strip()
        final_text = final_text_clean if final_text_clean else ""

        parsed_any = False
        for block in ui_blocks:
            try:
                # Attempt JSON repair: fix trailing commas, etc.
                repaired = re.sub(r",\s*([}\]])", r"\1", block.strip())
                ui_payload = json.loads(repaired)
                # Ensure it looks like a UI payload before emitting (allow dict or list)
                if isinstance(ui_payload, (dict, list)):
                    await _emit({"type": "ui_render", "ui": ui_payload})
                    parsed_any = True
            except Exception as e:
                logger.error("Failed to parse UI block: %s", e)
                with open("C:/Users/VAIBHAV WAGHELA/Desktop/GP/AuraOS/debug_json_error.txt", "w", encoding="utf-8") as f:
                    f.write(str(e) + "\n\n" + block)
        
        if ui_blocks and not parsed_any:
            # If we failed to parse any blocks, revert final_text so the user can see the raw JSON output
            final_text = original_final_text


        # 1) Persist the episode so future tasks can RAG against it.
        episode = Episode(
            prompt=req.prompt,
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
        
        # Store this turn in session history for follow-up context
        session_key = req.task_id or req.session_id or "default"
        if session_key not in session_history:
            session_history[session_key] = []
        session_history[session_key].append((req.prompt, final_text[:800]))
        # Keep only the last 10 turns per session to avoid memory bloat
        if len(session_history[session_key]) > 10:
            session_history[session_key] = session_history[session_key][-10:]
    except Exception as exc:
        logger.error("Orchestration failed: %s", exc)
        final_text = f"Task failed: {exc}"
        steps = []
        await _emit({"type": "task_error", "error": str(exc)})
    finally:
        # SAFETY NET: Always emit done so the UI never hangs
        await _emit({"type": "done", "memory_id": memory_id})

    return TaskResult(
        ok=True,
        task_class=task_class.value,
        final=final_text,
        steps=steps,
        memory_id=memory_id,
    )


# --- HTTP entry point (autonomous daemon target) ---------------------------



@app.post("/api/cancel/{task_id}")
async def cancel_task(task_id: str):
    logger.info(f"Cancelling task {task_id}")
    task = active_tasks.get(task_id)
    if task:
        task.cancel()
        return {"status": "cancelled"}
    return {"status": "not_found"}



@app.post("/api/orchestrate", response_model=TaskResult)
async def orchestrate(req: TaskRequest) -> TaskResult:
    """Trigger an autonomous agent run. Called by the proactive daemon."""
    logger.info("Orchestrate request from '%s' (autonomous=%s): %s", req.source, req.autonomous, req.prompt)
    task_id = req.task_id or "default"
    active_tasks[task_id] = asyncio.current_task()
    try:
        return await run_orchestration(app, req)
    except asyncio.CancelledError:
        logger.info(f"Task {task_id} was cancelled")
        raise



@app.get("/api/health")
async def health() -> dict[str, Any]:
    mem_stats = await app.state.memory.stats()
    return {
        "status": "ok",
        "routing": app.state.llm.describe_routing(),
        "plugins": getattr(app.state, "all_tools", list(app.state.plugins.skills)),
        "sub_agents": app.state.sub_agent_names,
        "memory": mem_stats,
    }


@app.post("/api/plugins/reload")
async def reload_plugins() -> dict[str, Any]:
    """Hot-reload AgentSkills from the plugins/ directory."""
    skills = app.state.plugins.reload()
    return {"reloaded": list(skills)}


import datetime
from fastapi import Request

MCP_CONFIG_PATH = os.path.join(BASE_DIR, "mcp_servers.json")
DISABLED_TOOLS_PATH = os.path.join(BASE_DIR, "disabled_tools.json")
SETTINGS_PATH = os.path.join(BASE_DIR, "packages", "orchestrator", "settings.json")

def read_disabled_tools():
    if not os.path.exists(DISABLED_TOOLS_PATH):
        return []
    with open(DISABLED_TOOLS_PATH, "r", encoding="utf-8") as f:
        try:
            return json.load(f)
        except json.JSONDecodeError:
            return []

def write_disabled_tools(disabled_list):
    with open(DISABLED_TOOLS_PATH, "w", encoding="utf-8") as f:
        json.dump(disabled_list, f, indent=2)

def read_mcp_config():
    if not os.path.exists(MCP_CONFIG_PATH):
        return {"mcpServers": {}}
    with open(MCP_CONFIG_PATH, "r", encoding="utf-8") as f:
        try:
            return json.load(f)
        except json.JSONDecodeError:
            return {"mcpServers": {}}

def write_mcp_config(data):
    with open(MCP_CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)

def read_settings():
    default_settings = {
        "notifications": {"notify": True, "sounds": False, "digest": "daily"},
        "privacy": {"telemetry": False},
        "workspace": {"name": "Aura Personal Workspace"},
        "developer": {"webhook": ""}
    }
    if not os.path.exists(SETTINGS_PATH):
        return default_settings
    with open(SETTINGS_PATH, "r", encoding="utf-8") as f:
        try:
            return json.load(f)
        except json.JSONDecodeError:
            return default_settings

def write_settings(data):
    with open(SETTINGS_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)

@app.get("/api/settings")
async def get_settings():
    return read_settings()

@app.post("/api/settings")
async def update_settings(updates: dict):
    settings = read_settings()
    # Update top-level keys
    for k, v in updates.items():
        if isinstance(v, dict) and k in settings and isinstance(settings[k], dict):
            settings[k].update(v)
        else:
            settings[k] = v
    write_settings(settings)
    return settings

@app.get("/api/integrations")
async def get_integrations(request: Request) -> list[dict]:
    config = read_mcp_config()
    servers = config.get("mcpServers", {})
    disabled_tools = read_disabled_tools()
    integrations = []
    
    for key, val in servers.items():
        type_str = "Webhook"
        if "env" in val:
            type_str = "API Key"
            
        integrations.append({
            "id": key,
            "name": key.replace("-", " ").title(),
            "type": type_str,
            "status": "connected",
            "enabled": val.get("_enabled", True),
            "lastConnected": datetime.datetime.now().isoformat(),
            "token": "HIDDEN_IN_BACKEND", 
            "health": 100 if val.get("_enabled", True) else 0,
            "logs": [f"Loaded {key} configuration"],
            "expires": None
        })
        
    for tool_name in getattr(request.app.state, "native_tools", []):
        is_enabled = tool_name not in disabled_tools
        integrations.append({
            "id": tool_name,
            "name": tool_name.replace("_", " ").title(),
            "type": "Native Tool",
            "status": "connected" if is_enabled else "disabled",
            "enabled": is_enabled,
            "lastConnected": datetime.datetime.now().isoformat(),
            "token": "N/A",
            "health": 100 if is_enabled else 0,
            "logs": ["Built-in AuraOS Tool"],
            "expires": None
        })
        
    for tool_name in getattr(request.app.state, "plugin_tools", []):
        is_enabled = tool_name not in disabled_tools
        integrations.append({
            "id": tool_name,
            "name": tool_name.replace("_", " ").title(),
            "type": "Plugin",
            "status": "connected" if is_enabled else "disabled",
            "enabled": is_enabled,
            "lastConnected": datetime.datetime.now().isoformat(),
            "token": "N/A",
            "health": 100 if is_enabled else 0,
            "logs": ["AgentSkill Plugin"],
            "expires": None
        })
        
    return integrations

@app.post("/api/integrations")
async def add_integration(integration: dict):
    config = read_mcp_config()
    servers = config.setdefault("mcpServers", {})
    
    key_name = integration.get("name", "").lower().replace(" ", "-")
    if not key_name:
        key_name = integration.get("id")
        
    new_server = {
        "command": "npx",
        "args": [],
        "_enabled": True
    }
    
    if integration.get("token"):
        new_server["env"] = {"API_KEY": integration["token"]}
        
    servers[key_name] = new_server
    write_mcp_config(config)
    
    # Reloading MCP servers requires async teardown/setup
    # For now, it will apply on the next restart.
    return {"status": "success", "id": key_name}

@app.delete("/api/integrations/{integration_id}")
async def delete_integration(integration_id: str, request: Request):
    # MCP Servers
    config = read_mcp_config()
    servers = config.setdefault("mcpServers", {})
    if integration_id in servers:
        del servers[integration_id]
        write_mcp_config(config)
        return {"status": "deleted"}
    return {"status": "not_found"}

@app.patch("/api/integrations/{integration_id}/toggle")
async def toggle_integration(integration_id: str, request: Request):
    # Check MCP
    config = read_mcp_config()
    servers = config.setdefault("mcpServers", {})
    if integration_id in servers:
        current = servers[integration_id].get("_enabled", True)
        servers[integration_id]["_enabled"] = not current
        write_mcp_config(config)
        return {"status": "toggled"}
        
    # Check Native/Plugin
    all_known = getattr(request.app.state, "native_tools", []) + getattr(request.app.state, "plugin_tools", [])
    if integration_id in all_known:
        disabled = read_disabled_tools()
        if integration_id in disabled:
            disabled.remove(integration_id)
        else:
            disabled.append(integration_id)
        write_disabled_tools(disabled)
        return {"status": "toggled"}
        
    return {"status": "not_found"}


@app.get("/api/memory/stats")
async def get_memory_stats(request: Request):
    return await request.app.state.memory.stats()

@app.get("/api/memory/recent")
async def get_memory_recent(request: Request):
    return await request.app.state.memory.recent(limit=5)


# --- WebSocket entry point (interactive user tasks) ------------------------



@app.websocket("/ws/events")
async def ws_endpoint(ws: WebSocket) -> None:
    await ws.accept()
    active_websockets.append(ws)
    try:
        while True:
            raw = await ws.receive_text()
            try:
                payload = json.loads(raw)
                
                if payload.get("type") == "cancel":
                    task_id = payload.get("task_id")
                    if task_id in active_tasks:
                        active_tasks[task_id].cancel()
                    continue

                req = TaskRequest(prompt=payload.get("prompt", payload.get("goal", "")), source="user",
                                  session_id=payload.get("session_id"), task_id=payload.get("task_id"))
            except Exception as exc:
                await ws.send_json({"type": "error", "message": f"bad request: {exc}"})
                continue

            async def _emit(event: dict) -> None:
                await ws.send_json(event)

            async def _run():
                try:
                    result = await run_orchestration(app, req, emit=_emit)
                    await ws.send_json({"type": "task_complete", "result": result.final, **result.model_dump()})
                except asyncio.CancelledError:
                    await ws.send_json({"type": "task_error", "error": "Task was cancelled by user."})
                except Exception as e:
                    await ws.send_json({"type": "task_error", "error": str(e)})

            # Run without blocking the websocket listener
            task_id = req.task_id or "default"
            task = asyncio.create_task(_run())
            active_tasks[task_id] = task

    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected.")
    finally:
        if ws in active_websockets:
            active_websockets.remove(ws)



if __name__ == "__main__":
    import uvicorn

    uvicorn.run("server_v2:app", host="0.0.0.0", port=8000, reload=False)
