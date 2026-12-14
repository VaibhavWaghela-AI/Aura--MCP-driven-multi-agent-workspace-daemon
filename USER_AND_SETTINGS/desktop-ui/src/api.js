/**
 * AuraOS — API Client
 * Handles all HTTP communication with the Node.js API Gateway.
 */

const API_BASE = '/api';

/**
 * Send a chat prompt to the orchestrator.
 * @param {string} prompt - User's natural language input
 * @param {string} persona - Selected AI persona
 * @returns {Promise<{task_id, status, response, error, timestamp}>}
 */
export async function sendPrompt(prompt, persona = 'default', threadId = null) {
  const res = await fetch(`${API_BASE}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, persona, threadId }),
  });

  if (!res.ok) {
    throw new Error(`Gateway error: ${res.status}`);
  }

  return await res.json();
}

/**
 * Check gateway health.
 */
export async function checkHealth() {
  try {
    const res = await fetch(`${API_BASE}/health`);
    return await res.json();
  } catch {
    return { status: 'offline' };
  }
}
