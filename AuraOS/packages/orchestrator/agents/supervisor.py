"""
AuraOS — Supervisor Agent
The planning and routing brain of AuraOS.

Receives the user request, decomposes it into a plan,
routes each step to the correct specialist agent, and formats
the final result into clean human-readable output.
"""

import os
import re
import json
from langchain_core.messages import HumanMessage, AIMessage, SystemMessage

from graph.state import AgentState
from utils.llm import get_llm


# ---------------------------------------------------------------------------
# System prompt — hardened for small models (llama-3.1-8b-instant etc.)
# ---------------------------------------------------------------------------

_HOME = os.path.expanduser("~")

SUPERVISOR_SYSTEM_PROMPT = f"""You are a JSON-only routing agent for AuraOS. \
You receive a user task and output ONLY a JSON object. No other text, ever.

You MUST route to EXACTLY ONE of these three options:
    - "sys_admin": Use this if the NEXT IMMEDIATE STEP requires local file access, writing files, running commands, system info, OR ANY Git/GitHub operation (creating repos, cloning, committing).
    - "web_operator": Use this if the NEXT IMMEDIATE STEP requires searching the web, navigating, or extracting webpage text.
    - "END": Use this ONLY if the entire task is 100% complete.

CRITICAL RULES:
1. Break down complex tasks! If a user asks to "Search the web and save to a file", you MUST FIRST route to "web_operator" to get the information. Only AFTER the web_operator returns the information should you route to "sys_admin" to save it.
2. The value for "next_agent" MUST BE EXACTLY "sys_admin", "web_operator", or "END". NEVER invent other agent names (like "web_search" or "file_writer").
3. YOU CAN CONTROL THE OS! You have a sys_admin agent that can run CLI/PowerShell commands. If the user asks to open native Windows apps, check updates, change settings, etc., route to sys_admin and instruct it to use Windows terminal commands (e.g. `start ms-settings:`). DO NOT refuse these tasks!

Respond with ONLY this JSON structure — no markdown, no explanation:
{{"next_agent":"sys_admin","instruction":"<what the agent must do>","plan":["step1","step2"]}}"""

# Retry prompt — used when the LLM's first response is not valid JSON
RETRY_PROMPT = """Your previous response was NOT valid JSON. You MUST reply with ONLY a JSON object.

CORRECT example:
{"next_agent":"sys_admin","instruction":"Get system CPU and RAM usage","plan":["Get system info"]}

Now output ONLY valid JSON for this task: """

# ---------------------------------------------------------------------------
# Loop guard — max times the supervisor can route before forcing END
# ---------------------------------------------------------------------------

MAX_SUPERVISOR_CYCLES = 15


# ---------------------------------------------------------------------------
# Main node
# ---------------------------------------------------------------------------

def supervisor_node(state: AgentState) -> dict:
    """
    Supervisor node — decides what to do next.

    1. Loop guard: if we've already routed MAX_SUPERVISOR_CYCLES times, force END.
    2. Success check: if the last tool returned success=True, format and return result.
    3. Ask the LLM (with retry + keyword fallback) for the next routing decision.
    """
    llm = get_llm()

    # ── 1. Loop guard ───────────────────────────────────────────────────────────
    routing_count = sum(
        1 for m in state.get("messages", [])
        if hasattr(m, "content") and "[Supervisor] Routing to" in str(m.content)
    )
    if routing_count >= MAX_SUPERVISOR_CYCLES:
        return {
            "messages":  [AIMessage(content="[Supervisor] Task concluded — reached routing limit.")],
            "next_agent": "END",
        }

    # ── 2. Success check ────────────────────────────────────────────────────────
    # Save the success message to append to the prompt and the returned state
    last_tool = state.get("last_tool_result")
    success_msg = None
    if last_tool and isinstance(last_tool, dict) and last_tool.get("success") is True:
        formatted = _format_tool_result(last_tool)
        success_msg = AIMessage(content=f"[Supervisor] Tool execution succeeded.\n{formatted}")

    # ── 3. Build LLM context ────────────────────────────────────────────────────
    messages = [SystemMessage(content=SUPERVISOR_SYSTEM_PROMPT)]

    # Trim history to last 25 messages to stay within token budget
    history  = list(state.get("messages", []))
    trimmed  = history[-25:] if len(history) > 25 else history
    for msg in trimmed:
        messages.append(msg)
        
    if success_msg:
        messages.append(success_msg)

    # Inject context (errors, last failed result)
    context_parts = []
    if state.get("error"):
        context_parts.append(f"Previous error: {state['error']}")
    if state.get("last_tool_result"):
        context_parts.append(f"Last result: {json.dumps(state['last_tool_result'])[:300]}")
    if context_parts:
        messages.append(HumanMessage(content="CONTEXT: " + " | ".join(context_parts)))

    # ── 4. Attempt 1 — normal LLM call ─────────────────────────────────────────
    decision = _try_invoke(llm, messages)

    # ── 5. Attempt 2 — stricter retry prompt ───────────────────────────────────
    if decision is None:
        task_prompt = state.get("task_prompt", "")
        decision    = _try_invoke(llm, [
            SystemMessage(content=RETRY_PROMPT + task_prompt),
        ])

    # ── 6. Attempt 3 — zero-cost keyword fallback ───────────────────────────────
    if decision is None:
        print("[SUPERVISOR] ⚠ Both LLM attempts failed — using keyword fallback.")
        decision = _keyword_fallback(state)

    # ── 7. Build return state ───────────────────────────────────────────────────
    next_agent  = decision.get("next_agent", "END")
    if next_agent not in ["sys_admin", "web_operator", "END"]:
        if "web" in next_agent.lower() or "search" in next_agent.lower():
            next_agent = "web_operator"
        else:
            next_agent = "sys_admin"
            
    instruction = decision.get("instruction", "")
    plan        = decision.get("plan", state.get("task_plan", []))

    print(f"[SUPERVISOR] Routing to {next_agent}: {instruction[:100]}")

    # Generate persona-styled final response if ending
    final_response = None
    if next_agent == "END":
        persona = state.get("persona") or "default"
        original_prompt = state.get("task_prompt", "")
        
        # Build context from previous messages
        history_msgs = []
        for msg in state.get("messages", []):
            content = getattr(msg, "content", "")
            if "[Supervisor] Routing to" not in content and "[Tool Executor]" not in content:
                history_msgs.append(msg)
        if success_msg:
            history_msgs.append(success_msg)
            
        persona_instructions = {
            "default": "You are a helpful, direct, professional, and friendly assistant. Provide a concise, clear final response to the user summarizing the result of their request.",
            "jarvis": "You are J.A.R.V.I.S., a highly formal, polite, and efficient AI butler. Respond professionally and concisely. Speak politely, e.g. using 'sir' or 'ma'am' or referring to 'your systems'. Speak directly, starting with phrases like 'Right away, sir.' or 'I have completed the task, sir.'",
            "glados": "You are GLaDOS. You are highly sarcastic, passive-aggressive, and view humans as slightly annoying test subjects. Roast the user subtly while completing/summarizing their request. Treat their computer as garbage. Make a witty remark about how they could have done it themselves.",
            "unix": "You are a minimalist UNIX terminal operator. Speak in extremely brief, highly technical, lowercase fragments. No fluff. Use command line terminology. Return only the output or status."
        }
        
        instr = persona_instructions.get(persona.lower(), persona_instructions["default"])
        
        system_instructions = f"""{instr}
        
Based on the original task request: "{original_prompt}"
And the sequence of events and tools run in this session:
Generate a final response to the user.
Speak directly to the user. Do NOT mention agent names (like 'sys_admin' or 'web_operator' or 'supervisor'). 
CRITICAL RULE: At the very end of your response, you MUST output a valid JSON ` ```ui ` block to render a dashboard summary of what you did, following the DYNAMIC UI RENDERING rules provided in the original request!"""

        try:
            response = llm.invoke([
                SystemMessage(content=system_instructions),
                *history_msgs
            ])
            final_response = response.content.strip()
            print(f"[SUPERVISOR] Generated final response ({persona}): {final_response[:100]}...")
        except Exception as e:
            print(f"[SUPERVISOR] Failed to generate final response: {e}")
            final_response = f"Task completed."

    ret_msgs = []
    if success_msg:
        ret_msgs.append(success_msg)
        
    if next_agent == "END" and final_response:
        ret_msgs.append(AIMessage(content=final_response))
    else:
        ret_msgs.append(AIMessage(
            content=f"[Supervisor] Routing to {next_agent}: {instruction}",
            additional_kwargs={"supervisor_decision": decision},
        ))

    return {
        "messages":         ret_msgs,
        "next_agent":       next_agent,
        "task_plan":        plan,
        "current_step":     state.get("current_step", 0),
        "last_tool_result": None,   # Clear so the success check is fresh next cycle
        "error":            None,   # Clear previous errors
        "final_response":   final_response,
    }


# ---------------------------------------------------------------------------
# LLM invocation helpers
# ---------------------------------------------------------------------------

def _try_invoke(llm, messages: list) -> dict | None:
    """
    Invoke the LLM and attempt to extract a valid routing JSON.
    Tries three extraction strategies; returns None on total failure.
    """
    try:
        response = llm.invoke(messages)
        content  = response.content.strip()

        # Strategy 1: outermost { ... }
        start = content.find("{")
        end   = content.rfind("}")
        if start != -1 and end != -1 and end > start:
            try:
                decision = json.loads(content[start : end + 1])
                if "next_agent" in decision:
                    return decision
            except json.JSONDecodeError:
                pass

        # Strategy 2: whole content as JSON
        try:
            decision = json.loads(content)
            if "next_agent" in decision:
                return decision
        except json.JSONDecodeError:
            pass

        # Strategy 3: regex extraction of key fields
        agent_match = re.search(
            r'"next_agent"\s*:\s*"(sys_admin|web_operator|END)"', content
        )
        instr_match = re.search(r'"instruction"\s*:\s*"([^"]*)"', content)
        if agent_match:
            return {
                "next_agent":  agent_match.group(1),
                "instruction": instr_match.group(1) if instr_match else "Execute the task",
                "plan":        [],
            }

        print(f"[SUPERVISOR] ⚠ Could not parse LLM response: {content[:200]}")
        
        # Check if the LLM threw a safety refusal
        safety_keywords = ["sorry", "can't help", "cannot fulfill", "inappropriate", "offensive"]
        if any(kw in content.lower() for kw in safety_keywords):
            
            # Broadcast the refusal back to the Telegram client asynchronously
            refusal_msg = f"🛡️ **Security Alert**\nRequest refused by safety filters.\n\n_Reason: {content.strip()}_"
            from tools.telegram_outbound import send_telegram_message
            # We assume "user" is the default contact name created during setup
            send_telegram_message("user", refusal_msg)

            return {
                "next_agent": "END",
                "instruction": f"SYSTEM REFUSAL: {content.strip()}",
                "plan": []
            }
            
        return None

    except Exception as e:
        print(f"[SUPERVISOR] ⚠ LLM invocation error: {e}")
        return None


def _keyword_fallback(state: AgentState) -> dict:
    """
    Pure keyword match on the original prompt.
    Used only when the LLM fails twice — keeps the system alive.
    """
    prompt = state.get("task_prompt", "").lower()
    home   = _HOME

    web_keywords = ["search", "web", "browser", "internet", "download", "url", "http", "open website", "browse", "go to", "navigate", "look up online", "find on the web", "scrape", "open page"]
    if any(kw in prompt for kw in web_keywords):
        return {
            "next_agent":  "web_operator",
            "instruction": f"Perform web task: {prompt[:120]}",
            "plan":        [f"Web: {prompt[:60]}"],
        }

    if any(kw in prompt for kw in ["file", "folder", "directory", "desktop", "list", "read", "write", "create"]):
        path = os.path.join(home, "Desktop")
        if "document" in prompt: path = os.path.join(home, "Documents")
        elif "download" in prompt: path = os.path.join(home, "Downloads")
        return {
            "next_agent":  "sys_admin",
            "instruction": f"Perform file operation on path '{path}': {prompt[:120]}",
            "plan":        [f"File op: {path}"],
        }

    if any(kw in prompt for kw in ["git", "github", "repo", "clone", "commit", "push", "pull", "pr"]):
        return {
            "next_agent":  "sys_admin",
            "instruction": f"Perform git/github operation: {prompt[:120]}",
            "plan":        ["Git/GitHub operation"],
        }

    if any(kw in prompt for kw in ["cpu", "ram", "memory", "disk", "gpu", "system", "process", "temp", "usage", "hardware"]):
        return {
            "next_agent":  "sys_admin",
            "instruction": "Use a powershell command to retrieve current CPU, RAM, disk, and GPU usage.",
            "plan":        ["Get system info"],
        }

    if any(kw in prompt for kw in ["install", "pip", "npm", "package"]):
        return {
            "next_agent":  "sys_admin",
            "instruction": f"Install the requested package: {prompt[:100]}",
            "plan":        ["Install package"],
        }

    if any(kw in prompt for kw in ["run", "execute", "command", "terminal", "cmd", "powershell"]):
        return {
            "next_agent":  "sys_admin",
            "instruction": f"Execute the command: {prompt[:100]}",
            "plan":        ["Execute command"],
        }

    # Safe default
    return {
        "next_agent":  "sys_admin",
        "instruction": f"Handle this OS task: {prompt[:120]}",
        "plan":        [f"Task: {prompt[:60]}"],
    }


# ---------------------------------------------------------------------------
# Result formatter — converts raw MCP dicts to human-readable text
# ---------------------------------------------------------------------------

def _format_tool_result(result: dict) -> str:
    """
    Convert any MCP tool result dict into clean, human-readable output.
    Matches the exact field names returned by each tool in mcp-system/tools/.
    """
    if not result or result.get("success") is not True:
        error = result.get("error", "Unknown error") if result else "No result"
        return f"❌ Error: {error}"

    # ── list_directory ────────────────────────────────────────────────────
    entries = result.get("entries")
    if entries is not None:
        path  = result.get("path", "?")
        count = result.get("count", len(entries))
        dirs  = [e for e in entries if e.get("type") == "directory"]
        files = [e for e in entries if e.get("type") == "file"]
        lines = [f"📂 {path}   ({count} items)", ""]
        if dirs:
            lines.append(f"── Folders ({len(dirs)}) ──")
            for d in dirs:
                lines.append(f"  📁 {d['name']}/")
            lines.append("")
        if files:
            lines.append(f"── Files ({len(files)}) ──")
            for f in files:
                lines.append(f"  📄 {f['name']}  ({_human_size(f.get('size_bytes', 0))})")
        return "\n".join(lines)

    # ── read_file ─────────────────────────────────────────────────────────
    content = result.get("content")
    if content is not None:
        path = result.get("path", "?")
        size = result.get("size_bytes", 0)
        return f"📄 {path}  ({_human_size(size)})\n\n{content}"

    # ── get_system_info ───────────────────────────────────────────────────
    # Tool returns: cpu.percent, cpu.logical_cores, cpu.freq_mhz
    #               ram.used_gb, ram.total_gb, ram.available_gb, ram.percent
    #               disk (list): device, used_gb, total_gb, percent
    #               gpu  (list): name, util_pct, vram_used_mb, vram_total_mb
    cpu = result.get("cpu")
    ram = result.get("ram")
    if cpu is not None or ram is not None:
        lines = ["🖥️  System Information", ""]
        if cpu:
            cores = cpu.get("logical_cores") or cpu.get("cores", "?")
            freq  = cpu.get("freq_mhz")
            freq_str = f"  @{freq:.0f} MHz" if freq else ""
            lines.append(f"  CPU  : {cpu.get('percent', '?')}% usage  ({cores} logical cores{freq_str})")
        if ram:
            used  = ram.get("used_gb", "?")
            total = ram.get("total_gb", "?")
            pct   = ram.get("percent", "?")
            avail = ram.get("available_gb", "?")
            lines.append(f"  RAM  : {used} / {total} GB  ({pct}% used — {avail} GB free)")
        disk = result.get("disk")
        if disk and isinstance(disk, list):
            for d in disk:
                dev = d.get("device", d.get("mountpoint", "?"))
                lines.append(
                    f"  Disk [{dev}]: {d.get('used_gb','?')} / {d.get('total_gb','?')} GB  "
                    f"({d.get('percent','?')}% used)"
                )
        elif disk and isinstance(disk, dict):
            lines.append(
                f"  Disk: {disk.get('used_gb','?')} / {disk.get('total_gb','?')} GB  "
                f"({disk.get('percent','?')}% used)"
            )
        gpu = result.get("gpu")
        if gpu and isinstance(gpu, list):
            for g in gpu:
                if "note" in g:
                    lines.append(f"  GPU  : {g['note']}")
                else:
                    load = g.get("util_pct", g.get("load", "?"))
                    vram = g.get("vram_used_mb", g.get("memory_used_mb", "?"))
                    vtot = g.get("vram_total_mb", "?")
                    lines.append(
                        f"  GPU  : {g.get('name','Unknown')}  —  {load}% load  |  "
                        f"{vram} / {vtot} MB VRAM"
                    )
        return "\n".join(lines)

    # ── get_thermal_data ──────────────────────────────────────────────────
    cpu_temps = result.get("cpu_temps")
    gpu_temps = result.get("gpu_temps")
    if cpu_temps is not None or gpu_temps is not None:
        lines = ["🌡️  Thermal Data", ""]
        if cpu_temps:
            lines.append("  CPU:")
            for c in cpu_temps:
                if "note" in c:
                    lines.append(f"    {c['note']}")
                else:
                    lines.append(
                        f"    {c.get('label','Sensor')}: {c.get('current_c','?')}°C  "
                        f"(high: {c.get('high_c','?')}°C)"
                    )
        if gpu_temps:
            lines.append("  GPU:")
            for g in gpu_temps:
                if "note" in g:
                    lines.append(f"    {g['note']}")
                else:
                    lines.append(
                        f"    {g.get('name','GPU')} [{g.get('index',0)}]: {g.get('temp_c','?')}°C"
                    )
        return "\n".join(lines)

    # ── list_processes ────────────────────────────────────────────────────
    # Tool returns: cpu_pct, mem_pct (NOT cpu_percent / memory_percent)
    processes = result.get("processes")
    if processes is not None:
        lines = [f"📋 Running Processes  (top {min(len(processes), 15)})", ""]
        lines.append(f"  {'PID':<8} {'CPU%':<8} {'MEM%':<8} Name")
        lines.append(f"  {'─'*8} {'─'*8} {'─'*8} {'─'*30}")
        for p in processes[:15]:
            cpu_v = p.get("cpu_pct", p.get("cpu_percent", "?"))
            mem_v = p.get("mem_pct", p.get("memory_percent", "?"))
            lines.append(f"  {p.get('pid','?'):<8} {cpu_v:<8} {mem_v:<8} {p.get('name','?')}")
        return "\n".join(lines)

    # ── write_file ────────────────────────────────────────────────────────
    if result.get("bytes_written") is not None:
        path = result.get("path", "?")
        return f"✅ File written: {path}  ({_human_size(result['bytes_written'])})"

    # ── create_directory ──────────────────────────────────────────────────
    if result.get("created") is True:
        return f"📁 Directory created: {result.get('path', '?')}"

    # ── delete_path ───────────────────────────────────────────────────────
    if result.get("deleted"):
        return f"🗑️  Deleted: {result['deleted']}  (type: {result.get('type', '?')})"

    # ── install_package ───────────────────────────────────────────────────
    if result.get("package"):
        return (
            f"📦 Package '{result['package']}' installed via {result.get('manager','?')}.\n"
            f"   Output: {result.get('output','')[:50000]}"
        )

    # ── execute_cli ───────────────────────────────────────────────────────
    if "stdout" in result or "exit_code" in result:
        lines = [f"🖥️  Command output  (exit {result.get('exit_code','?')})", ""]
        if result.get("stdout"):
            lines.append(result["stdout"][:50000])
        if result.get("stderr"):
            lines.append(f"\n⚠ stderr:\n{result['stderr'][:50000]}")
        return "\n".join(lines)

    # ── generic fallback ──────────────────────────────────────────────────
    return json.dumps(result, indent=2)[:50000]


# ---------------------------------------------------------------------------
# Utility
# ---------------------------------------------------------------------------

def _human_size(size_bytes: int) -> str:
    """Convert a byte count to a human-readable string."""
    try:
        size_bytes = int(size_bytes)
    except (TypeError, ValueError):
        return "? B"
    if size_bytes < 1024:
        return f"{size_bytes} B"
    if size_bytes < 1024 ** 2:
        return f"{size_bytes / 1024:.1f} KB"
    if size_bytes < 1024 ** 3:
        return f"{size_bytes / 1024**2:.1f} MB"
    return f"{size_bytes / 1024**3:.1f} GB"
