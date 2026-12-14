import asyncio
import os
import sys

# Setup paths to import AuraOS modules
sys.path.insert(0, os.path.abspath('packages/orchestrator'))

from graph.builder import build_graph

async def test_interrupt():
    graph_app = build_graph(use_memory_checkpointer=True)
    config = {"configurable": {"thread_id": "test_interrupt_1"}}
    
    # 1. Start the graph with a state that routes to sys_admin and causes an interrupt
    print("--- STARTING GRAPH ---")
    state = {
        "messages": [],
        "next_agent": "sys_admin",
        "task_id": "test",
        "task_prompt": "Test prompt",
        "task_plan": [],
        "current_step": 0,
        "pending_tool_call": {"name": "execute_cli", "args": {"command": "echo hi"}, "risk_level": "HIGH"},
        "approval_status": "pending",
    }
    
    # Run the graph directly from sys_admin to simulate it reaching approval_gate
    # wait, the entry point is supervisor. Let's just run from approval_gate
    
    async for event in graph_app.astream_events(state, config=config, version="v2"):
        kind = event["event"]
        name = event.get("name", "")
        print(f"Event: {kind} | Node: {name}")

    print("\n--- GRAPH PAUSED ---")
    current_state = graph_app.get_state(config)
    print("Next tasks:", current_state.next)
    
    print("\n--- RESUMING GRAPH WITH UPDATE_STATE AS_NODE ---")
    graph_app.update_state(config, {"approval_status": "approved"}, as_node="approval_gate")
    async for event in graph_app.astream_events(None, config=config, version="v2"):
        kind = event["event"]
        name = event.get("name", "")
        print(f"Event: {kind} | Node: {name}")

    print("\n--- FINAL STATE ---")
    final_state = graph_app.get_state(config)
    print("Final State tasks:", final_state.next)

if __name__ == "__main__":
    asyncio.run(test_interrupt())
