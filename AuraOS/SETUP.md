# AuraOS: Setup & Installation Guide

Welcome to AuraOS! This guide will walk you through the process of setting up the multi-agent AI operating system on your local machine. 

AuraOS is a 3-tier architecture consisting of a **React Frontend**, a **Node.js WebSocket API Gateway**, and a **Python FastAPI Orchestrator**. You will need to run all three concurrently for the system to work.

---

## 📋 Prerequisites
Before you begin, ensure you have the following installed on your system:
- **Node.js** (v18 or higher)
- **Python** (v3.10 or higher)
- **Git**

---

## 🛠 Step 1: Clone the Repository
Clone the repository and navigate into the root directory:
```bash
git clone https://github.com/your-username/AuraOS.git
cd AuraOS
```

---

## ⚙️ Step 2: Configure Environment Variables
AuraOS requires API keys to function. Since sensitive files are `.gitignore`d, you need to create your own configuration files by copying the provided templates.

1. **Create the Python Orchestrator Config:**
   Navigate to `packages/orchestrator/` and copy the template:
   ```bash
   cp settings.example.json settings.json
   ```
   Open `settings.json` and insert your API keys (e.g., `YOUR_GEMINI_API_KEY_HERE`).

2. **Create the Node.js API Gateway Config:**
   Navigate to `apps/api-gateway/` and copy the template:
   ```bash
   cp .env.example .env
   ```

3. **Configure MCP Integrations:**
   In the root directory, copy the MCP server template:
   ```bash
   cp mcp_servers.example.json mcp_servers.json
   ```
   Open `mcp_servers.json` and insert your auth tokens (e.g., Slack Tokens, GitLab Tokens, Postgres passwords).

---

## 🚀 Step 3: Start the Backend (Python Orchestrator)
This is the "Brain" of AuraOS, housing the LangGraph multi-agent system and ChromaDB memory.

1. Open a terminal and navigate to the orchestrator:
   ```bash
   cd packages/orchestrator
   ```
2. Create and activate a Python virtual environment:
   - **Windows:** `python -m venv .venv && .\.venv\Scripts\activate`
   - **Mac/Linux:** `python3 -m venv .venv && source .venv/bin/activate`
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the FastAPI server (typically runs on port 8000):
   ```bash
   python main.py
   # Or uvicorn main:app --reload depending on your setup
   ```

---

## 🌉 Step 4: Start the API Gateway (Node.js)
This is the real-time WebSocket bridge between the UI and the Python Brain.

1. Open a **second** terminal and navigate to the gateway:
   ```bash
   cd apps/api-gateway
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server (runs on port 3000):
   ```bash
   npm run dev
   # Or node src/server.js
   ```

---

## 💻 Step 5: Start the Frontend UI (React)
This is the glassmorphism dashboard you interact with.

1. Open a **third** terminal and navigate to the desktop UI:
   ```bash
   cd apps/desktop-ui
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
4. Open your browser to the local address provided (e.g., `http://localhost:5173`).

---

## ✅ Verification
Once all three terminals are running:
1. Type a prompt in the React UI (e.g., "Hello, who are you?").
2. You should see the request hit the Node.js Gateway.
3. The Node.js Gateway will forward it to the Python Orchestrator.
4. The response will stream back via WebSockets to your UI in real-time!

If you want to contribute to the **JARVIS Omnipresence Vision**, please read the `JARVIS_ROADMAP.md` file in the root directory.
