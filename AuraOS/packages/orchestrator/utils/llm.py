"""
AuraOS — LLM Provider Factory
==============================
Supports three modes controlled by LLM_PROVIDER in .env:

  mock   → Zero-cost. Returns deterministic routing decisions.
            Use for all development and MCP tool testing.
            No API key required.

  groq   → Groq free tier. Use llama-3.1-8b-instant for dev,
            llama-3.3-70b-versatile only for final demo.

  openai / anthropic → For production or specific capability needs.

Recommended workflow:
  Dev/testing  → LLM_PROVIDER=mock
  Integration  → LLM_PROVIDER=groq, LLM_MODEL=llama-3.1-8b-instant
  Final demo   → LLM_PROVIDER=groq, LLM_MODEL=llama-3.3-70b-versatile
"""

import os
import json
from dotenv import load_dotenv

# Force reload from .env to override any currently loaded variables
load_dotenv(override=True)


def get_llm():
    """
    Return a configured LangChain LLM based on the LLM_PROVIDER env var.
    Defaults to 'mock' so no tokens are consumed unless explicitly configured.
    """
    provider = os.getenv("LLM_PROVIDER", "mock").lower()
    model    = os.getenv("LLM_MODEL", "llama-3.1-8b-instant")

    if provider == "mock":
        return _MockLLM()

    elif provider == "groq":
        from langchain_groq import ChatGroq
        return ChatGroq(
            model=model,
            api_key=os.getenv("GROQ_API_KEY"),
            temperature=0,
            max_retries=3,
        )

    elif provider == "openai":
        from langchain_openai import ChatOpenAI
        return ChatOpenAI(
            model=model or "gpt-4o",
            api_key=os.getenv("OPENAI_API_KEY"),
            temperature=0,
            max_retries=3,
        )

    elif provider == "anthropic":
        from langchain_anthropic import ChatAnthropic
        return ChatAnthropic(
            model=model or "claude-3-5-sonnet-20241022",
            api_key=os.getenv("ANTHROPIC_API_KEY"),
            temperature=0,
            max_retries=3,
        )

    elif provider == "google":
        from langchain_google_genai import ChatGoogleGenerativeAI
        return ChatGoogleGenerativeAI(
            model=model or "gemini-3.5-flash",
            google_api_key=os.getenv("GEMINI_API_KEY"),
            temperature=0,
            max_retries=3,
        )

    else:
        raise ValueError(
            f"Unknown LLM_PROVIDER: '{provider}'. "
            f"Valid options: mock, groq, openai, anthropic, google"
        )


# ── Mock LLM — Zero token cost ────────────────────────────────────────────────

class _MockToolCall:
    """Mimics a LangChain tool_call dict entry."""
    def __init__(self, name: str, args: dict):
        self.name = name
        self.args = args

    def __getitem__(self, key):
        return {"name": self.name, "args": self.args}[key]


class _MockLLMResponse:
    """Mimics a LangChain AIMessage with optional tool_calls."""
    def __init__(self, content: str, tool_calls: list = None):
        self.content = content
        self.tool_calls = tool_calls or []


class _MockLLM:
    """
    A deterministic, zero-cost drop-in for any LangChain chat model.

    Routing logic:
    - Looks at the last HumanMessage in the messages list.
    - Keyword-matches to decide which agent and tool to call.
    - Returns a valid JSON supervisor decision or a tool call response.

    This lets you test the ENTIRE graph — routing, MCP tool execution,
    the pre-execution hook, and approval flows — without spending a single token.
    """

    def bind_tools(self, tools):
        """Returns self — the mock handles tool selection internally."""
        self._tools = {t.name: t for t in tools} if tools else {}
        return self

    def invoke(self, messages: list) -> _MockLLMResponse:
        """
        Inspect the message history and return a mock routing decision
        or a mock tool call based on keyword matching.
        """
        # Extract the most recent human/instruction text
        text = self._extract_prompt(messages)
        text_lower = text.lower()

        # ── Determine if this is a Supervisor call (expects JSON routing) ──────
        is_supervisor = any(
            "supervisor agent" in str(m.content).lower()
            for m in messages
            if hasattr(m, "content")
        )

        if is_supervisor or not hasattr(self, "_tools"):
            return self._supervisor_response(text_lower)
        else:
            return self._agent_tool_response(text_lower)

    def _supervisor_response(self, text_lower: str) -> _MockLLMResponse:
        """Return a mock Supervisor JSON routing decision."""

        # ── Web tasks ──────────────────────────────────────────────────────────
        if any(kw in text_lower for kw in ["search", "website", "url", "browse", "scrape", "web"]):
            decision = {
                "reasoning": "[MOCK] Task requires web interaction — routing to web_operator.",
                "next_agent": "web_operator",
                "instruction": f"Perform the web task: {text_lower[:80]}",
                "updated_plan": [f"Web task: {text_lower[:60]}"],
            }
        # ── System/file tasks ──────────────────────────────────────────────────
        elif any(kw in text_lower for kw in ["file", "folder", "directory", "cpu", "ram", "disk",
                                               "process", "install", "run", "execute", "delete",
                                               "create", "list", "temp", "gpu", "memory"]):
            decision = {
                "reasoning": "[MOCK] Task requires OS interaction — routing to sys_admin.",
                "next_agent": "sys_admin",
                "instruction": f"Perform the system task: {text_lower[:80]}",
                "updated_plan": [f"System task: {text_lower[:60]}"],
            }
        # ── Task complete (result available in message history) ────────────────
        elif any(kw in text_lower for kw in ["result:", "✅", "[sys-admin]", "[web operator]"]):
            decision = {
                "reasoning": "[MOCK] Previous agent returned a result — task complete.",
                "next_agent": "END",
                "instruction": "Task complete. Result delivered to user.",
                "updated_plan": [],
            }
        # ── Fallback ───────────────────────────────────────────────────────────
        else:
            decision = {
                "reasoning": "[MOCK] Generic task — defaulting to sys_admin.",
                "next_agent": "sys_admin",
                "instruction": f"Handle this task: {text_lower[:80]}",
                "updated_plan": [f"Task: {text_lower[:60]}"],
            }

        return _MockLLMResponse(content=json.dumps(decision))

    def _agent_tool_response(self, text_lower: str) -> _MockLLMResponse:
        """Return a mock tool call selection from the agent."""

        # Map keywords to tool names
        tool_map = [
            (["list", "folder", "directory", "files in"],           "list_directory",  {"path": os.path.expanduser("~/Desktop")}),
            (["read", "content of", "open file"],                   "read_file",        {"path": os.path.expanduser("~/Desktop/README.md")}),
            (["cpu", "ram", "memory", "disk", "gpu", "system info"],"get_system_info",  {}),
            (["temperature", "thermal", "temp", "heat"],             "get_thermal_data", {}),
            (["process", "running", "ps aux", "task list"],          "list_processes",   {"sort_by": "cpu"}),
            (["write", "create file", "save"],                       "write_file",       {"path": "/tmp/auraos_test.txt", "content": "Mock file content"}),
            (["install", "pip", "npm", "package"],                   "install_package",  {"manager": "pip", "package": "requests"}),
            (["run", "execute", "command", "cmd"],                   "execute_cli",      {"command": "echo AuraOS mock CLI execution"}),
            (["delete", "remove", "rm"],                             "delete_path",      {"path": "/tmp/auraos_test.txt"}),
        ]

        for keywords, tool_name, default_args in tool_map:
            if any(kw in text_lower for kw in keywords):
                # Check if this tool exists in the bound tools
                if hasattr(self, "_tools") and tool_name not in self._tools:
                    continue
                return _MockLLMResponse(
                    content=f"[MOCK] Calling {tool_name}",
                    tool_calls=[_MockToolCall(tool_name, default_args)],
                )

        # Fallback — get system info (safe, always works)
        return _MockLLMResponse(
            content="[MOCK] No keyword match — defaulting to get_system_info",
            tool_calls=[_MockToolCall("get_system_info", {})],
        )

    def _extract_prompt(self, messages: list) -> str:
        """Get the most meaningful text from the message list."""
        for msg in reversed(messages):
            content = getattr(msg, "content", "")
            if content and len(content) > 10:
                return content
        return ""
