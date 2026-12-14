/**
 * AuraOS — Orchestrator Communication Bridge
 *
 * This module handles all HTTP communication between the Node.js API Gateway
 * and the Python FastAPI orchestrator. Uses native fetch (Node 18+).
 *
 * Why HTTP instead of child_process.spawn?
 *   1. The orchestrator is already a FastAPI server with clean REST endpoints.
 *   2. HTTP is process-isolated — if the orchestrator crashes, the gateway survives.
 *   3. The orchestrator can be restarted independently during development.
 *   4. This mirrors the production architecture described in the proposal.
 */

const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || "http://127.0.0.1:8000";

/**
 * Forward a user prompt to the Python orchestrator's POST /run endpoint.
 *
 * @param {string} taskId - Unique task identifier
 * @param {string} prompt - User's natural-language request
 * @returns {Promise<{task_id, status, response, error}>}
 */
async function forwardToOrchestrator(taskId, prompt) {
  const url = `${ORCHESTRATOR_URL}/run`;

  console.log(`[ORCHESTRATOR] → POST ${url} (task: ${taskId})`);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        task_id: taskId,
        prompt: prompt,
      }),
      signal: AbortSignal.timeout(120_000), // 2-minute timeout for complex tasks
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`[ORCHESTRATOR] ← ${response.status}: ${errorBody.slice(0, 200)}`);
      return {
        task_id: taskId,
        status: "error",
        response: null,
        error: `Orchestrator returned ${response.status}: ${errorBody.slice(0, 300)}`,
      };
    }

    const data = await response.json();
    console.log(`[ORCHESTRATOR] ← ${data.status} (task: ${taskId})`);
    return data;
  } catch (err) {
    // Handle orchestrator being down
    if (err.name === "TypeError" && err.message.includes("fetch failed")) {
      console.error(`[ORCHESTRATOR] ✗ Connection refused. Is the orchestrator running?`);
      return {
        task_id: taskId,
        status: "error",
        response: null,
        error:
          "Cannot reach the Python orchestrator at " +
          ORCHESTRATOR_URL +
          ". Start it with: cd packages/orchestrator && python main.py",
      };
    }

    if (err.name === "TimeoutError") {
      console.error(`[ORCHESTRATOR] ✗ Request timed out after 120s`);
      return {
        task_id: taskId,
        status: "error",
        response: null,
        error: "Orchestrator request timed out (>120s). The task may still be running.",
      };
    }

    throw err;
  }
}

/**
 * Forward an approval/denial decision to the Python orchestrator.
 *
 * @param {string} taskId - Task to approve/deny
 * @param {string} action - "approve" or "deny"
 * @returns {Promise<{task_id, status, response}>}
 */
async function forwardApproval(taskId, action) {
  const url = `${ORCHESTRATOR_URL}/approve/${taskId}?action=${action}`;

  console.log(`[ORCHESTRATOR] → POST ${url}`);

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Orchestrator approval failed (${response.status}): ${errorBody.slice(0, 300)}`);
  }

  return await response.json();
}

/**
 * Check if the Python orchestrator is alive.
 */
async function checkOrchestratorHealth() {
  const url = `${ORCHESTRATOR_URL}/health`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(5_000),
  });

  if (!response.ok) {
    throw new Error(`Health check failed: ${response.status}`);
  }

  return await response.json();
}

/**
 * Open a streaming connection to the Python orchestrator's POST /stream endpoint.
 *
 * Returns the raw ReadableStream (response.body) so the caller can read NDJSON
 * lines incrementally. Uses a 5-minute timeout since streaming tasks can be
 * long-running.
 *
 * @param {string} taskId  - Unique task identifier
 * @param {string} prompt  - User's natural-language request
 * @param {string} persona - Selected AI persona
 * @returns {Promise<ReadableStream>} The NDJSON response body stream
 */
async function streamFromOrchestrator(taskId, prompt, persona = 'default') {
  const url = `${ORCHESTRATOR_URL}/stream`;

  console.log(`[ORCHESTRATOR] → POST ${url} [stream] (task: ${taskId})`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5 * 60 * 1000); // 5 minutes

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task_id: taskId, prompt, persona }),
      signal: controller.signal,
    });

    if (!response.ok) {
      clearTimeout(timeout);
      const errorBody = await response.text();
      throw new Error(
        `Orchestrator stream returned ${response.status}: ${errorBody.slice(0, 300)}`
      );
    }

    // Clear the timeout once the stream ends naturally (handled by the caller)
    // We attach the cleanup info so the caller can clear it when done.
    response.body._streamTimeout = timeout;

    return response.body;
  } catch (err) {
    clearTimeout(timeout);

    if (err.name === "AbortError") {
      throw new Error(
        "Orchestrator stream timed out after 5 minutes. The task may still be running."
      );
    }

    if (err.name === "TypeError" && err.message.includes("fetch failed")) {
      throw new Error(
        "Cannot reach the Python orchestrator at " +
          ORCHESTRATOR_URL +
          ". Start it with: cd packages/orchestrator && python main.py"
      );
    }

    throw err;
  }
}

/**
 * Open a streaming connection to the Python orchestrator's POST /approve-stream endpoint.
 *
 * After the user approves or denies a HIGH-risk tool, this streams the post-approval
 * execution events (node_start, tool_result, task_complete, etc.) as NDJSON — exactly
 * like streamFromOrchestrator does for the initial prompt.
 *
 * @param {string} taskId - Task to approve/deny
 * @param {string} action - "approve" or "deny"
 * @returns {Promise<ReadableStream>} The NDJSON response body stream
 */
async function streamApproval(taskId, action) {
  const url = `${ORCHESTRATOR_URL}/approve-stream/${taskId}?action=${action}`;

  console.log(`[ORCHESTRATOR] → POST ${url} [stream]`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5 * 60 * 1000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
    });

    if (!response.ok) {
      clearTimeout(timeout);
      const errorBody = await response.text();
      throw new Error(
        `Orchestrator approve-stream returned ${response.status}: ${errorBody.slice(0, 300)}`
      );
    }

    response.body._streamTimeout = timeout;
    return response.body;
  } catch (err) {
    clearTimeout(timeout);
    if (err.name === "AbortError") {
      throw new Error("Approval stream timed out after 5 minutes.");
    }
    throw err;
  }
}

module.exports = {
  forwardToOrchestrator,
  forwardApproval,
  checkOrchestratorHealth,
  streamFromOrchestrator,
  streamApproval,
};
