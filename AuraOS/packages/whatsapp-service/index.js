const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server: SocketIOServer } = require("socket.io");
const { Client, LocalAuth } = require("whatsapp-web.js");
const QRCode = require("qrcode");
const path = require("path");

// ── Config ──────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3006;
const ORCHESTRATOR_URL =
  process.env.ORCHESTRATOR_URL || "http://localhost:8000/whatsapp-incoming";

// ── Express + Socket.io ─────────────────────────────────────────────────────
const app = express();
app.use(express.json());
app.use(
  cors({
    origin: [
      /localhost/,
      /127\.0\.0\.1/,
    ],
    credentials: true,
  })
);

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: [/localhost/, /127\.0\.0\.1/],
    credentials: true,
  },
});

// ── WhatsApp Client ─────────────────────────────────────────────────────────
let connectionStatus = "initializing"; // initializing | qr | authenticated | ready | disconnected

const client = new Client({
  authStrategy: new LocalAuth({
    dataPath: path.join(__dirname, ".wwebjs_auth"),
  }),
  puppeteer: {
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  },
  webVersionCache: {
    type: "remote",
    remotePath: "https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2412.54.html",
  },
});

// ── WhatsApp Lifecycle Events ───────────────────────────────────────────────

client.on("qr", async (qr) => {
  connectionStatus = "qr";
  console.log("[WhatsApp] QR code received. Scan with your phone.");
  try {
    const qrDataUrl = await QRCode.toDataURL(qr);
    io.emit("wa_qr", { qr, qrDataUrl });
  } catch (err) {
    console.error("[WhatsApp] Failed to generate QR data URL:", err.message);
    io.emit("wa_qr", { qr, qrDataUrl: null });
  }
});

client.on("authenticated", () => {
  connectionStatus = "authenticated";
  console.log("[WhatsApp] Authenticated successfully.");
  io.emit("wa_authenticated", { timestamp: Date.now() });
});

client.on("auth_failure", (msg) => {
  connectionStatus = "disconnected";
  console.error("[WhatsApp] Authentication failure:", msg);
  io.emit("wa_disconnected", { reason: "auth_failure", detail: msg });
});

client.on("ready", () => {
  connectionStatus = "ready";
  const info = client.info;
  console.log("[WhatsApp] Client is ready!");
  console.log(`[WhatsApp] Connected as ${info?.pushname} (${info?.wid?.user})`);
  io.emit("wa_ready", {
    pushname: info?.pushname,
    wid: info?.wid?.user,
    platform: info?.platform,
    timestamp: Date.now(),
  });
});

client.on("disconnected", (reason) => {
  connectionStatus = "disconnected";
  console.log("[WhatsApp] Client disconnected:", reason);
  io.emit("wa_disconnected", { reason, timestamp: Date.now() });
});

// ── Incoming Messages ───────────────────────────────────────────────────────

client.on("message_create", async (msg) => {
  try {
    const payload = {
      from: msg.from,
      to: msg.to,
      body: msg.body,
      timestamp: msg.timestamp,
      chatId: msg.fromMe ? msg.to : msg.from,
      senderName: msg.fromMe ? "You" : (msg._data?.notifyName || msg.from),
      isGroup: (msg.from || "").includes("@g.us") || (msg.to || "").includes("@g.us"),
      fromMe: msg.fromMe,
      id: msg.id?._serialized || `${Date.now()}`,
    };

    console.log(
      `[WhatsApp] ${msg.fromMe ? "Sent" : "Received"} message ${msg.fromMe ? "to" : "from"} ${payload.senderName}: ${(payload.body || "").substring(0, 80)}`
    );

    io.emit("wa_message", payload);

    // Only forward incoming messages to orchestrator
    if (!msg.fromMe) {
      forwardToOrchestrator(payload);
    }
  } catch (err) {
    console.error("[WhatsApp] Error processing message:", err.message);
  }
});

/**
 * Forward an incoming WhatsApp message to the Python orchestrator.
 * Fire-and-forget — we log errors but never block on the result.
 */
async function forwardToOrchestrator(payload) {
  try {
    const res = await fetch(ORCHESTRATOR_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.warn(
        `[Orchestrator] Forward returned ${res.status}: ${res.statusText}`
      );
    }
  } catch (err) {
    console.warn(
      `[Orchestrator] Failed to forward message (orchestrator may be offline): ${err.message}`
    );
  }
}

// ── REST Endpoints ──────────────────────────────────────────────────────────

/** GET /status — connection status */
app.get("/status", (_req, res) => {
  const info = connectionStatus === "ready" ? client.info : null;
  res.json({
    status: connectionStatus,
    phone: info
      ? { pushname: info.pushname, wid: info.wid?.user, platform: info.platform }
      : null,
  });
});

/** GET /chats — list of chats with last message */
app.get("/chats", async (_req, res) => {
  if (connectionStatus !== "ready") {
    return res.status(503).json({
      error: "WhatsApp client is not ready",
      status: connectionStatus,
    });
  }

  try {
    const chats = await client.getChats();
    const chatList = chats.map((chat) => ({
      id: chat.id._serialized,
      name: chat.name,
      isGroup: chat.isGroup,
      unreadCount: chat.unreadCount,
      lastMessage: chat.lastMessage
        ? {
            body: chat.lastMessage.body,
            timestamp: chat.lastMessage.timestamp,
            fromMe: chat.lastMessage.fromMe,
          }
        : null,
      timestamp: chat.timestamp,
    }));

    res.json({ chats: chatList });
  } catch (err) {
    console.error("[REST] Error fetching chats:", err.message);
    res.status(500).json({ error: "Failed to fetch chats" });
  }
});

/** GET /chats/:chatId/messages — last 50 messages for a chat */
app.get("/chats/:chatId/messages", async (req, res) => {
  if (connectionStatus !== "ready") {
    return res.status(503).json({
      error: "WhatsApp client is not ready",
      status: connectionStatus,
    });
  }

  try {
    const chat = await client.getChatById(req.params.chatId);
    const messages = await chat.fetchMessages({ limit: 50 });

    const messageList = messages.map((msg) => ({
      id: msg.id._serialized,
      body: msg.body,
      from: msg.from,
      to: msg.to,
      timestamp: msg.timestamp,
      fromMe: msg.fromMe,
      hasMedia: msg.hasMedia,
      type: msg.type,
    }));

    res.json({ chatId: req.params.chatId, messages: messageList });
  } catch (err) {
    console.error("[REST] Error fetching messages:", err.message);
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

/** POST /send — send a message to a chat */
app.post("/send", async (req, res) => {
  if (connectionStatus !== "ready") {
    return res.status(503).json({
      error: "WhatsApp client is not ready",
      status: connectionStatus,
    });
  }

  const { chatId, message } = req.body;

  if (!chatId || !message) {
    return res.status(400).json({ error: "chatId and message are required" });
  }

  try {
    const sentMsg = await client.sendMessage(chatId, message);
    console.log(`[WhatsApp] Message sent to ${chatId}: ${message.substring(0, 80)}`);
    res.json({
      success: true,
      messageId: sentMsg.id._serialized,
      timestamp: sentMsg.timestamp,
    });
  } catch (err) {
    console.error("[REST] Error sending message:", err.message);
    res.status(500).json({ error: "Failed to send message" });
  }
});

// ── Socket.io Connection ────────────────────────────────────────────────────
io.on("connection", (socket) => {
  console.log(`[Socket.io] Client connected: ${socket.id}`);

  // Send current status immediately on connect
  socket.emit("wa_status", { status: connectionStatus });

  socket.on("disconnect", () => {
    console.log(`[Socket.io] Client disconnected: ${socket.id}`);
  });
});

// ── Start ───────────────────────────────────────────────────────────────────

server.listen(PORT, () => {
  console.log(`[WhatsApp Service] HTTP + WebSocket server listening on port ${PORT}`);
  console.log(`[WhatsApp Service] Initializing WhatsApp client...`);
  client.initialize().catch((err) => {
    console.error("[WhatsApp] Failed to initialize client:", err.message);
    connectionStatus = "disconnected";
  });
});

// ── Graceful Shutdown ───────────────────────────────────────────────────────
async function shutdown(signal) {
  console.log(`\n[WhatsApp Service] ${signal} received. Shutting down gracefully...`);
  try {
    await client.destroy();
    console.log("[WhatsApp] Client destroyed.");
  } catch (err) {
    console.warn("[WhatsApp] Error destroying client:", err.message);
  }
  server.close(() => {
    console.log("[WhatsApp Service] HTTP server closed.");
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
