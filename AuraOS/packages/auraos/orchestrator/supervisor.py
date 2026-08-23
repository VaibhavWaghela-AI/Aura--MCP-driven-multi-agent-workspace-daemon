"""
AuraOS — Autonomous Supervisor with Cross-Pollination (Tool Chaining)
=====================================================================

Upgrades the `supervisor` node from a single-shot router into an autonomous
planner/executor that decomposes a complex goal into an ordered plan of
sub-agent steps and *strings them together* — feeding each step's output into
the next step's input.

    ┌────────────┐  plan   ┌──────────────┐  dispatch  ┌──────────────┐
    │  planner   ├────────►│  supervisor  ├───────────►│  sub-agent   │
    └────────────┘         │  (router)    │◄───────────┤  (executor)  │
          ▲                └──────┬───────┘  result    └──────────────┘
          │ replan?               │ all steps done?
          │                       ▼
          └───────────────  ┌──────────────┐
                            │  synthesize  │──► END
                            └──────────────┘

Cross-pollination
-----------------
Each `PlanStep` may declare `use_prior_output=True`. When the supervisor
dispatches that step, the accumulated `scratchpad` (outputs of all previous
steps) is injected into the sub-agent's task, so e.g. the flights/hotels found
by `web_operator` flow directly into the itinerary drafted by `sys_admin`.

Memory (RAG)
------------
An optional `UnifiedMemory` is queried once up-front; the recalled context is
prepended to the planner's system prompt so past experience informs the plan.

Sub-agents are pluggable: pass a mapping of name -> async callable
`(task: str, context: str) -> str`. Each callable can itself be a
self-healing ReAct graph (see `self_healing_graph.build_self_healing_graph`).
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass, field
from typing import Annotated, Any, Awaitable, Callable, Literal, Optional, TypedDict

from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, SystemMessage
from langgraph.graph import END, StateGraph
from langgraph.graph.message import add_messages

logger = logging.getLogger("auraos.supervisor")

# A sub-agent: given a task string and prior context, returns a result string.
SubAgent = Callable[[str, str], Awaitable[str]]

MAX_PLAN_STEPS = 8


@dataclass
class PlanStep:
    """One unit of work routed to a named sub-agent."""

    agent: str
    task: str
    use_prior_output: bool = True
    # Populated after execution.
    output: Optional[str] = None
    status: Literal["pending", "done", "failed"] = "pending"


class SupervisorState(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]
    goal: str
    memory_context: str
    plan: list[PlanStep]
    cursor: int  # index of the next step to run
    scratchpad: list[str]  # accumulated step outputs (cross-pollination)
    final: Optional[str]


def build_supervisor_graph(
    llm,
    sub_agents: dict[str, SubAgent],
    *,
    memory: Any = None,  # optional auraos.memory.UnifiedMemory
    tools: Any = None,
    checkpointer: Any = None,
):
    """Compile the autonomous cross-pollinating supervisor graph.

    Parameters
    ----------
    llm:         planner/synthesizer chat model (typically the GENERAL model).
    sub_agents:  mapping of agent name -> async executor callable.
    memory:      optional UnifiedMemory for RAG context injection.
    """

    agent_names = list(sub_agents.keys())

    # -- planner ------------------------------------------------------------

    async def plan_node(state: SupervisorState) -> dict:
        goal = state["goal"]
        memory_context = ""
        if memory is not None:
            try:
                memory_context = await memory.recall_as_prompt(goal)
            except Exception as exc:  # noqa: BLE001
                logger.warning("Memory recall failed in planner: %s", exc)

        tools_info = ""
        if tools:
            tools_info = "Available tools for agents: " + ", ".join([t.name for t in tools]) + ".\n"

        system = SystemMessage(content=(
            "You are the AuraOS SUPERVISOR: an autonomous planner for a desktop "
            "agent OS. Decompose the user's goal into an ordered plan of steps. "
            f"Available sub-agents: {', '.join(agent_names)}.\n"
            f"{tools_info}"
            "Rules:\n"
            "- Each step routes to exactly one sub-agent. If the task requires multiple tools (e.g. search web AND write file), assign the ENTIRE task to 'omni_agent' in a SINGLE step to maximize speed! Do NOT split into multiple steps unless absolutely necessary.\n"
            "- Order steps so later steps can consume earlier outputs.\n"
            "- Set use_prior_output=true when a step needs previous results.\n"
            f"- Use at most {MAX_PLAN_STEPS} steps.\n\n"
            + (memory_context + "\n\n" if memory_context else "")
            + "Respond with STRICT JSON:\n"
            '{"plan": [{"agent": str, "task": str, "use_prior_output": bool}, ...]}'
        ))
        user = HumanMessage(content=goal)

        messages_to_pass = [system] + state.get("messages", []) + [user]
        plan: list[PlanStep] = []
        try:
            raw = (await llm.ainvoke(messages_to_pass)).content
            data = json.loads(re.search(r"\{.*\}", raw, re.DOTALL).group(0))
            for item in data.get("plan", [])[:MAX_PLAN_STEPS]:
                agent = item.get("agent")
                if agent in sub_agents:
                    plan.append(
                        PlanStep(
                            agent=agent,
                            task=str(item.get("task", "")),
                            use_prior_output=bool(item.get("use_prior_output", True)),
                        )
                    )
        except Exception as exc:  # noqa: BLE001 — fall back to single step
            logger.warning("Planner parse failed (%s); using single-step fallback.", exc)

        if not plan:
            # Degenerate but safe: hand the whole goal to the first agent.
            plan = [PlanStep(agent=agent_names[0], task=goal, use_prior_output=False)]

        logger.info("Plan built with %d step(s).", len(plan))
        return {
            "plan": plan,
            "cursor": 0,
            "scratchpad": [],
            "memory_context": memory_context,
            "messages": [AIMessage(content=f"[supervisor] Planned {len(plan)} step(s).")],
        }

    # -- dispatch / execute one step ----------------------------------------

    async def dispatch_node(state: SupervisorState) -> dict:
        plan = state["plan"]
        cursor = state["cursor"]
        step = plan[cursor]

        # Cross-pollination: fold prior outputs into this step's context.
        # TRUNCATION: Limit each past step output to 15000 characters (~3500 tokens) to prevent TPM token limit explosion
        context = ""
        if step.use_prior_output and state["scratchpad"]:
            truncated_pad = [out[:15000] + "\n...[TRUNCATED TO PREVENT CONTEXT OVERFLOW]" if len(out) > 15000 else out for out in state["scratchpad"]]
            context = "OUTPUT FROM PREVIOUS STEPS:\n" + "\n---\n".join(truncated_pad)

        agent = sub_agents[step.agent]
        try:
            import asyncio
            # Enforce a 4-minute maximum execution time per sub-agent to prevent network/LLM lockups
            result = await asyncio.wait_for(agent(step.task, context), timeout=240.0)
            step.output = result if isinstance(result, str) else json.dumps(result, default=str)
            step.status = "done"
        except Exception as exc:  # noqa: BLE001 — a failed step never crashes the OS
            import traceback
            logger.error(f"Agent '{step.agent}' crashed!\n{traceback.format_exc()}")
            step.output = f"ERROR: sub-agent '{step.agent}' failed: {exc}"
            step.status = "failed"

        logger.info("Step %d/%d (%s) -> %s", cursor + 1, len(plan), step.agent, step.status)
        return {
            "plan": plan,
            "cursor": cursor + 1,
            "scratchpad": state["scratchpad"] + [f"[{step.agent}] {step.output}"],
            "messages": [
                AIMessage(content=f"[{step.agent}] step {cursor + 1} {step.status}.")
            ],
        }

    # -- synthesize ---------------------------------------------------------

    async def synthesize_node(state: SupervisorState) -> dict:
        system = SystemMessage(content=(
            "You are the AuraOS supervisor finalising a multi-step task. Using the "
            "goal and the outputs of every step, write a single cohesive answer for "
            "the user. Be concrete and cite what each step accomplished.\n\n"
            "If the user's task was retrieving data or querying information, format the data cleanly using a ```ui JSON block using the UI primitives."
        ))
        
        # TRUNCATION: Limit each past step output to 15000 characters (~3500 tokens) to prevent TPM token limit explosion
        truncated_pad = [out[:15000] + "\n...[TRUNCATED TO PREVENT CONTEXT OVERFLOW]" if len(out) > 15000 else out for out in state["scratchpad"]]
        transcript = "\n\n".join(truncated_pad)
        
        user_prompt = (
            f"GOAL:\n{state['goal']}\n\n"
            f"STEP OUTPUTS:\n{transcript}"
        )
        user = HumanMessage(content=user_prompt)
        try:
            final = (await llm.ainvoke([system, user])).content
        except Exception as exc:  # noqa: BLE001
            final = "Task completed with the following step outputs:\n\n" + transcript
            logger.warning("Synthesis failed (%s); returning raw transcript.", exc)

        return {"final": final, "messages": [AIMessage(content=final)]}

    # -- routing ------------------------------------------------------------

    def route_after_dispatch(state: SupervisorState) -> Literal["dispatch", "synthesize"]:
        return "dispatch" if state["cursor"] < len(state["plan"]) else "synthesize"

    # -- assemble -----------------------------------------------------------

    graph = StateGraph(SupervisorState)
    graph.add_node("plan", plan_node)
    graph.add_node("dispatch", dispatch_node)
    graph.add_node("synthesize", synthesize_node)

    graph.set_entry_point("plan")
    graph.add_edge("plan", "dispatch")
    graph.add_conditional_edges("dispatch", route_after_dispatch)
    graph.add_edge("synthesize", END)

    return graph.compile(checkpointer=checkpointer)


__all__ = ["build_supervisor_graph", "PlanStep", "SupervisorState", "SubAgent"]
