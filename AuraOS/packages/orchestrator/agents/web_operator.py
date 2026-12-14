"""
AuraOS — Web Operator Agent
Autonomous browser ReAct loop.
"""

import json
import os
import re
import asyncio as _asyncio
import subprocess as _subprocess
import sys as _sys
from langchain_core.messages import SystemMessage, AIMessage

from graph.state import AgentState
from utils.llm import get_llm

mcp_server_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "mcp_system"))
if mcp_server_dir not in _sys.path:
    _sys.path.insert(0, mcp_server_dir)

from server import TOOL_REGISTRY, TOOL_SCHEMAS

import inspect

async def _execute_tool_direct(tool_name: str, tool_args: dict) -> dict:
    entry = TOOL_REGISTRY.get(tool_name)
    if not entry:
        return {"error": f"Unknown tool: {tool_name}", "success": False}
    try:
        if inspect.iscoroutinefunction(entry["fn"]):
            result = await entry["fn"](**tool_args)
        else:
            result = await _asyncio.to_thread(entry["fn"], **tool_args)
        result["risk_level"] = entry["risk"]
        result["tool_name"] = tool_name
        return result
    except Exception as e:
        return {"error": str(e), "success": False}

async def _fetch_mcp_tools_direct() -> list[dict]:
    tools = [{"name": t.name, "description": t.description, "inputSchema": t.inputSchema} 
             for t in TOOL_SCHEMAS if t.name.startswith("browser_") or t.name in ["search_web", "scrape_website"]]
    return tools

def _get_tool_risk(tool_name: str) -> str:
    if tool_name in ["browser_click", "browser_type"]:
        return "HIGH"
    if tool_name in ["browser_navigate", "browser_search_web"]:
        return "MEDIUM"
    return "LOW"

async def web_operator_node(state: AgentState) -> dict:
    instruction = ""
    prev_result = ""
    for msg in reversed(state.get("messages", [])):
        content = getattr(msg, "content", "")
        if "[Supervisor]" in content and "Routing to web_operator" in content:
            if not instruction:
                match = re.search(r"Routing to web_operator:\s*(.+)", content, re.DOTALL)
                if match:
                    instruction = match.group(1).strip()
        elif "Tool execution succeeded." in content or "Error:" in content:
            if not prev_result:
                prev_result = content
        
        if instruction and prev_result:
            break
            
    if not instruction:
        instruction = state.get("task_prompt", "")
        
    # Check if we just completed an action
    last_res = state.get("last_tool_result")
    
    # 1. Take a screenshot and read the page to get current state
    screenshot_res = await _execute_tool_direct("browser_screenshot", {})
    read_res = await _execute_tool_direct("browser_read_page", {})
    page_state = read_res.get("stdout", "No page state available.")
    
    tools = await _fetch_mcp_tools_direct()
    
    prev_result_str = f"\n\nPREVIOUS ACTION RESULT:\n{prev_result}\n" if prev_result else ""
    
    prompt = f"""You are the AuraOS Web Operator.
You control a real browser to complete web tasks autonomously.

CURRENT PAGE STATE:
{page_state}{prev_result_str}

USER INSTRUCTION: {instruction}

RULES:
- Choose exactly ONE action per turn.
- Use the [N] reference numbers for selectors (e.g. "[3]").
- If the CURRENT PAGE STATE shows you are already on the URL specified, do NOT navigate there again.
- If you need to read the text of the page, call 'browser_extract_text'.
- CRITICAL: If the PREVIOUS ACTION RESULT contains the extracted text you need to fulfill the USER INSTRUCTION, you MUST NOT call 'browser_extract_text' again! Instead, you MUST use the "done" action and provide your final structured summary in the "summary" field.
- When you have enough information to answer the user, use the "done" action.

AVAILABLE TOOLS:"""
    for t in tools:
        prompt += f"\n- {t['name']}: {t['description']}"

    prompt += """

Output ONLY JSON:
{"action": "tool_name", "args": {"arg1": "val1"}, "reason": "...", "summary": "..."}
If done, output:
{"action": "done", "summary": "..."}
"""

    # DEBUG: dump the prompt
    debug_path = r"C:\Users\VAIBHAV WAGHELA\.gemini\antigravity\brain\b1ec94c4-f35c-416b-9606-52a0aeeb4d8d\scratch\web_operator_prompt_debug.txt"
    os.makedirs(os.path.dirname(debug_path), exist_ok=True)
    with open(debug_path, "w", encoding="utf-8") as f:
        f.write(prompt)

    llm = get_llm()
    try:
        response = llm.invoke([SystemMessage(content=prompt)])
        raw = response.content.strip()
        
        with open(debug_path, "a", encoding="utf-8") as f:
            f.write(f"\n\nRAW OUTPUT:\n{raw}")
        if not raw:
            return {"messages": [AIMessage(content="[Web Operator ERROR] LLM returned empty response.")]}
            
        start = raw.find("{")
        end = raw.rfind("}")
        if start == -1 or end == -1:
            return {"messages": [AIMessage(content=f"[Web Operator ERROR] LLM returned non-JSON response: {raw}")]}
            
        try:
            parsed = json.loads(raw[start:end+1])
        except Exception as json_err:
            debug_path = r"C:\Users\VAIBHAV WAGHELA\.gemini\antigravity\brain\b1ec94c4-f35c-416b-9606-52a0aeeb4d8d\scratch\llm_raw_response.txt"
            os.makedirs(os.path.dirname(debug_path), exist_ok=True)
            with open(debug_path, "w", encoding="utf-8") as f:
                f.write(f"RAW OUTPUT:\n{raw}\n\nPROMPT:\n{prompt}")
            raise json_err
        
        screenshot_url = screenshot_res.get("stdout") if (screenshot_res and screenshot_res.get("success")) else None

        action = parsed.get("action")
        
        if action == "done":
            summary = parsed.get("summary", "Task completed.")
            await _execute_tool_direct("browser_close", {})
            return {
                "messages": [AIMessage(content=f"[Web Operator] ✅ Done. {summary}")],
                "browser_session_active": False,
                "screenshot_url": screenshot_url
            }
            
        tool_args = parsed.get("args", {})
        reason = parsed.get("reason", "Executing action.")
        
        risk = _get_tool_risk(action)
        pending = {"name": action, "args": tool_args, "risk_level": risk}
        
        # Log the action for SSE
        log_entry = {
            "action_type": action,
            "selector": tool_args.get("selector", ""),
            "reason": reason,
            "timestamp": "now" # In real app, use datetime
        }
        action_log = list(state.get("browser_action_log", []))
        action_log.append(log_entry)
        
        if risk == "HIGH":
            return {
                "messages": [AIMessage(content=f"[Web Operator] 🚧 Planning HIGH RISK action: {action}. Reason: {reason}")],
                "pending_tool_call": pending,
                "approval_status": "pending",
                "browser_session_active": True,
                "browser_action_log": action_log,
                "screenshot_url": screenshot_url
            }
            
        # Execute MEDIUM/LOW risk immediately
        result = await _execute_tool_direct(action, tool_args)
        result["tool_name"] = action
        result["risk_level"] = risk
        
        # Format the output message to include screenshot if available
        msg_content = f"[Web Operator] Executed {action}: {reason}"
        if screenshot_url and screenshot_url.startswith("/graphs/"):
            msg_content += f"\n\n![Screenshot]({screenshot_url})"
                
        return {
            "messages": [AIMessage(content=msg_content)],
            "last_tool_result": result,
            "browser_session_active": True,
            "browser_action_log": action_log,
            "screenshot_url": screenshot_url
        }
    except Exception as e:
        return {
            "messages": [AIMessage(content=f"[Web Operator ERROR] {str(e)}")]
        }
