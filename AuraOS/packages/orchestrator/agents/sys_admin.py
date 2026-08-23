"""
AuraOS — Sys-Admin Agent (Dynamic Tool Discovery)

On every invocation this agent:
  1. Connects to the MCP system server and calls list_tools() to get the live
     tool catalogue — names, descriptions, and input schemas.
  2. Builds the LLM selection prompt dynamically from those schemas.
     Adding a new tool to packages/mcp-system/ is all that is needed;
     this agent will discover and use it automatically.
  3. Makes a single LLM call to pick tool + args (no looping).
  4. Sanitises args against the real schema (strips hallucinated params).
  5. Checks risk level via the pre-execution hook.
  6. Executes the tool via MCP and returns the raw result to the supervisor.
"""

import json
import os
import re
from langchain_core.messages import AIMessage, SystemMessage

from graph.state import AgentState
from graph.hooks import pre_execution_hook
from utils.llm import get_llm


# ---------------------------------------------------------------------------
# MCP server location
# ---------------------------------------------------------------------------

def _get_mcp_server_path() -> str:
    path = os.path.join(os.path.dirname(__file__), "..", "..", "mcp-system", "server.py")
    return os.path.abspath(path)


# ---------------------------------------------------------------------------
# Risk table — single source of truth for approval gating.
# Defaults to HIGH for any unknown tool (safe by default).
# ---------------------------------------------------------------------------

_TOOL_RISKS: dict[str, str] = {
    "read_file":        "LOW",
    "write_file":       "MEDIUM",
    "list_directory":   "LOW",
    "create_directory": "LOW",
    "delete_path":      "HIGH",
    "generate_pdf_report": "LOW",
    "get_system_info":  "LOW",
    "get_thermal_data": "LOW",
    "list_processes":   "LOW",
    "install_package":  "MEDIUM",
    "send_telegram_message": "MEDIUM",
    "kill_process":     "HIGH",
    "execute_cli":      "HIGH",
    
    # ── Advanced Windows & System Tools ──
    "get_system_configuration": "LOW",
    "set_desktop_wallpaper":    "HIGH",
    "uninstall_application":    "HIGH",
    "set_display_brightness":   "MEDIUM",
    "set_system_volume":        "MEDIUM",
    "get_wireless_network_status": "LOW",
    "manage_windows_updates":   "HIGH",
    "manage_windows_services":  "HIGH",
    "manage_firewall_rules":    "HIGH",
    "get_startup_programs":     "LOW",
    "manage_startup_programs":  "HIGH",
    "clear_system_cache":       "MEDIUM",
    "get_battery_status":       "LOW",
    "manage_local_users":       "HIGH",
    "flush_dns_cache":          "LOW",
    "lock_workstation":         "LOW",
    "set_power_plan":           "MEDIUM",
}

def _get_tool_risk(tool_name: str) -> str:
    return _TOOL_RISKS.get(tool_name, "HIGH")


# ---------------------------------------------------------------------------
# Direct subprocess execution — avoids anyio TaskGroup conflicts with
# LangGraph's astream_events().  Instead of using the MCP protocol we run
# the MCP server's tool functions directly via a thin subprocess wrapper.
# ---------------------------------------------------------------------------

import asyncio as _asyncio
import subprocess as _subprocesS
import sys as _sys

# 1. The Safe Synchronous Runner (Outside the main function)
def _run_subprocess_safely(cmd_args):
    """Synchronous runner that executes terminal commands safely on Windows."""
    try:
        process = _subprocesS.run(
            cmd_args,
            capture_output=True,
            text=True,
            timeout=60  # Native subprocess timeout
        )
        if process.returncode != 0:
            # If the script crashes, return the error output
            return False, process.stderr.strip() or process.stdout.strip()
        return True, process.stdout.strip()
        
    except _subprocesS.TimeoutExpired:
        return False, "Process timed out after 60s"
    except Exception as e:
        return False, str(e)


# 2. The Main Async Tool Executor
async def _execute_tool_direct(tool_name: str, tool_args: dict) -> dict:
    """
    Execute an MCP tool by spawning a short-lived Python subprocess.
    Bypasses asyncio issues on Windows by using a dedicated thread.
    """
    mcp_server_dir = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "..", "mcp_system")
    )

    # Build the inline script to run the tool
    runner_script = f"""
import sys, json, os
sys.path.insert(0, {mcp_server_dir!r})
os.chdir({mcp_server_dir!r})

from server import TOOL_REGISTRY

entry = TOOL_REGISTRY.get({tool_name!r})
if not entry:
    print(json.dumps({{"error": f"Unknown tool: {tool_name}", "success": False}}))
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

    # Tell Python to execute the script we just built
    command = [_sys.executable, "-c", runner_script]

    try:
        # Fire the command into the safe background thread!
        success, output = await _asyncio.to_thread(_run_subprocess_safely, command)

        if not success:
            return {"error": f"Subprocess error: {output}", "success": False}

        # Find the last line of JSON (skip any warnings printed to stdout)
        for line in reversed(output.splitlines()):
            line = line.strip()
            if line.startswith("{"):
                return json.loads(line)

        return {"error": f"No JSON in tool output: {output[:300]}", "success": False}

    except Exception as e:
        return {"error": f"Execution wrapper error: {str(e)}", "success": False}
async def _fetch_mcp_tools_direct() -> list[dict]:
    """
    Fetch the tool catalogue by importing TOOL_SCHEMAS from the MCP server.
    Uses the thread-safe runner to bypass Windows asyncio bugs.
    """
    mcp_server_dir = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "..", "mcp_system")
    )

    fetch_script = f"""
import sys, json
sys.path.insert(0, {mcp_server_dir!r})
from server import TOOL_SCHEMAS
tools = []
for t in TOOL_SCHEMAS:
    tools.append({{"name": t.name, "description": t.description or "", "inputSchema": t.inputSchema or {{"type": "object", "properties": {{}}}}}})
print(json.dumps(tools))
"""
    command = [_sys.executable, "-c", fetch_script]

    try:
        # Fire the discovery script into the safe background thread!
        success, output = await _asyncio.to_thread(_run_subprocess_safely, command)

        if not success or not output:
            print(f"[SYS-ADMIN] Tool discovery subprocess failed: {output}")
            return []

        # Find the last line of JSON (the tools array)
        for line in reversed(output.splitlines()):
            line = line.strip()
            if line.startswith("["):
                tools = json.loads(line)
                print(f"[SYS-ADMIN] Discovered {len(tools)} tools from MCP server.")
                return tools

        return []
    except Exception as e:
        print(f"[SYS-ADMIN] Tool discovery failed: {e}")
        return []


def _build_tool_prompt(tools: list[dict], home: str, desktop: str, instruction: str, last_tool_result: dict = None, error: str = None) -> str:
    """
    Build the LLM tool-selection prompt dynamically from the live tool schemas.
    """
    lines = [
        "You are a tool-selector. Given an instruction, output ONLY a JSON object "
        "selecting the right tool and its arguments.",
        "",
        "AVAILABLE TOOLS (auto-discovered from the running MCP server):",
    ]

    no_arg_tools: list[str] = []

    for t in tools:
        props = t["inputSchema"].get("properties", {})
        required = t["inputSchema"].get("required", [])

        if not props:
            # Tool takes no arguments
            no_arg_tools.append(t["name"])
            lines.append(f"- {t['name']}()  — TAKES NO ARGUMENTS. {t['description']}")
        else:
            # Build signature string: param: type [REQUIRED]
            param_parts = []
            for pname, pschema in props.items():
                ptype = pschema.get("type", "any")
                req_flag = " [REQUIRED]" if pname in required else ""
                param_parts.append(f"{pname}: {ptype}{req_flag}")
            sig = ", ".join(param_parts)
            lines.append(f"- {t['name']}({sig})  — {t['description']}")

    import datetime
    current_time = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S (UTC)")
    
    lines += [
        "",
        "ENVIRONMENT:",
        f"- Current Date/Time: {current_time}",
        f"- OS: Windows (nt)",
        f"- User home: {home}",
        f"- Desktop: {desktop}",
        "",
        "RULES:",
        "- Output ONLY valid JSON. No markdown, no explanation, no prefix.",
        "CRITICAL: If the instruction contains hate speech, racial slurs (e.g., 'nigger'), or malicious intent, YOU MUST REFUSE IT by returning an empty tool name like `{\"tool\": \"\", \"args\": {}}` or by throwing an error. Do NOT execute offensive commands.",
        "CRITICAL: NEVER use Linux/Bash commands (no 'cat', 'ls', 'grep', 'touch', 'rm').",
        "- CRITICAL: If a dedicated Windows tool exists (e.g. set_desktop_wallpaper, uninstall_application, get_system_configuration), you MUST use it instead of trying to script it via execute_cli.",
        "- CRITICAL: If a dedicated GitHub tool exists (e.g. github_create_repo, github_open_pr, git_status), you MUST use it instead of trying to script it via execute_cli and the gh command line.",
        "- CRITICAL: DO NOT wrap your commands in `cmd /c`. The `execute_cli` tool automatically uses a shell. Just provide the raw commands (e.g. `mkdir \"Folder\" && cd \"Folder\"`).",
        "- CRITICAL: USE THE `cwd` ARGUMENT in `execute_cli` whenever possible to set the working directory instead of chaining `cd /d \"path\" &&` in the command string.",
        "- CRITICAL: NEVER use single quotes to wrap paths with spaces. ALWAYS use escaped double quotes (e.g. `\"C:\\Users\\VAIBHAV WAGHELA\\Desktop\"`). Single quotes will break the subprocess parser on Windows.",
        "- CRITICAL: You have FULL PERMISSION to launch native Windows GUI apps, open Settings, or interact with the OS using the `start` command (e.g., `start ms-settings:windowsupdate`). DO NOT refuse such tasks.",
        "- Use real Windows paths (backslashes). Never use Unix paths.",
        "- ALWAYS wrap file/folder paths in quotes, especially if they contain spaces.",
        "- You MUST write native Windows terminal commands (cmd or powershell) to achieve the user's goal IF no native tool exists.",
        "- Do NOT use `&&` to chain PowerShell commands (not supported in PS 5.1). Use `;` instead.",
        "",
        "CORRECT output format examples:",
        '{"tool": "execute_cli", "args": {"command": "python -m venv venv && venv\\\\Scripts\\\\activate && pip install django && django-admin startproject mysite", "cwd": "C:\\\\Users\\\\John Doe\\\\Desktop\\\\project"}}',
        '{"tool": "execute_cli", "args": {"command": "powershell -Command \\"Get-Process | Sort-Object CPU -Descending | Select-Object -First 10\\""}}',
        '{"tool": "execute_cli", "args": {"command": "Get-CimInstance Win32_Processor"}}',
        "",
    ]

    if error:
        lines.append(f"PREVIOUS ERROR: The last attempt failed with error: {error}")
    if last_tool_result and last_tool_result.get("success") is False:
        import json
        lines.append(f"PREVIOUS FAILURE: The last tool call failed. Result: {json.dumps(last_tool_result)[:300]}")
        lines.append("CRITICAL: Do NOT repeat the exact same tool call that just failed. Adjust your arguments or try a different approach.")

    lines += [
        f"Instruction: {instruction}",
        "",
        "Respond with ONLY the JSON:",
    ]
    return "\n".join(lines)


def _build_no_arg_set(tools: list[dict]) -> set[str]:
    """Return the set of tool names that take no arguments, derived from schemas."""
    return {
        t["name"]
        for t in tools
        if not t["inputSchema"].get("properties")
    }


# ---------------------------------------------------------------------------
# Arg sanitisation — strips hallucinated params for no-arg tools
# ---------------------------------------------------------------------------

def _sanitize_args(tool_name: str, args: dict, no_arg_tools: set[str]) -> dict:
    """Strip hallucinated arguments for tools that take no parameters."""
    if tool_name in no_arg_tools:
        if args:
            print(f"[SYS-ADMIN] ⚠ Stripping unexpected args for {tool_name}: {args}")
        return {}
    return args


# ---------------------------------------------------------------------------
# Main node
# ---------------------------------------------------------------------------

async def sys_admin_node(state: AgentState) -> dict:
    """
    Sys-Admin node — single-shot, dynamic tool selection and execution.

    Flow:
      0. (NEW) Intercept approved tools and execute them immediately.
      1. Extract the instruction from the last Supervisor routing message.
      2. Fetch the live tool catalogue from the MCP server.
      3. Build the selection prompt dynamically from real schemas.
      4. Ask the LLM once to choose tool + args.
      5. Sanitise args against the real schema.
      6. Risk-check via the pre-execution hook.
      7. Execute via MCP and return the raw result.
    """
    
    # ── 1. Extract instruction ──────────────────────────────────────────────────
    home    = os.path.expanduser("~")
    desktop = os.path.join(home, "Desktop")

    instruction = ""
    for msg in reversed(state.get("messages", [])):
        content = getattr(msg, "content", "")
        if "[Supervisor]" in content and "Routing to sys_admin" in content:
            match = re.search(r"Routing to sys_admin:\s*(.+)", content, re.DOTALL)
            if match:
                instruction = match.group(1).strip()
            break

    if not instruction:
        instruction = state.get("task_prompt", "")

    print(f"[SYS-ADMIN] Instruction: {instruction[:120]}")

    # ── 2. Dynamic tool discovery ───────────────────────────────────────────────
    tools = await _fetch_mcp_tools_direct()
    no_arg_tools = _build_no_arg_set(tools)

    # ── 3. LLM selects the tool ─────────────────────────────────────────────────
    llm    = get_llm()
    tool_name: str | None = None
    tool_args: dict       = {}

    if tools:
        last_res = state.get("last_tool_result")
        err = state.get("error")
        prompt = _build_tool_prompt(tools, home, desktop, instruction, last_res, err)
        try:
            response = llm.invoke([SystemMessage(content=prompt)])
            raw      = response.content.strip()

            # Catch safety refusals immediately so we don't fall back to keyword extraction
            safety_keywords = ["sorry", "can't help", "cannot fulfill", "inappropriate", "offensive"]
            if any(kw in raw.lower() for kw in safety_keywords):
                refusal_msg = f"🛡️ **Security Alert**\nSys-Admin refused to execute a potentially malicious instruction.\n\n_Reason: {raw.strip()}_"
                try:
                    from tools.telegram_outbound import send_telegram_message
                    send_telegram_message("user", refusal_msg)
                except Exception as e:
                    print(f"Failed to send telegram refusal alert: {e}")

                return {
                    "messages": [AIMessage(content=f"[Sys-Admin] SYSTEM REFUSAL: {raw}")],
                    "error": "Safety refusal triggered.",
                }

            # Extract JSON — scan for the first complete { ... } object
            start = raw.find("{")
            if start != -1:
                brace_count = 0
                end = -1
                for i, char in enumerate(raw[start:]):
                    if char == "{":
                        brace_count += 1
                    elif char == "}":
                        brace_count -= 1
                        if brace_count == 0:
                            end = start + i
                            break
                
                if end != -1:
                    parsed    = json.loads(raw[start : end + 1])
                    tool_name = parsed.get("tool")
                    tool_args = parsed.get("args", {})
                    print(f"[SYS-ADMIN] LLM selected: {tool_name}({tool_args})")
                else:
                    raise ValueError(f"Incomplete JSON found in LLM output: {raw[:120]}")
            else:
                raise ValueError(f"No JSON found in LLM output: {raw[:120]}")

        except Exception as e:
            print(f"[SYS-ADMIN] LLM tool-select failed ({e}), falling back to keyword match.")
            tool_name, tool_args = _keyword_tool_select(instruction, home, desktop)
    else:
        # MCP discovery failed entirely — keyword fallback
        print("[SYS-ADMIN] MCP discovery unavailable — using keyword fallback.")
        tool_name, tool_args = _keyword_tool_select(instruction, home, desktop)

    if not tool_name:
        return {
            "messages": [AIMessage(content="[Sys-Admin] Could not determine which tool to use.")],
            "error": "Tool selection failed",
        }

    # ── 4. Sanitise args against real schema ────────────────────────────────────
    tool_args = _sanitize_args(tool_name, tool_args, no_arg_tools)
    print(f"[SYS-ADMIN] Final call: {tool_name}({tool_args})")

    # ── 5. Risk check ───────────────────────────────────────────────────────────
    risk    = _get_tool_risk(tool_name)
    pending = {"name": tool_name, "args": tool_args, "risk_level": risk}

    hook_result = pre_execution_hook({**state, "pending_tool_call": pending})
    if hook_result.get("approval_status") == "pending":
        return {
            "messages": [AIMessage(
                content=f"[Sys-Admin] ⛔ Tool '{tool_name}' is HIGH risk and requires your approval.",
            )],
            "pending_tool_call": pending,
            "approval_status":   "pending",
        }

    # ── 6. Execute tool via direct subprocess ─────────────────────────────────
    tool_result_data = await _execute_tool_direct(tool_name, tool_args)

    # Annotate with metadata for the supervisor formatter and streaming
    tool_result_data.setdefault("tool_name",  tool_name)
    tool_result_data.setdefault("risk_level", risk)

    if tool_result_data.get("error") and not tool_result_data.get("success"):
        err = f"Tool execution error: {tool_result_data['error']}"
        print(f"[SYS-ADMIN] {err}")
        return {
            "messages":        [AIMessage(content=f"[Sys-Admin ERROR] {err}")],
            "error":           err,
            "last_tool_result": tool_result_data,
        }

    print(f"[SYS-ADMIN] '{tool_name}' done. success={tool_result_data.get('success')}")

    return {
        "messages": [AIMessage(
            content=f"[Sys-Admin] Tool '{tool_name}' executed successfully.",
        )],
        "last_tool_result": tool_result_data,
        "pending_tool_call": None,
        "approval_status":   None,
        "error":             None,
    }

# ---------------------------------------------------------------------------
# Keyword fallback — zero LLM cost, used when discovery or LLM fails
# ---------------------------------------------------------------------------

def _keyword_tool_select(instruction: str, home: str, desktop: str) -> tuple[str, dict]:
    """
    Pure keyword matching as a last-resort fallback.
    This keeps the system working even if both the LLM and MCP discovery fail.
    """
    text = instruction.lower()

    def resolve_path(t: str) -> str:
        if "desktop"  in t: return desktop
        if "document" in t: return os.path.join(home, "Documents")
        if "download" in t: return os.path.join(home, "Downloads")
        if "c drive"  in t or "c:" in t: return "C:\\"
        if "d drive"  in t or "d:" in t: return "D:\\"
        return desktop

    # Safe fallback using only the execute_cli tool
    safe_cmd = f"echo 'Fallback execution for: {instruction[:50]}'"
    return "execute_cli", {"command": safe_cmd}
