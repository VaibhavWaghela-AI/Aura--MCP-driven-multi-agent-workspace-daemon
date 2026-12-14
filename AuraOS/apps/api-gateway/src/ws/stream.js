const WebSocket = require("ws");
const { forwardApproval, streamApproval } = require("../middleware/orchestrator");

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || "http://127.0.0.1:8000";

/**
 * Set up WebSocket connection handling.
 * @param {import('ws').WebSocketServer} wss
 */
function setupWebSocket(wss) {
  // Connect to orchestrator's global event stream and relay to desktop clients
  connectToOrchestratorEvents(wss);

  wss.on("connection", (ws, req) => {
    const clientIp = req.socket.remoteAddress;
    console.log(`[WS] Client connected (${clientIp}). Total: ${wss.clients.size}`);

    // Send a welcome message
    ws.send(
      JSON.stringify({
        event: "connected",
        message: "Connected to AuraOS real-time event stream.",
        timestamp: new Date().toISOString(),
      })
    );

    // Handle incoming messages from the client
    ws.on("message", async (data) => {
      let msg;
      try {
        msg = JSON.parse(data.toString());
        console.log(`[WS] Received: ${JSON.stringify(msg).slice(0, 100)}`);
      } catch {
        // Ignore malformed messages
        return;
      }

      // ── Handle tool approval / denial ───────────────────────────────────
      if (msg.type === "approve_tool") {
        const { task_id: taskId, action } = msg;

        if (!taskId || !action || !["approve", "deny"].includes(action)) {
          ws.send(
            JSON.stringify({
              event: "error",
              message:
                "Invalid approve_tool message. Expected { type: \"approve_tool\", task_id: string, action: \"approve\"|\"deny\" }.",
            })
          );
          return;
        }

        try {
          // Use the streaming approval endpoint to get real-time events
          const stream = await streamApproval(taskId, action);

          const reader = stream.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop(); // Keep incomplete line in buffer

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              try {
                const parsed = JSON.parse(trimmed);
                broadcast(wss, { ...parsed, task_id: taskId });
              } catch {
                // Skip malformed lines
              }
            }
          }

          // Process any remaining buffer
          if (buffer.trim()) {
            try {
              const parsed = JSON.parse(buffer.trim());
              broadcast(wss, { ...parsed, task_id: taskId });
            } catch {
              // Skip
            }
          }

          // Clean up timeout
          if (stream._streamTimeout) {
            clearTimeout(stream._streamTimeout);
          }
        } catch (err) {
          console.error(`[WS] Approval stream error for ${taskId}: ${err.message}`);
          // Send error back to the client and also broadcast task_error
          broadcast(wss, {
            event: "task_error",
            task_id: taskId,
            error: `Failed to ${action} task: ${err.message}`,
            timestamp: new Date().toISOString(),
          });
        }
      }
    });

    ws.on("close", () => {
      console.log(`[WS] Client disconnected. Total: ${wss.clients.size}`);
    });

    ws.on("error", (err) => {
      console.error(`[WS] Error: ${err.message}`);
    });
  });
}

// ── Orchestrator Global Event Relay ──────────────────────────────────────────

/**
 * Connect to the orchestrator's /ws/events WebSocket endpoint and relay
 * all events to the desktop UI clients. Includes auto-reconnect with
 * exponential backoff.
 * @param {import('ws').WebSocketServer} wss
 */
function connectToOrchestratorEvents(wss) {
  const wsUrl = ORCHESTRATOR_URL.replace(/^http/, "ws") + "/ws/events";
  let retryDelay = 1000; // Start with 1s, max 30s
  const MAX_RETRY_DELAY = 30000;

  function connect() {
    console.log(`[WS-RELAY] Connecting to orchestrator at ${wsUrl}...`);
    const upstream = new WebSocket(wsUrl);

    upstream.on("open", () => {
      console.log("[WS-RELAY] ✅ Connected to orchestrator global event stream.");
      retryDelay = 1000; // Reset backoff on successful connection
    });

    upstream.on("message", (data) => {
      // Each message is an NDJSON line from the orchestrator
      const raw = data.toString().trim();
      if (!raw) return;

      try {
        const parsed = JSON.parse(raw);
        // Add a source marker so the frontend knows this came via the relay
        parsed._source = "orchestrator_relay";
        broadcast(wss, parsed);
      } catch {
        // Skip malformed messages
      }
    });

    upstream.on("close", () => {
      console.log(`[WS-RELAY] Disconnected from orchestrator. Retrying in ${retryDelay / 1000}s...`);
      setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY);
    });

    upstream.on("error", (err) => {
      // Suppress ECONNREFUSED noise during startup — orchestrator may not be up yet
      if (err.code !== "ECONNREFUSED") {
        console.error(`[WS-RELAY] Error: ${err.message}`);
      }
      // 'close' event will fire next and handle reconnect
    });
  }

  connect();
}

/**
 * Broadcast a JSON event to ALL connected WebSocket clients.
 * @param {import('ws').WebSocketServer} wss
 * @param {object} payload - Event data to broadcast
 */
function broadcast(wss, payload) {
  if (!wss) return;

  const data = JSON.stringify(payload);
  let sent = 0;

  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      // WebSocket.OPEN
      client.send(data);
      sent++;
    }
  });

  if (sent > 0) {
    console.log(`[WS] Broadcasted '${payload.event}' to ${sent} client(s).`);
  }
}

module.exports = { setupWebSocket, broadcast, connectToOrchestratorEvents };

