// Central config for OMNI AI frontend.
// Uses Vite environment variables (import.meta.env.VITE_*).

export const AURA_BACKEND_HTTP =
  import.meta.env.VITE_AURA_BACKEND || "http://localhost:8000";

export const AURA_BACKEND_WS =
  import.meta.env.VITE_AURA_WS ||
  AURA_BACKEND_HTTP.replace(/^http/, "ws") + "/ws/events";

// Mock mode: OFF by default so we connect to the real Python backend.
// Set VITE_AURA_MOCK=true in .env if you want to test the UI without the backend.
export const AURA_MOCK =
  (import.meta.env.VITE_AURA_MOCK ?? "false").toString().toLowerCase() === "true";
