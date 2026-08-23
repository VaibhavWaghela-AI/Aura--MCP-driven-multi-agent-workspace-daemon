"""
AuraOS — Wiring example: all three Ironclad systems composed.

Run-shape only; swap in your real LLM, MCP tools, and WebSocket streamer.
"""

from __future__ import annotations

import asyncio

from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from playwright.async_api import async_playwright

from auraos.browser import ResilientBrowser
from auraos.guardrails import ToolCallGuard
from auraos.orchestrator import build_self_healing_graph


async def main() -> None:
    # ---- 1. Guardrail middleware (shared, single instance) --------------
    guard = ToolCallGuard(window_size=5, hard_loop_threshold=3, cooldown_calls=3)

    # ---- 2. Bulletproof browser -----------------------------------------
    pw = await async_playwright().start()
    browser = await pw.chromium.launch(headless=False)
    page = await browser.new_page()
    rb = ResilientBrowser(page)

    @tool
    def browser_navigate(url: str) -> str:
        """Navigate the browser to a URL."""
        return asyncio.get_event_loop().run_until_complete(rb.browser_navigate(url))

    @tool
    def browser_read_page() -> str:
        """Read the current page as a numbered, LLM-friendly outline."""
        return asyncio.get_event_loop().run_until_complete(rb.browser_read_page())

    @tool
    def browser_click(element_id: int | None = None, text: str | None = None) -> str:
        """Click an element by numbered id and/or visible text (auto-fallbacks)."""
        return asyncio.get_event_loop().run_until_complete(rb.browser_click(element_id, text))

    @tool
    def run_terminal(command: str) -> str:
        """Run a shell command; output includes 'exit code: N'."""
        import subprocess
        proc = subprocess.run(command, shell=True, capture_output=True, text=True, timeout=120)
        return f"{proc.stdout}{proc.stderr}\nexit code: {proc.returncode}"

    tools = [browser_navigate, browser_read_page, browser_click, run_terminal]

    # ---- 3. Self-healing orchestrator ------------------------------------
    from langchain_openai import ChatOpenAI  # or your local model wrapper

    llm = ChatOpenAI(model="gpt-4.1", temperature=0)
    graph = build_self_healing_graph(llm, tools, guard=guard)

    # ---- Stream execution (feed events to your WebSocket layer) ----------
    initial = {
        "messages": [HumanMessage(content="Start the dev server on port 3000.")],
        "active_failure": None,
        "retry_tool_call": None,
    }
    async for event in graph.astream(initial, stream_mode="updates"):
        for node, update in event.items():
            print(f"[{node}] {update.get('messages', '')}")
            # ws.broadcast({"node": node, "guard": guard.snapshot(), ...})

    await browser.close()
    await pw.stop()


if __name__ == "__main__":
    asyncio.run(main())
