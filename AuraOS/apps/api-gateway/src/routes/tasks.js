/**
 * AuraOS — Task & Approval Routes
 *
 * GET  /api/tasks/:id          — Check status of a task
 * POST /api/tasks/:id/approve  — Approve a paused HIGH-risk action
 * POST /api/tasks/:id/deny     — Deny a paused HIGH-risk action
 * GET  /api/orchestrator/health — Check if the Python orchestrator is alive
 */

const express = require("express");
const { forwardApproval, checkOrchestratorHealth } = require("../middleware/orchestrator");
const { broadcast } = require("../ws/stream");

const router = express.Router();

// ── In-memory task store (replace with MongoDB when Backend Lead integrates) ─
const taskStore = new Map();

/**
 * Store a task result (called from chat.js or internally).
 * Exported so other modules can record tasks.
 */
function storeTask(taskId, data) {
  taskStore.set(taskId, {
    ...data,
    updated_at: new Date().toISOString(),
  });
}

/**
 * GET /api/tasks/:id
 */
router.get("/tasks/:id", (req, res) => {
  const task = taskStore.get(req.params.id);
  if (!task) {
    return res.status(404).json({ error: `Task '${req.params.id}' not found.` });
  }
  return res.json(task);
});

/**
 * POST /api/tasks/:id/approve
 * Resumes a paused LangGraph execution (HIGH-risk tool was blocked).
 */
router.post("/tasks/:id/approve", async (req, res, next) => {
  try {
    const taskId = req.params.id;
    console.log(`[APPROVAL] ✅ Approving task: ${taskId}`);

    const result = await forwardApproval(taskId, "approve");

    storeTask(taskId, { ...result, approval: "approved" });

    broadcast(req.app.get("wss"), {
      event: "task_approved",
      task_id: taskId,
      timestamp: new Date().toISOString(),
    });

    return res.json({
      task_id: taskId,
      status: "approved",
      response: result.response,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/tasks/:id/deny
 * Denies a paused action — the Supervisor will re-plan.
 */
router.post("/tasks/:id/deny", async (req, res, next) => {
  try {
    const taskId = req.params.id;
    console.log(`[APPROVAL] ❌ Denying task: ${taskId}`);

    const result = await forwardApproval(taskId, "deny");

    storeTask(taskId, { ...result, approval: "denied" });

    broadcast(req.app.get("wss"), {
      event: "task_denied",
      task_id: taskId,
      timestamp: new Date().toISOString(),
    });

    return res.json({
      task_id: taskId,
      status: "denied",
      response: result.response,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/orchestrator/health
 * Proxy health check to the Python orchestrator.
 */
router.get("/orchestrator/health", async (_req, res, next) => {
  try {
    const health = await checkOrchestratorHealth();
    return res.json(health);
  } catch (err) {
    return res.status(502).json({
      error: "Python orchestrator unreachable.",
      detail: err.message,
      hint: "Make sure the orchestrator is running: cd packages/orchestrator && python main.py",
    });
  }
});

module.exports = router;
module.exports.storeTask = storeTask;
