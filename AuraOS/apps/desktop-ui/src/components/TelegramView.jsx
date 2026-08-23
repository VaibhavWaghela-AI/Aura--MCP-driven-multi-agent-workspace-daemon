import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Send,
  Smartphone,
  Brain,
  Zap,
  Bell,
  CheckCircle,
  ArrowDownLeft,
  ShieldCheck,
  Layers,
  FileText,
  Terminal,
  RefreshCw,
  Activity,
  ExternalLink,
  ChevronUp,
  MoreHorizontal,
} from "lucide-react";
import {
  MOCK_TIMELINE_EVENTS,
  MOCK_NOTIFICATION_PREVIEW,
  MOCK_LIVE_ACTIVITY,
  SPINE_NODES,
  QUICK_ACTIONS,
} from "@/lib/telegramMockData";

// ─── Icon resolver ─────────────────────────────────────────────
const ICON_MAP = {
  ArrowDownLeft, ShieldCheck, Layers, Zap, Send, CheckCircle,
  Bell, FileText, Terminal, RefreshCw, Activity, ExternalLink,
};
const resolveIcon = (name) => ICON_MAP[name] || Zap;

// ─── Animated particle dot for the communication flow ──────────
const FlowParticle = ({ color, isActive }) => {
  if (!isActive) return null;
  return (
    <motion.div
      className="absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full z-10"
      style={{ backgroundColor: color, boxShadow: `0 0 12px 2px ${color}` }}
      initial={{ left: "0%", opacity: 0 }}
      animate={{ left: "100%", opacity: [0, 1, 1, 0] }}
      transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
    />
  );
};

// ─── SECTION 1 — Communication Flow Hero ───────────────────────
function CommunicationFlow() {
  const [activeNode, setActiveNode] = useState(0);

  useEffect(() => {
    // Simulate backend progression
    const timer = setInterval(() => {
      setActiveNode((prev) => (prev + 1) % SPINE_NODES.length);
    }, 2500);
    return () => clearInterval(timer);
  }, []);

  // Node icons
  const nodeIcons = [Smartphone, Send, Brain, Zap, Bell, Smartphone];

  return (
    <div className="aura-glass-hi rounded-2xl p-6 bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="flex items-center gap-2">
          <span className="aura-badge-dot" style={{ width: 5, height: 5 }} />
          <span className="text-[12px] font-bold tracking-wider uppercase text-[#c0c6d0]">
            Communication Flow
          </span>
          <span className="aura-badge-dot" style={{ width: 5, height: 5 }} />
        </div>
      </div>

      {/* Pipeline */}
      <div className="flex items-center justify-between gap-0 w-full overflow-hidden py-4">
        {SPINE_NODES.map((node, i) => {
          const Icon = nodeIcons[i] || Zap;
          const isActive = i === activeNode;
          const isDone = i < activeNode;
          
          return (
            <React.Fragment key={node.id}>
              {/* Node */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08, duration: 0.4 }}
                className="flex flex-col items-center gap-2 shrink-0 relative z-20"
                style={{ minWidth: 72 }}
              >
                <div
                  className="relative w-11 h-11 rounded-full grid place-items-center border transition-all duration-500"
                  style={{
                    background: isActive
                      ? "rgba(0,230,118,0.15)"
                      : isDone 
                      ? "rgba(0,230,118,0.05)"
                      : "rgba(14,14,23,0.8)",
                    borderColor: isActive
                      ? "rgba(0,230,118,0.6)"
                      : isDone
                      ? "rgba(0,230,118,0.3)"
                      : `${node.accent}44`,
                    boxShadow: isActive
                      ? "0 0 24px rgba(0,230,118,0.4), 0 0 60px rgba(0,230,118,0.15)"
                      : isDone
                      ? "0 0 12px rgba(0,230,118,0.15)"
                      : `0 0 12px ${node.accent}11`,
                  }}
                >
                  {isActive && (
                    <motion.div
                      className="absolute inset-0 rounded-full"
                      style={{
                        border: "1px solid rgba(0,230,118,0.3)",
                      }}
                      animate={{ scale: [1, 1.35, 1], opacity: [0.8, 0, 0.8] }}
                      transition={{ duration: 2, repeat: Infinity }}
                    />
                  )}
                  <Icon
                    size={isActive ? 18 : 15}
                    style={{ 
                      color: isActive || isDone ? "#00e676" : node.accent,
                      transition: "color 0.5s ease"
                    }}
                  />
                </div>
                <span className="text-[10px] font-semibold text-center leading-tight transition-colors duration-500"
                      style={{ color: isActive ? "#fff" : "#c0c6d0" }}>
                  {node.label}
                </span>
                <span className="text-[9px] text-aura-muted text-center leading-tight -mt-1">
                  {node.sublabel}
                </span>
              </motion.div>

              {/* Connector */}
              {i < SPINE_NODES.length - 1 && (
                <div className="flex-1 relative h-[2px] mx-1 min-w-[20px]">
                  <div
                    className="absolute inset-0 transition-colors duration-500"
                    style={{
                      background: `linear-gradient(90deg, ${isDone ? "rgba(0,230,118,0.5)" : node.accent + "44"}, ${i + 1 <= activeNode ? "rgba(0,230,118,0.5)" : SPINE_NODES[i + 1].accent + "44"})`,
                    }}
                  />
                  {/* Animated dashes */}
                  <svg
                    className="absolute inset-0 w-full h-full overflow-visible"
                    preserveAspectRatio="none"
                  >
                    <line
                      x1="0"
                      y1="1"
                      x2="100%"
                      y2="1"
                      stroke={isDone || isActive ? "#00e676" : node.accent}
                      strokeWidth="1.5"
                      strokeDasharray="6 4"
                      strokeOpacity={isActive ? "0.8" : "0.3"}
                      style={{ transition: "stroke 0.5s ease, stroke-opacity 0.5s ease" }}
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        from="20"
                        to="0"
                        dur={isActive ? "1s" : "2s"}
                        repeatCount="indefinite"
                      />
                    </line>
                  </svg>
                  <FlowParticle
                    isActive={isActive}
                    color="#00e676"
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

// ─── SECTION 2 — Quick Actions ─────────────────────────────────
function QuickActions() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      {QUICK_ACTIONS.map((action, i) => {
        const Icon = resolveIcon(action.icon);
        return (
          <motion.button
            key={i}
            whileHover={{ y: -3 }}
            className="aura-glass aura-suggestion rounded-xl p-3 text-left hover:border-[rgba(0,230,118,0.35)] transition-colors"
          >
            <div
              className="aura-suggestion-icon w-8 h-8 grid place-items-center rounded-lg mb-2 transition-transform"
              style={{
                background: `${action.color}22`,
                border: `1px solid ${action.color}44`,
              }}
            >
              <Icon size={14} color={action.color} />
            </div>
            <div className="text-[12px] font-medium leading-tight">
              {action.title}
            </div>
            <div className="text-[11px] text-aura-muted leading-tight">
              {action.sub}
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}

// ─── SECTION 3a — Communication Timeline ───────────────────────
function CommunicationTimeline({ events = [] }) {
  const displayEvents = events.length > 0 ? events : MOCK_TIMELINE_EVENTS;
  return (
    <div className="aura-glass rounded-2xl p-5 bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[12px] font-bold tracking-wider uppercase text-[#c0c6d0]">
            Communication Timeline
          </h3>
          <ChevronUp size={14} className="text-aura-muted" />
        </div>

        <div className="flex flex-col mt-2 pl-1">
          {displayEvents.map((evt, i) => {
            const Icon = resolveIcon(evt.icon);
            return (
              <div key={evt.id} className="relative pl-9 pb-5 last:pb-1">
                {/* Connecting Line */}
                {i < displayEvents.length - 1 && (
                  <div className="absolute left-[10px] top-[22px] bottom-0 w-[1.5px] bg-white/5" />
                )}

                {/* Bullet Node */}
                <div
                  className="absolute left-0 top-0.5 w-[21px] h-[21px] rounded-full flex items-center justify-center border transition-shadow"
                  style={{
                    backgroundColor: "rgba(14, 14, 23, 0.8)",
                    borderColor: evt.color || "rgba(255, 255, 255, 0.1)",
                    boxShadow: `0 0 8px ${evt.color}33`,
                  }}
                >
                  <Icon size={10} style={{ color: evt.color }} />
                </div>

                {/* Information Row */}
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[12px] text-[#c0c6d0] font-medium">
                      {evt.title}
                    </div>
                    <div className="text-[10.5px] text-aura-muted mt-0.5">
                      {evt.subtitle}
                    </div>
                  </div>
                  <span className="text-[10px] text-aura-muted font-mono whitespace-nowrap">
                    {evt.timestamp}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 pt-2 border-t border-white/5 text-left">
        <button className="text-[11px] text-aura-green hover:text-white transition-colors uppercase font-mono font-bold tracking-wider">
          View full timeline →
        </button>
      </div>
    </div>
  );
}

// ─── SECTION 3b — Notification Preview ─────────────────────────
function NotificationPreview({ activeAgents = {} }) {
  const agentIds = Object.keys(activeAgents || {});
  const completedAgents = agentIds
    .filter(id => activeAgents[id].status === 'done')
    .sort((a, b) => activeAgents[b].createdAt - activeAgents[a].createdAt);
    
  const latestCompleted = activeAgents[completedAgents[0]];
  
  const notif = latestCompleted ? {
    sender: 'Aura OS',
    time: new Date(latestCompleted.logs[latestCompleted.logs.length - 1]?.ts || Date.now()).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}),
    title: latestCompleted.title || 'Task Completed',
    body: latestCompleted.logs.find(l => l.type === 'task_complete')?.result || 'The requested operation was completed successfully.',
    status: 'delivered',
    link: '#'
  } : MOCK_NOTIFICATION_PREVIEW;

  return (
    <div className="aura-glass rounded-2xl p-5 bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[12px] font-bold tracking-wider uppercase text-[#c0c6d0]">
            Notification Preview
          </h3>
          <MoreHorizontal size={14} className="text-aura-muted" />
        </div>

        {/* Telegram-style notification card */}
        <div
          className="rounded-xl p-4 border"
          style={{
            background: "rgba(0,230,118,0.04)",
            borderColor: "rgba(0,230,118,0.15)",
          }}
        >
          {/* Sender line */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div
                className="w-7 h-7 rounded-full grid place-items-center text-[11px] font-bold"
                style={{
                  background:
                    "linear-gradient(135deg,#00e676,#00e5ff)",
                  color: "#0a0a0f",
                }}
              >
                A
              </div>
              <span className="text-[12px] font-semibold text-white">
                {notif.sender}
              </span>
            </div>
            <span className="text-[10px] text-aura-muted font-mono">
              {notif.time}
            </span>
          </div>

          {/* Title */}
          <div className="text-[13px] font-bold text-aura-green mb-1.5">
            {notif.title}
          </div>

          {/* Body */}
          <p className="text-[11px] text-[#c0c6d0] leading-relaxed">
            {notif.body}
          </p>

          {/* Status & Action */}
          <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/5">
            <div className="flex items-center gap-1.5">
              <CheckCircle size={11} className="text-aura-green" />
              <span className="text-[10px] text-aura-green font-semibold uppercase tracking-wider">
                Delivered
              </span>
            </div>
            <a
              href={notif.link}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-[10.5px] text-aura-cyan hover:text-white transition-colors font-medium"
            >
              Open in Telegram
              <ExternalLink size={10} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── SECTION 3c — Live Activity ────────────────────────────────
function LiveActivity({ activeAgents = {} }) {
  const agentIds = Object.keys(activeAgents || {});
  const activeAgentId = agentIds.sort((a, b) => activeAgents[b].createdAt - activeAgents[a].createdAt)[0];
  const currentAgent = activeAgents[activeAgentId];
  
  const activity = currentAgent ? {
    taskName: currentAgent.title || 'Processing Task',
    taskDescription: 'Executing command via AuraOS',
    progress: currentAgent.status === 'done' ? 100 : Math.min(95, currentAgent.logs.length * 8),
    steps: [
      { label: 'Command received', status: 'done' },
      { label: 'Processing', status: currentAgent.logs.length > 2 ? 'done' : 'active' },
      { label: 'Executing', status: currentAgent.status === 'done' ? 'done' : currentAgent.logs.length > 2 ? 'active' : 'pending' },
      { label: 'Delivered', status: currentAgent.status === 'done' ? 'done' : 'pending' },
    ]
  } : MOCK_LIVE_ACTIVITY;

  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setProgress(activity.progress), 400);
    return () => clearTimeout(timer);
  }, [activity.progress]);

  return (
    <div className="aura-glass rounded-2xl p-5 bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[12px] font-bold tracking-wider uppercase text-[#c0c6d0]">
            Live Activity
          </h3>
          <div className="flex items-center gap-1.5">
            <span
              className="aura-badge-dot"
              style={{ width: 5, height: 5 }}
            />
            <span className="text-[10px] text-aura-green uppercase tracking-wider font-semibold">
              Active
            </span>
          </div>
        </div>

        {/* Task name */}
        <div className="text-[13px] font-bold text-white mb-1">
          {activity.taskName}
        </div>
        <div className="text-[10.5px] text-aura-muted mb-4">
          {activity.taskDescription}
        </div>

        {/* Progress bar */}
        <div className="mb-5">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] text-aura-muted uppercase tracking-wider">
              Progress
            </span>
            <span className="text-[11px] font-semibold text-aura-green font-mono">
              {activity.progress}%
            </span>
          </div>
          <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 1, ease: "easeOut" }}
              className="h-full rounded-full"
              style={{
                background:
                  "linear-gradient(90deg, #00e676, #00e5ff)",
                boxShadow: "0 0 12px rgba(0,230,118,0.4)",
              }}
            />
          </div>
        </div>

        {/* Step indicator */}
        <div className="flex flex-col gap-3">
          {activity.steps.map((step, i) => (
            <div key={i} className="relative flex items-center gap-3 pl-6">
              {/* Connecting line */}
              {i < activity.steps.length - 1 && (
                <div className="absolute left-[7px] top-[16px] bottom-[-12px] w-[1.5px] bg-white/5" />
              )}

              {/* Dot */}
              <div className="absolute left-0 top-0.5">
                {step.status === "done" ? (
                  <div
                    className="w-[15px] h-[15px] rounded-full grid place-items-center"
                    style={{
                      background: "rgba(0,230,118,0.15)",
                      border: "1.5px solid #00e676",
                    }}
                  >
                    <CheckCircle size={8} color="#00e676" />
                  </div>
                ) : step.status === "active" ? (
                  <div className="relative">
                    <div
                      className="w-[15px] h-[15px] rounded-full grid place-items-center"
                      style={{
                        background: "rgba(0,230,118,0.2)",
                        border: "1.5px solid #00e676",
                        boxShadow: "0 0 10px rgba(0,230,118,0.5)",
                      }}
                    >
                      <motion.div
                        className="w-[5px] h-[5px] rounded-full bg-aura-green"
                        animate={{ scale: [1, 1.4, 1] }}
                        transition={{ duration: 1.5, repeat: Infinity }}
                      />
                    </div>
                  </div>
                ) : (
                  <div
                    className="w-[15px] h-[15px] rounded-full border"
                    style={{
                      background: "rgba(14,14,23,0.6)",
                      borderColor: "rgba(255,255,255,0.1)",
                    }}
                  />
                )}
              </div>

              <span
                className="text-[11px]"
                style={{
                  color:
                    step.status === "done"
                      ? "#00e676"
                      : step.status === "active"
                      ? "#d5ffe6"
                      : "#6b7280",
                  fontWeight: step.status === "active" ? 600 : 400,
                }}
              >
                {step.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── MAIN EXPORT ───────────────────────────────────────────────
export default function TelegramView({ completedTaskData, activeAgents = {}, telegramEvents = [] }) {
  // Use the live WebSocket events passed down from App.jsx, which now includes
  // both INBOUND messages directly from the user's phone, and OUTBOUND agent broadcasts.
  const displayEvents = telegramEvents.length > 0 ? telegramEvents : MOCK_TIMELINE_EVENTS;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ duration: 0.4 }}
      className="flex-1 flex flex-col gap-4 p-1 min-h-0 overflow-y-auto aura-scroll select-none relative"
      data-testid="telegram-view"
    >
      {/* Absolute Glow Background Accent (matches GitHub view) */}
      <div className="absolute top-[15%] left-[5%] w-[320px] h-[320px] rounded-full border border-[#00e5ff]/10 shadow-[0_0_120px_rgba(0,229,255,0.10)] pointer-events-none z-0 filter blur-[4px]" />
      <div className="absolute bottom-[10%] right-[8%] w-[260px] h-[260px] rounded-full border border-[#00e676]/8 shadow-[0_0_100px_rgba(0,230,118,0.08)] pointer-events-none z-0 filter blur-[4px]" />

      {/* Section 1: Communication Flow Hero */}
      <CommunicationFlow />

      {/* Section 2: Quick Actions */}
      <QuickActions />

      {/* Section 3: Three-Panel Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-0">
        {/* Left — Timeline */}
        <CommunicationTimeline events={displayEvents} />

        {/* Center — Notification Preview */}
        <NotificationPreview activeAgents={activeAgents} telegramEvents={displayEvents} />

        {/* Right — Live Activity */}
        <LiveActivity activeAgents={activeAgents} />
      </div>
    </motion.div>
  );
}
