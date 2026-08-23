/**
 * AuraOS — API Gateway (Express)
 * ================================
 * Tier 3 bridge: sits between the React frontend and the Python LangGraph orchestrator.
 *
 * Architecture:
 *   React UI (port 5173/1420)  →  Express Gateway (port 3000)  →  FastAPI Orchestrator (port 8000)
 *
 * This server:
 *   1. Accepts user prompts via REST (POST /api/chat)
 *   2. Forwards them to the Python orchestrator via HTTP
 *   3. Broadcasts real-time updates via WebSocket (/ws)
 *   4. Manages task lifecycle (create, track, approve/deny)
 */

const express = require("express");
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");
const { WebSocketServer } = require("ws");
const http = require("http");

require("dotenv").config();

const chatRouter = require("./routes/chat");
const tasksRouter = require("./routes/tasks");
const systemRouter = require("./routes/system");
const githubRouter = require("./routes/github");
const { setupWebSocket } = require("./ws/stream");
const { errorHandler, notFoundHandler } = require("./middleware/errors");

// ── Config ────────────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || "3000", 10);
const CORS_ORIGINS = (process.env.CORS_ORIGINS || "http://localhost:5173,http://localhost:1420")
  .split(",")
  .map((s) => s.trim());

// ── Express app ───────────────────────────────────────────────────────────────
const app = express();

// Middleware
app.use(cors({ origin: CORS_ORIGINS, credentials: true }));
app.use(express.json({ limit: "1mb" }));

// Request logging (dev only)
app.use((req, _res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "auraos-api-gateway",
    timestamp: new Date().toISOString(),
    orchestrator_url: process.env.ORCHESTRATOR_URL || "http://127.0.0.1:8000",
  });
});

app.use("/api", chatRouter);
app.use("/api", tasksRouter);
app.use("/api/system", systemRouter);
app.use("/api/github", githubRouter);

// ── Error handling ────────────────────────────────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

// ── HTTP + WebSocket server ───────────────────────────────────────────────────
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });
setupWebSocket(wss);

// Make wss accessible to route handlers for broadcasting
app.set("wss", wss);

// ── Connect to Orchestrator's global event stream ────────────────────────────
// This relays Telegram/Heartbeat task events to the Desktop UI
const WsClient = require("ws");
const { broadcast } = require("./ws/stream");
const ORCH_WS_URL = (process.env.ORCHESTRATOR_URL || "http://127.0.0.1:8000").replace("http", "ws") + "/ws/events";

function connectToOrchestrator() {
  try {
    const orchWs = new WsClient(ORCH_WS_URL);

    orchWs.on("open", () => {
      console.log(`[ORCH-RELAY] Connected to orchestrator event stream: ${ORCH_WS_URL}`);
    });

    orchWs.on("message", (data) => {
      try {
        const event = JSON.parse(data.toString());
        // Only relay events for non-desktop tasks (Telegram tg_ / heartbeat)
        if (event.task_id && (event.task_id.startsWith("tg_") || event.task_id.startsWith("heartbeat"))) {
          broadcast(wss, event);
        }
      } catch {
        // Ignore malformed messages
      }
    });

    orchWs.on("close", () => {
      console.log("[ORCH-RELAY] Disconnected from orchestrator. Reconnecting in 5s...");
      setTimeout(connectToOrchestrator, 5000);
    });

    orchWs.on("error", (err) => {
      console.log(`[ORCH-RELAY] Connection error: ${err.message}. Retrying in 5s...`);
      orchWs.close();
    });
  } catch (err) {
    console.log(`[ORCH-RELAY] Failed to connect: ${err.message}. Retrying in 5s...`);
    setTimeout(connectToOrchestrator, 5000);
  }
}

// Start the orchestrator relay with a small delay to let servers boot
setTimeout(connectToOrchestrator, 3000);

// ── Start ─────────────────────────────────────────────────────────────────────
server.listen(PORT, "127.0.0.1", () => {
  console.log("");
  console.log("╔══════════════════════════════════════════════╗");
  console.log("║       AuraOS API Gateway — Running           ║");
  console.log("╠══════════════════════════════════════════════╣");
  console.log(`║  REST API:    http://127.0.0.1:${PORT}          ║`);
  console.log(`║  WebSocket:   ws://127.0.0.1:${PORT}/ws          ║`);
  console.log(`║  Orchestrator: ${process.env.ORCHESTRATOR_URL || "http://127.0.0.1:8000"}  ║`);
  console.log("╚══════════════════════════════════════════════╝");
  console.log("");
});

module.exports = { app, server };
