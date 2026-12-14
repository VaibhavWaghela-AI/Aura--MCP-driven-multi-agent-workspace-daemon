# Aura (AuraOS): MCP-Driven Multi-Agent Workspace Daemon

A desktop AI assistant that plans and carries out multi-step tasks on your computer. A LangGraph supervisor splits a goal into steps and hands them to specialist agents (SysAdmin, Coding, Web), which act through Model Context Protocol (MCP) tools. Risky actions wait for your approval.

## What it does

- **Multi-agent orchestration:** a LangGraph supervisor turns a goal into a plan and routes each step to the right sub-agent.
- **MCP tools with human approval:** an MCP client manager connects tools over stdio and HTTP: files, CLI, browser, GitHub, Google APIs, Telegram, WhatsApp, n8n and more. High-risk operations need explicit approval before they run.
- **Self-healing execution:** when a CLI command fails, its stderr goes back to the LLM, which diagnoses the error and retries with a fix.
- **Memory:** ChromaDB (vector search) and SQLite store past preferences, code patterns and workflows.
- **Live UI:** a Node.js gateway streams the agents' reasoning and tool logs to a React desktop app over WebSockets.
- **Background daemon:** scheduled jobs let Aura act proactively, for example sending a daily briefing.

## Architecture

```
React desktop UI (Vite, Electron)
        │  WebSocket
Node.js API gateway (Express)
        │  HTTP / NDJSON stream
Python orchestrator (FastAPI + LangGraph)
        ├── supervisor → SysAdmin / Coding / Web agents
        ├── self-healing loop, loop breaker guardrails
        ├── memory: ChromaDB + SQLite
        └── MCP client manager → MCP servers (stdio / HTTP)
```

## Repository layout

| Path | Contents |
| --- | --- |
| `AuraOS/apps/desktop-ui` | React + Vite desktop app (Electron shell) |
| `AuraOS/apps/api-gateway` | Node.js WebSocket gateway |
| `AuraOS/packages/orchestrator` | FastAPI server, LangGraph supervisor and agents (SysAdmin, Web Operator), self-healing graph, guardrails, proactive daemon |
| `AuraOS/packages/auraos` | Orchestrator modules: supervisor, self-healing graph, memory, LLM factory, plugins |
| `AuraOS/packages/mcp_system` | MCP client manager, MCP server and tool set |
| `AuraOS/JARVIS_ROADMAP.md` | Roadmap |
| `*.docx` | Project proposal, backend documentation, implementation plan |

## Run it

Requirements: Node.js 18+, Python 3.10+.

```bash
git clone https://github.com/VaibhavWaghela-AI/Aura--MCP-driven-multi-agent-workspace-daemon.git
cd Aura--MCP-driven-multi-agent-workspace-daemon/AuraOS
cp .env.example .env                       # add your LLM API key
cp apps/api-gateway/.env.example apps/api-gateway/.env
cp mcp_servers.example.json mcp_servers.json   # add tokens for the tools you use
```

Set `LLM_PROVIDER=mock` in `.env` to run the full graph and tools without spending API credits. Copy `AuraOS/packages/orchestrator/settings.example.json` to `settings.json` and add your key, then start the orchestrator with `python server_v2.py` from that folder. The full step-by-step guide for all three services is in [AuraOS/SETUP.md](AuraOS/SETUP.md).

## Tech stack

Python · LangGraph · LangChain · FastAPI · Model Context Protocol · ChromaDB · SQLite · Node.js · Express · WebSockets · React · Vite · Electron · Groq / Gemini
