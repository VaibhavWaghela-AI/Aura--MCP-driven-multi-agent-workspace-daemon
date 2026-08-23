/**
 * AuraOS — Chat Route
 * POST /api/chat
 *
 * This is the primary endpoint. The frontend sends a natural-language prompt,
 * we generate a task_id, forward it to the Python orchestrator, and return
 * the result. Also broadcasts the event via WebSocket for real-time UI updates.
 *
 * Streaming upgrade: the orchestrator now returns an NDJSON stream. Each JSON
 * line is broadcast over WebSocket as it arrives, so the React dashboard can
 * render tool calls, approvals, and intermediate results in real-time. The
 * HTTP response is still a single JSON object sent once the stream completes.
 */

const express = require("express");
const { v4: uuidv4 } = require("uuid");
const { streamFromOrchestrator } = require("../middleware/orchestrator");
const { broadcast } = require("../ws/stream");

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || "http://127.0.0.1:8000";

const router = express.Router();

/**
 * POST /api/chat
 * Body: { "prompt": "What is my CPU usage?" }
 * Returns: { task_id, status, response, error, timestamp }
 */
router.post("/chat", async (req, res, next) => {
  try {
    const { prompt, persona = 'default', threadId } = req.body;

    // ── Validate ────────────────────────────────────────────────────────────
    if (!prompt || typeof prompt !== "string" || prompt.trim().length === 0) {
      return res.status(400).json({
        error: "Missing or empty 'prompt' field in request body.",
        example: { prompt: "What files are on my Desktop?" },
      });
    }

    if (prompt.length > 5000) {
      return res.status(400).json({
        error: "Prompt too long. Maximum 5000 characters.",
      });
    }

    // ── Generate task ID ────────────────────────────────────────────────────
    const taskId = threadId || `task_${uuidv4().slice(0, 8)}`;
    const timestamp = new Date().toISOString();

    console.log(`[CHAT] New task: ${taskId} — "${prompt.slice(0, 80)}..."`);

    // ── Broadcast: task started ─────────────────────────────────────────────
    const wss = req.app.get("wss");
    broadcast(wss, {
      event: "task_started",
      task_id: taskId,
      prompt: prompt.slice(0, 200),
      timestamp,
    });

    // ── Stream from orchestrator ────────────────────────────────────────────
    let finalResponse = null;
    let finalStatus = "completed";
    let finalError = null;

    try {
      const stream = await streamFromOrchestrator(taskId, prompt.trim(), persona);

      // Read NDJSON stream line-by-line.
      // Chunks from the network can split mid-line, so we buffer partial lines.
      const reader = stream.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        // Last element may be an incomplete line — keep it in the buffer
        buffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.length === 0) continue;

          let parsed;
          try {
            parsed = JSON.parse(trimmed);
          } catch {
            console.warn(`[CHAT] Skipping non-JSON line: ${trimmed.slice(0, 100)}`);
            continue;
          }

          // Broadcast every event to WebSocket clients
          broadcast(wss, { ...parsed, task_id: taskId });

          // Capture the final result from the stream
          if (parsed.event === "task_complete") {
            finalResponse = parsed.response || null;
            finalStatus = "completed";
          } else if (parsed.event === "task_error") {
            finalError = parsed.error || "Unknown error from orchestrator stream.";
            finalStatus = "error";
          }
        }
      }

      // Handle any remaining content in the buffer after stream ends
      if (buffer.trim().length > 0) {
        try {
          const parsed = JSON.parse(buffer.trim());
          broadcast(wss, { ...parsed, task_id: taskId });

          if (parsed.event === "task_complete") {
            finalResponse = parsed.response || null;
            finalStatus = "completed";
          } else if (parsed.event === "task_error") {
            finalError = parsed.error || "Unknown error from orchestrator stream.";
            finalStatus = "error";
          }
        } catch {
          console.warn(`[CHAT] Skipping trailing non-JSON: ${buffer.trim().slice(0, 100)}`);
        }
      }

      // Clean up the stream timeout if one was attached
      if (stream._streamTimeout) {
        clearTimeout(stream._streamTimeout);
      }
    } catch (streamErr) {
      console.error(`[CHAT] Stream error for ${taskId}: ${streamErr.message}`);
      finalStatus = "error";
      finalError = streamErr.message;

      broadcast(wss, {
        event: "task_error",
        task_id: taskId,
        error: streamErr.message,
        timestamp: new Date().toISOString(),
      });
    }

    // ── Respond ─────────────────────────────────────────────────────────────
    const statusCode = finalStatus === "error" ? 502 : 200;
    return res.status(statusCode).json({
      task_id: taskId,
      status: finalStatus,
      response: finalResponse,
      error: finalError,
      timestamp,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/chat/cancel/:taskId
 * Marks the specified task for cancellation in the Python orchestrator.
 */
router.post("/chat/cancel/:taskId", async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const url = `${ORCHESTRATOR_URL}/cancel/${taskId}`;
    console.log(`[CHAT] Requesting cancellation of task: ${taskId} via ${url}`);

    const response = await fetch(url, { method: "POST" });
    if (!response.ok) {
      throw new Error(`Orchestrator cancel request failed with status: ${response.status}`);
    }

    const data = await response.json();
    return res.json(data);
  } catch (err) {
    console.error(`[CHAT] Cancel error for ${req.params.taskId}: ${err.message}`);
    next(err);
  }
});

module.exports = router;
