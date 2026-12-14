import { useCallback, useEffect, useRef, useState } from "react";
import { AURA_BACKEND_HTTP, AURA_BACKEND_WS, AURA_MOCK } from "../lib/auraConfig";

const uid = () =>
  "t_" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

/**
 * ─── ADAPTER LAYER ───────────────────────────────────────────────────
 * Our Python backend (server_v2.py) sends events like:
 *   { "event": "task_started", "task_id": "abc" }
 *   { "event": "tool_selected", "task_id": "abc", "tool": "read_file", "args": {...} }
 *   { "event": "tool_result",   "task_id": "abc", "tool": "read_file", "data": {...} }
 *   { "event": "task_complete",  "task_id": "abc", "response": "Done!" }
 *
 * But the UI components (FloatingWindow.jsx) expect:
 *   { "type": "task_started", "task_id": "abc", "prompt": "..." }
 *   { "type": "tool_call",   "task_id": "abc", "tool": "read_file", "args": {...} }
 *   { "type": "tool_call",   "task_id": "abc", "tool": "read_file", "stdout": "..." }
 *   { "type": "task_complete","task_id": "abc", "result": "Done!" }
 *
 * This function translates between the two formats.
 */
function adaptBackendEvent(raw) {
  // The backend uses "event" as the key, the UI uses "type"
  const adapted = { ...raw, type: raw.event || raw.type, ts: raw.ts || Date.now() };

  switch (adapted.type) {
    case "task_started":
      // Backend doesn't include "prompt" — the UI already has it from orchestrate()
      return adapted;

    case "node_start":
      // Map to a tool_call so the FloatingWindow shows it as a log line
      return { ...adapted, type: "tool_call", tool: adapted.node || "agent", args: {}, stdout: adapted.label };

    case "node_end":
      // Skip these — they are internal graph events
      return null;

    case "tool_selected":
      // Map to tool_call with args
      return { ...adapted, type: "tool_call" };

    case "tool_result": {
      // Map to tool_call with stdout (the result data)
      const data = adapted.data || {};
      const stdout = data.result || data.output || data.stdout || 
        (typeof data === "string" ? data : JSON.stringify(data));
      return { ...adapted, type: "tool_call", stdout, ui_action: data.ui_action, tab_name: data.tab_name };
    }

    case "done":
    case "task_complete":
      // Map "response" -> "result"
      return { ...adapted, type: "task_complete", result: adapted.response || adapted.result || "Task completed." };

    case "task_error":
      return adapted;

    case "approval_required":
      // Map "tool" -> "prompt" for display in FloatingWindow
      return { 
        ...adapted, 
        prompt: `Aura wants to run: ${adapted.tool || "unknown tool"} ${JSON.stringify(adapted.args || {})}`,
        risk: adapted.risk || "HIGH",
      };

    case "system_metrics":
      return adapted;

    case "agent_message":
      return adapted;

    case "telegram_inbound":
      return adapted;

    default:
      return adapted;
  }
}

/**
 * Central hook: opens a real WebSocket to the Python backend,
 * exposes activeAgents state, and provides orchestrate() + respondApproval().
 */
export default function useAuraSocket({ onSwitchTab, onTaskComplete } = {}) {
  
  // Ref for the latest state to avoid dependency cycles in WS callback
  const lastTaskRef = useRef(null);
  const onTaskCompleteRef = useRef(onTaskComplete);
  const onSwitchTabRef = useRef(onSwitchTab);
  
  useEffect(() => {
    onTaskCompleteRef.current = onTaskComplete;
    onSwitchTabRef.current = onSwitchTab;
  }, [onTaskComplete, onSwitchTab]);

  const [connected, setConnected] = useState(false);
  const [mockMode] = useState(AURA_MOCK);
  const [activeAgents, setActiveAgents] = useState(() => {
    try {
      const saved = localStorage.getItem("aura_active_agents");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [closedAgents, setClosedAgents] = useState(new Set());
  
  useEffect(() => {
    try {
      localStorage.setItem("aura_active_agents", JSON.stringify(activeAgents));
    } catch {}
  }, [activeAgents]);

  const [telegramEvents, setTelegramEvents] = useState([]);
  const [whatsappEvents, setWhatsappEvents] = useState([]);
  const [metrics, setMetrics] = useState({ cpu: 0, gpu: 0, ram: 0, disk: 0 });
  const [metricsHistory, setMetricsHistory] = useState(
    Array.from({ length: 24 }, (_, i) => ({
      t: i, cpu: 0, gpu: 0, ram: 0, disk: 0,
    }))
  );
  const socketRef = useRef(null);

  const applyEvent = useCallback((rawEvt) => {
    // Run the adapter to normalize the backend event
    const evt = adaptBackendEvent(rawEvt);
    if (!evt) return; // Skip null (filtered events)

    if (evt.type === "system_metrics") {
      setMetrics({ cpu: evt.cpu, gpu: evt.gpu, ram: evt.ram, disk: evt.disk });
      setMetricsHistory((h) => {
        const next = h.slice(-23);
        next.push({ t: (next[next.length - 1]?.t ?? 0) + 1, ...evt });
        return next;
      });
      return;
    }

    if (evt.type === "telegram_inbound") {
      setTelegramEvents(prev => [{
        id: `evt-${Date.now()}-${Math.random()}`,
        type: 'INCOMING_COMMAND',
        title: 'Incoming Message',
        subtitle: evt.message || 'No content',
        timestamp: 'Just now',
        color: '#00e5ff',
        icon: 'ArrowDownLeft'
      }, ...prev]);
    } else if (evt.type === "tool_call" && (evt.tool === "send_telegram_message" || evt.tool === "send_telegram" || evt.tool === "telegram_send")) {
      let text = "Sent message";
      if (evt.args) {
        let pArgs = evt.args;
        if (typeof pArgs === 'string') try { pArgs = JSON.parse(pArgs); } catch(e){}
        if (pArgs.text) text = pArgs.text;
        if (pArgs.message) text = pArgs.message;
      }
      setTelegramEvents(prev => [{
        id: `out-${Date.now()}-${Math.random()}`,
        type: 'OUTGOING_COMMAND',
        title: 'Agent Broadcast',
        subtitle: text,
        timestamp: 'Just now',
        color: '#00e676',
        icon: 'ArrowUpRight'
      }, ...prev]);
    }

    if (evt.type === "whatsapp_message") {
      setWhatsappEvents(prev => [{
        id: `wa-${Date.now()}-${Math.random()}`,
        chatId: evt.chatId,
        from: evt.from,
        body: evt.body,
        senderName: evt.senderName || 'Unknown',
        timestamp: evt.timestamp,
        isGroup: evt.isGroup || false,
        read: false,
      }, ...prev]);
      return; // Don't process as a task event
    }

    const taskId = evt.task_id || lastTaskRef.current;
    if (!taskId) return;

    setClosedAgents(closed => {
      if (closed.has(taskId)) return closed;
      
      setActiveAgents((prev) => {
        const cur = prev[taskId] || {
          isActive: true,
          type: "terminal",
          title: evt.prompt || "Task",
          logs: [],
          createdAt: Date.now(),
        };

        // StrictMode deduplication: prevent identical events from double-logging
        const isDuplicate = cur.logs.some(
          l => l.type === evt.type && 
               l.tool === evt.tool && 
               l.stdout === evt.stdout && 
               l.content === evt.content &&
               l.message === evt.message &&
               l.cursor === evt.cursor &&
               (evt.type !== "task_complete" || l.result === evt.result) // Only deduplicate task_complete if results match
        );
        if (isDuplicate) return prev;

        const updated = { ...cur };
        updated.logs = [...cur.logs, evt];

      if (evt.type === "task_started") {
        updated.isActive = true;
        updated.title = evt.prompt ? evt.prompt.slice(0, 46) : cur.title;
      }
      if (evt.type === "task_complete" || evt.type === "task_error") {
        updated.isActive = false;
        updated.status = evt.type === "task_error" ? "error" : "done";
        // Fire the cinematic redirect callback
        if (evt.type === "task_complete" && onTaskCompleteRef.current) {
          const taskData = {
            taskId,
            title: updated.title,
            logs: updated.logs,
            finalText: evt.result || "",
          };
          // Defer so state update completes first
          setTimeout(() => onTaskCompleteRef.current(taskData), 100);
        }
      }
      if (evt.type === "approval_required") {
        updated.pendingApproval = evt;
      }
      if ((evt.type === "task_complete" || evt.type === "task_error") && cur.pendingApproval) {
        updated.pendingApproval = null;
      }
      
      // UI Control Injection
      if (evt.type === "tool_call" && evt.ui_action === "switch_tab") {
        if (onSwitchTabRef.current && evt.tab_name) {
          onSwitchTabRef.current(evt.tab_name);
        }
      }

      return { ...prev, [taskId]: updated };
      });
      return closed;
    });
  }, []);

  // ── WebSocket Connection ──────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    let s;
    let reconnectTimer;

    const connect = () => {
      const onMessage = (msgEvt) => {
        const data = msgEvt.data;
        if (!data) return;
        const lines = String(data).split("\n").filter(Boolean);
        for (const line of lines) {
          try {
            applyEvent(JSON.parse(line));
          } catch {
            /* ignore malformed */
          }
        }
      };

      try {
        s = new WebSocket(AURA_BACKEND_WS);
        s.onopen = () => {
          if (!cancelled) setConnected(true);
        };
        s.onclose = () => {
          if (!cancelled) {
            setConnected(false);
            reconnectTimer = setTimeout(connect, 2000); // Auto-reconnect every 2 seconds
          }
        };
        s.onerror = () => {
          if (!cancelled) setConnected(false);
        };
        s.onmessage = onMessage;
        socketRef.current = s;
      } catch (e) {
        if (!cancelled) setConnected(false);
        reconnectTimer = setTimeout(connect, 2000);
      }
    };

    connect();

    return () => {
      cancelled = true;
      clearTimeout(reconnectTimer);
      try { s && s.close && s.close(); } catch {}
    };
  }, [applyEvent]);

  // ── Orchestrate (send a command to the backend) ───────────────────────
  const orchestrate = useCallback(
    async (prompt, existingTaskId = null) => {
      const task_id = existingTaskId || uid();
      lastTaskRef.current = task_id;

      setActiveAgents((prev) => {
        const cur = prev[task_id];
        return {
          ...prev,
          [task_id]: {
            isActive: true,
            type: "terminal",
            title: cur ? cur.title : prompt.slice(0, 46),
            logs: cur 
              ? [...cur.logs, { type: "task_started", prompt: prompt, ts: Date.now() }, { type: "system", content: "Command sent..." }] 
              : [{ type: "task_started", prompt: prompt, ts: Date.now() }, { type: "system", content: "Command sent..." }],
            createdAt: cur ? cur.createdAt : Date.now(),
          },
        };
      });

      try {
        const s = socketRef.current;
        if (s && s.readyState === WebSocket.OPEN) {
          s.send(JSON.stringify({ prompt, source: "user", task_id }));
        } else {
          throw new Error("WebSocket is not connected");
        }
      } catch (e) {
        applyEvent({
          type: "task_error",
          task_id,
          error: "Failed to reach backend: " + (e?.message || "network error"),
        });
      }
      return task_id;
    },
    [applyEvent]
  );

  // ── Approval (send approve/deny over WebSocket) ───────────────────────
  const respondApproval = useCallback((task_id, action, feedback = "") => {
    const payload = { type: "approve_tool", task_id, action, feedback };
    const s = socketRef.current;
    if (!s) return;
    try {
      s.send(JSON.stringify(payload));
    } catch {}

    // Optimistic UI: mark approval consumed
    setActiveAgents((prev) => {
      if (!prev[task_id]) return prev;
      return {
        ...prev,
        [task_id]: {
          ...prev[task_id],
          pendingApproval: null,
          logs: [
            ...prev[task_id].logs,
            { type: "user_decision", action, feedback, task_id, ts: Date.now() },
          ],
        },
      };
    });
  }, []);

  // ── Close an agent tab ────────────────────────────────────────────────
  const closeAgent = useCallback((task_id) => {
    setClosedAgents(prev => {
      const next = new Set(prev);
      next.add(task_id);
      return next;
    });
    setActiveAgents((prev) => {
      const next = { ...prev };
      delete next[task_id];
      return next;
    });
  }, []);

  // ── Cancel a running task ─────────────────────────────────────────────
  const cancelTask = useCallback(async (task_id) => {
    try {
      await fetch(`/api/cancel/${task_id}`, { method: "POST" });
    } catch (e) {
      console.error("Failed to cancel task", e);
    }
  }, []);

  return {
    connected,
    mockMode,
    metrics,
    metricsHistory,
    activeAgents,
    telegramEvents,
    whatsappEvents,
    orchestrate,
    respondApproval,
    cancelTask,
    closeAgent,
  };
}
