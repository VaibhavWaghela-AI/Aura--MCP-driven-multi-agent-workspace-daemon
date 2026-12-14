"""
AuraOS — Quick Smoke Test (run without the full server)
Tests the MCP System Server tools and the LangGraph graph directly.

Usage:
    cd packages/orchestrator
    python test_smoke.py
"""

import asyncio
import sys
import os

# Add the orchestrator root to path
sys.path.insert(0, os.path.dirname(__file__))

# Force UTF-8 output on Windows (cp1252 can't encode emoji like ✅ ⚠ 📂)
if sys.stdout.encoding and sys.stdout.encoding.lower() != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if sys.stderr.encoding and sys.stderr.encoding.lower() != "utf-8":
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")


from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))


async def test_mcp_tools_directly():
    """Test MCP tool functions directly (no server protocol overhead)."""
    print("\n" + "="*60)
    print("TEST 1: MCP System Tools (Direct)")
    print("="*60)

    sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "mcp-system"))
    from tools.files import list_directory, read_file
    from tools.system import get_system_info

    # Test list_directory
    desktop = os.path.expanduser("~/Desktop")
    result = list_directory(desktop)
    print(f"\n✅ list_directory(Desktop): found {result.get('count', 0)} items")

    # Test get_system_info
    info = get_system_info()
    cpu = info.get("cpu", {})
    ram = info.get("ram", {})
    print(f"✅ get_system_info: CPU={cpu.get('percent')}%, RAM={ram.get('percent')}%")


async def test_graph():
    """Test the LangGraph orchestrator with a simple LOW-risk task."""
    print("\n" + "="*60)
    print("TEST 2: LangGraph Orchestrator (Sys-Admin path)")
    print("="*60)

    from graph.builder import build_graph
    from langchain_core.messages import HumanMessage

    graph = build_graph(use_memory_checkpointer=True)
    config = {"configurable": {"thread_id": "smoke-test-001"}}

    initial_state = {
        "messages":          [HumanMessage(content="What is the current CPU and RAM usage on this machine?")],
        "next_agent":        "supervisor",
        "task_id":           "smoke-test-001",
        "task_prompt":       "What is the current CPU and RAM usage on this machine?",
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

    print("\nRunning graph... (this calls the LLM)")
    final = await graph.ainvoke(initial_state, config=config)

    print("\n--- Final State ---")
    msgs = final.get("messages", [])
    for msg in msgs[-3:]:  # Show last 3 messages
        role = type(msg).__name__
        print(f"[{role}] {msg.content[:200]}")

    if final.get("error"):
        print(f"\n❌ Error: {final['error']}")
    else:
        print(f"\n✅ Graph completed. next_agent='{final.get('next_agent')}'")


if __name__ == "__main__":
    print("AuraOS Smoke Test")
    print("Make sure your .env is configured with a valid GROQ_API_KEY.\n")

    asyncio.run(test_mcp_tools_directly())

    run_llm_test = input("\nRun LLM graph test? (requires API key) [y/N]: ").strip().lower()
    if run_llm_test == "y":
        asyncio.run(test_graph())
    else:
        print("Skipped LLM test.")

    print("\n✅ Smoke test complete.")
