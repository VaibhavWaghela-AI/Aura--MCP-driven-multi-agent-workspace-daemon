import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "packages", "orchestrator"))

import asyncio
from graph.builder import build_graph
from langchain_core.messages import HumanMessage

async def main():
    from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver
    async with AsyncSqliteSaver.from_conn_string("test_checkpoints.sqlite") as checkpointer:
        graph = build_graph(checkpointer=checkpointer)
        initial_state = {
            "messages": [HumanMessage(content="Go to example.com")],
            "task_prompt": "Go to example.com",
            "next_agent": "supervisor",
            "task_plan": [],
            "current_step": 0,
            "browser_action_log": [],
            "browser_session_active": False,
            "task_id": "test_1"
        }
        
        config = {"configurable": {"thread_id": "test_1"}}
        print("Starting graph...")
        try:
            async for event in graph.astream_events(initial_state, config=config, version="v2"):
                kind = event["event"]
                name = event["name"]
                if name in ("supervisor", "web_operator", "execute_tool", "approval_gate"):
                    print(f"[{kind}] {name}")
                    if kind == "on_chain_end" and name == "web_operator":
                        output = event.get("data", {}).get("output", {})
                        if output:
                            print("Output from web_operator:", output.get("last_tool_result", {}))
                            if output.get("approval_status") == "pending":
                                print("Paused for approval!")
                                break
        except Exception as e:
            print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(main())
