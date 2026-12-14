<div align="center">
  <h1>🌌 AuraOS</h1>
  <p><b>An Autonomous, MCP-Driven Multi-Agent Workspace Daemon</b></p>
  <img src="https://img.shields.io/badge/Status-Active-success.svg" alt="Status">
  <img src="https://img.shields.io/badge/Architecture-LangGraph-blue.svg" alt="LangGraph">
  <img src="https://img.shields.io/badge/Protocol-MCP-orange.svg" alt="MCP">
  <img src="https://img.shields.io/badge/Frontend-React%20%7C%20Tailwind-61DAFB.svg" alt="React">
</div>

<br/>

AuraOS is a proactive, continuous-context AI operating system. Built on a 3-tier architecture, it leverages **LangGraph** for multi-agent orchestration, **WebSockets** for real-time UI streaming, and the **Model Context Protocol (MCP)** to seamlessly integrate with your local file system, databases, and external web services.

---

## ✨ Core Features

| Feature | Description |
| :--- | :--- |
| 🧠 **Multi-Agent Orchestration** | LangGraph-based supervisor agent autonomously decomposes complex goals into execution plans, routing them to specialized sub-agents. |
| 🛡️ **Zero-Trust MCP Integration** | Connects to external APIs (Slack, PostgreSQL, n8n) with a strict Human-in-the-Loop (HitL) cryptographic approval gate for high-risk operations. |
| ⚡ **Zero-Latency Streaming Bridge** | Node.js Gateway multiplexes HTTP NDJSON and WebSockets to push live reasoning and execution logs directly to a Glassmorphism React UI. |
| 🛠️ **Self-Healing Execution** | Intercepts `stderr` from OS commands, autonomously diagnoses failure points, and dynamically self-corrects without human intervention. |
| 💾 **Unified Vector Memory** | Employs ChromaDB (RAG) and SQLite to persist and recall previous preferences, code patterns, and workflows. |

---

## 🏗️ Architecture Stack

*   **Frontend:** React.js, Tailwind CSS, Vite.
*   **Gateway:** Node.js, Express, WebSockets.
*   **Orchestrator:** Python, FastAPI, LangGraph, Gemini/Nemotron.
*   **Memory:** ChromaDB, SQLite.

---

## 🚀 Quick Setup

AuraOS requires running three concurrent servers. 

1. **Clone & Configure:**
   ```bash
   git clone https://github.com/VaIbHaVui-code/Aura--MCP-driven-multi-agent-workspace-daemon.git
   cd Aura--MCP-driven-multi-agent-workspace-daemon
   ```
2. **Setup Secrets:** 
   Copy the provided `.example` files and insert your API keys.
   ```bash
   cp packages/orchestrator/settings.example.json packages/orchestrator/settings.json
   cp apps/api-gateway/.env.example apps/api-gateway/.env
   cp mcp_servers.example.json mcp_servers.json
   ```

For a detailed step-by-step breakdown on starting the Python Orchestrator, the Node.js Gateway, and the React UI, please see our comprehensive [SETUP Guide](SETUP.md).

---

## 🔮 The JARVIS Vision (Roadmap)

We are actively evolving AuraOS from a *reactive* assistant into a *continuous observer*. Future updates include:
1. **The Browser Synapse:** Zero-latency websocket telemetry for monitoring web activities (e.g., LeetCode analysis).
2. **The Optic Nerve:** Tapping into Windows UIAutomation for native OS semantic awareness.
3. **Autonomous Security Core:** AI-in-the-loop validation, strict input sanitization, and ephemeral VSS rollback snapshots.

*Check out `JARVIS_ROADMAP.md` in the root directory for full architectural details.*
