import React, { useEffect, useRef, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Minus, Pin, TerminalSquare, CheckCircle2, AlertTriangle,
  ShieldQuestion, Square, Bot, User, Code2, Sparkles, Send,
  ChevronDown, Loader2, Zap, Copy, Check, Network
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import DynamicRenderer from "./ui/DynamicRenderer";
import BlueprintGraph from "./BlueprintGraph";

/* ─────────────────────────────────────────────────────────── */
const ApprovalGate = ({ evt, onApprove, onDeny }) => {
  const [feedback, setFeedback] = useState("");
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="my-3 mx-auto w-[92%] p-4 rounded-2xl flex flex-col gap-3"
      style={{
        border: "1px solid rgba(255,209,102,0.35)",
        background: "linear-gradient(135deg, rgba(255,209,102,0.08) 0%, rgba(255,140,0,0.04) 100%)",
        backdropFilter: "blur(12px)",
        boxShadow: "0 8px 32px rgba(255,209,102,0.08), inset 0 1px 0 rgba(255,255,255,0.04)",
      }}
    >
      <div className="flex items-center gap-2">
        <ShieldQuestion size={16} color="#ffd166" />
        <span className="text-[13px] font-semibold text-[#ffd166]">Action Requires Approval</span>
        {evt.risk && (
          <span
            className="ml-auto text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full font-bold"
            style={{ background: "rgba(255,209,102,0.15)", color: "#ffd166" }}
          >
            {evt.risk} RISK
          </span>
        )}
      </div>
      <div className="font-mono text-[12px] leading-relaxed break-words text-[#ffd166]/90 bg-black/30 p-3 rounded-xl border border-[#ffd166]/10">
        {evt.prompt}
      </div>
      <input
        type="text"
        placeholder="Add optional instructions before denying..."
        value={feedback}
        onChange={(e) => setFeedback(e.target.value)}
        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-[12px] text-white placeholder-white/30 focus:outline-none focus:border-[#ffd166]/50 transition-colors"
      />
      <div className="flex gap-2">
          <button
          onClick={onApprove}
          data-testid="approval-approve-btn"
          className="flex-1 h-10 rounded-xl text-[13px] font-semibold transition-all hover:brightness-125 active:scale-[0.98]"
          style={{
            background: "rgba(255,255,255,0.1)",
            color: "#ffffff",
            border: "1px solid rgba(255,255,255,0.2)",
            boxShadow: "0 0 15px rgba(255,255,255,0.05)",
          }}
        >
          ✓ Approve
        </button>
        <button
          onClick={() => onDeny(feedback)}
          data-testid="approval-deny-btn"
          className="flex-1 h-10 rounded-xl text-[13px] font-semibold transition-all hover:brightness-125 active:scale-[0.98]"
          style={{
            background: "rgba(255,255,255,0.05)",
            color: "#cccccc",
            border: "1px solid rgba(255,255,255,0.1)",
          }}
        >
          ✗ Deny {feedback && "& Instruct"}
        </button>
      </div>
    </motion.div>
  );
};

/* ───────────────────────────────────────────────────────────
 *  Typing Indicator — three pulsing dots
 * ─────────────────────────────────────────────────────────── */
const TypingIndicator = () => (
  <div className="flex items-center gap-1.5 px-4 py-3">
    <div className="flex items-center gap-2">
      <div className="w-7 h-7 rounded-full flex items-center justify-center border border-[#d4d4d4]/20 bg-[#d4d4d4]/5">
        <Sparkles size={12} className="text-[#d4d4d4]" />
      </div>
      <div className="flex gap-1 items-center px-3 py-2 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="w-[6px] h-[6px] rounded-full bg-[#d4d4d4]/60"
            animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.1, 0.8] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
          />
        ))}
      </div>
    </div>
  </div>
);

/* ───────────────────────────────────────────────────────────
 *  Copy Button — for code blocks and tool output
 * ─────────────────────────────────────────────────────────── */
const CopyButton = ({ text }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      className="ml-auto p-1 rounded-md hover:bg-white/10 transition-colors text-white/30 hover:text-white/60"
      title="Copy"
    >
      {copied ? <Check size={12} className="text-[#e5e5e5]" /> : <Copy size={12} />}
    </button>
  );
};

/* ───────────────────────────────────────────────────────────
 *  Chat Bubble — unified wrapper for user + AI messages
 * ─────────────────────────────────────────────────────────── */
const ChatBubble = ({ isUser, children, icon: Icon, accentColor = "#d4d4d4", ts, animate = true }) => {
  const Wrapper = animate ? motion.div : "div";
  const motionProps = animate
    ? { initial: { opacity: 0, y: 10, scale: 0.97 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: 0.3, ease: "easeOut" } }
    : {};

  return (
    <Wrapper className={`flex w-full my-1.5 ${isUser ? "justify-end" : "justify-start"}`} {...motionProps}>
      <div className={`flex gap-2.5 max-w-[88%] ${isUser ? "flex-row-reverse" : "flex-row"}`}>
        {/* Avatar */}
        <div
          className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center mt-1"
          style={{
            border: `1px solid ${accentColor}25`,
            background: `${accentColor}08`,
            boxShadow: `0 0 12px ${accentColor}10`,
          }}
        >
          <Icon size={13} style={{ color: accentColor }} />
        </div>
        {/* Bubble */}
        <div className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
          <div
            className={`px-4 py-2.5 text-[13px] leading-[1.65] ${
              isUser
                ? "rounded-2xl rounded-tr-lg"
                : "rounded-2xl rounded-tl-lg"
            }`}
            style={
              isUser
                ? {
                    background: "rgba(255,255,255,0.08)",
                    border: "1px solid rgba(255,255,255,0.15)",
                    color: "#ffffff",
                    boxShadow: "0 4px 16px rgba(255,255,255,0.02)",
                  }
                : {
                    background: "linear-gradient(135deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.02) 100%)",
                    border: "1px solid rgba(255,255,255,0.07)",
                    color: "rgba(255,255,255,0.88)",
                    boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
                  }
            }
          >
            {children}
          </div>
          {ts && <span className="text-[10px] text-white/20 mt-1 px-1 font-mono">{ts}</span>}
        </div>
      </div>
    </Wrapper>
  );
};

/* ───────────────────────────────────────────────────────────
 *  Tool Call Card — collapsible card for tool executions
 * ─────────────────────────────────────────────────────────── */
const ToolCallCard = ({ evt, baseMono }) => {
  const [expanded, setExpanded] = useState(false);
  const stdout = evt.stdout || "";
  const isExecuting = stdout === "Executing...";
  const hasOutput = stdout && !isExecuting;

  // Detect media
  const mediaUrlRegex = /(https?:\/\/[^\s"']+?\.(mp4|webm|mov|avi|gif|png|jpg|jpeg|svg))/gi;
  const filePathRegex = /(?:Saved to|Video URL|Video ready|Sample Video):\s*(.+\.(mp4|webm|mov|gif|png|jpg|jpeg))/i;
  const mediaUrls = stdout.match(mediaUrlRegex) || [];
  const fileMatch = stdout.match(filePathRegex);
  const localFile = fileMatch ? fileMatch[1].trim() : null;

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25 }}
      className="ml-9 my-1"
    >
      {/* Tool header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 w-full text-left group px-3 py-1.5 rounded-xl transition-colors hover:bg-white/[0.03]"
      >
        {isExecuting ? (
          <Loader2 size={12} className="text-[#a3a3a3] animate-spin" />
        ) : (
          <Zap size={12} className="text-[#a3a3a3]" />
        )}
        <span className={`${baseMono} text-[#a3a3a3]/80 font-medium`}>{evt.tool}</span>
        {evt.args && Object.keys(evt.args).length > 0 && (
          <span className={`${baseMono} text-[#b3b3b3] truncate max-w-[400px] bg-[#111115] border border-white/10 px-2 py-0.5 rounded-md ml-1.5 shadow-[inset_0_1px_3px_rgba(0,0,0,0.3)]`}>
            {JSON.stringify(evt.args).slice(0, 100)}{JSON.stringify(evt.args).length > 100 ? "…" : ""}
          </span>
        )}
        {isExecuting && <span className={`${baseMono} text-[#e5e5e5]/50 ml-auto`}>running…</span>}
        {hasOutput && (
          <ChevronDown
            size={12}
            className={`ml-auto text-white/20 transition-transform ${expanded ? "rotate-180" : ""}`}
          />
        )}
      </button>

      {/* Expandable output */}
      <AnimatePresence>
        {expanded && hasOutput && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="ml-3 mt-1 rounded-xl bg-black/30 border border-white/[0.05] p-3 relative">
              <CopyButton text={stdout} />
              <pre className={`${baseMono} text-[#e5e5e5]/60 whitespace-pre-wrap max-h-[200px] overflow-y-auto aura-scroll pr-6`}>
                {stdout.length > 800 ? stdout.slice(0, 800) + "\n…(truncated)" : stdout}
              </pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Inline media rendering */}
      {mediaUrls.filter((u) => /\.(mp4|webm|mov|avi)$/i.test(u)).map((url, vi) => (
        <div key={`vid-${vi}`} className="ml-3 mt-2 rounded-xl overflow-hidden border border-[#a3a3a3]/20 bg-black/40">
          <video controls className="w-full max-h-[280px] rounded-t-xl" src={url} preload="metadata">
            Your browser does not support video playback.
          </video>
          <div className={`${baseMono} px-3 py-1.5 text-white/30 flex justify-between items-center`}>
            <span>🎬 Generated Video</span>
            <a href={url} target="_blank" rel="noreferrer" className="text-[#a3a3a3] hover:underline text-[11px]">
              Open ↗
            </a>
          </div>
        </div>
      ))}
      {mediaUrls.filter((u) => /\.(png|jpg|jpeg|gif|svg)$/i.test(u)).map((url, ii) => (
        <div key={`img-${ii}`} className="ml-3 mt-2 rounded-xl overflow-hidden border border-[#d4d4d4]/20">
          <img src={url} alt="Generated" className="w-full max-h-[280px] object-contain rounded-xl" />
        </div>
      ))}
      {localFile && (
        <div className="ml-3 mt-1 flex items-center gap-2 px-3">
          <span className={`${baseMono} text-[#e5e5e5]/70`}>📁 {localFile}</span>
        </div>
      )}
    </motion.div>
  );
};

/* ───────────────────────────────────────────────────────────
 *  Event Line Router — renders each event into the right component
 * ─────────────────────────────────────────────────────────── */
const eventLine = (evt, i, onApprove, onDeny, onSend) => {
  const ts = evt.ts
    ? new Date(evt.ts).toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit" })
    : "";
  const baseMono = "font-mono text-[11px] leading-relaxed break-words";

  switch (evt.type) {
    case "task_started":
      return (
        <ChatBubble key={i} isUser={true} icon={User} accentColor="#d4d4d4" ts={ts}>
          <div className="font-medium">{evt.prompt}</div>
        </ChatBubble>
      );

    case "agent_message":
      return (
        <ChatBubble key={i} isUser={false} icon={Sparkles} accentColor="#e5e5e5" ts={ts}>
          <div className="chat-markdown prose prose-invert prose-sm max-w-none">
            <ReactMarkdown>{evt.content}</ReactMarkdown>
          </div>
        </ChatBubble>
      );
      
    case "progress":
      if (!evt.plan_size) return null;
      return (
        <div key={i} className="flex justify-center my-2">
          <div className="px-3 py-1 rounded-full bg-white/[0.03] border border-white/[0.05] flex items-center gap-2">
            <Loader2 size={10} className="text-[#a3a3a3] animate-spin" />
            <span className="text-[10px] text-white/40 font-mono">
              [Supervisor] Step {evt.cursor} of {evt.plan_size}
            </span>
          </div>
        </div>
      );

    case "thought":
      if (!evt.message) return null;
      return (
        <div key={i} className="flex justify-start my-2 px-4 w-full">
          <div className="flex gap-2 text-[11px] text-[#a3a3a3] font-mono italic p-2 bg-black/40 border border-white/[0.05] rounded-md max-w-[90%] break-words shadow-[0_4px_12px_rgba(0,0,0,0.2)]">
            <span className="shrink-0 text-white/30">{"/*"}</span>
            <span className="whitespace-pre-wrap">{evt.message}</span>
            <span className="shrink-0 text-white/30">{"*/"}</span>
          </div>
        </div>
      );

    case "tool_call":
      return <ToolCallCard key={i} evt={evt} baseMono={baseMono} />;

    case "ui_render":
      return (
        <motion.div
          key={i}
          initial={{ opacity: 0, scale: 0.98, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="my-4 mx-2"
        >
          <DynamicRenderer ui={evt.ui} />
        </motion.div>
      );

    case "task_complete":
      return (
        <ChatBubble key={i} isUser={false} icon={CheckCircle2} accentColor="#e5e5e5" ts={ts}>
          <div className="chat-markdown prose prose-invert prose-sm max-w-none">
            <ReactMarkdown>{evt.result}</ReactMarkdown>
          </div>
        </ChatBubble>
      );

    case "task_error":
      return (
        <ChatBubble key={i} isUser={false} icon={AlertTriangle} accentColor="#888888" ts={ts}>
          <div className="text-[#888888]/90">{evt.error}</div>
        </ChatBubble>
      );

    case "user_decision":
      return (
        <motion.div
          key={i}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex justify-center w-full my-2"
        >
          <div
            className={`${baseMono} px-4 py-1.5 rounded-full flex gap-2 items-center`}
            style={{
              background: "rgba(255,255,255,0.08)",
              border: `1px solid ${evt.action === "approve" ? "rgba(255,255,255,0.2)" : "rgba(204,204,204,0.2)"}`,
              color: evt.action === "approve" ? "#e5e5e5" : "#cccccc",
            }}
          >
            <span>{evt.action === "approve" ? "✓ Approved" : "✗ Denied"}</span>
            {evt.feedback && (
              <span className="opacity-60 border-l border-white/10 pl-2">"{evt.feedback}"</span>
            )}
          </div>
        </motion.div>
      );

    case "approval_required":
      return <ApprovalGate key={i} evt={evt} onApprove={onApprove} onDeny={onDeny} />;

    case "routing":
      return (
        <motion.div
          key={i}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex justify-center my-2"
        >
          <span className={`${baseMono} text-white/20 bg-white/[0.02] px-3 py-1 rounded-full border border-white/[0.04]`}>
            Routing → {evt.task_class}
          </span>
        </motion.div>
      );

    default:
      return null;
  }
};

/* ───────────────────────────────────────────────────────────
 *  Scroll-to-bottom Button
 * ─────────────────────────────────────────────────────────── */
const ScrollToBottom = ({ onClick, visible }) => (
  <AnimatePresence>
    {visible && (
      <motion.button
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 10 }}
        onClick={onClick}
        className="absolute bottom-20 right-6 w-8 h-8 rounded-full bg-white/10 border border-white/10 flex items-center justify-center hover:bg-white/20 transition-colors z-10 backdrop-blur-sm"
        title="Scroll to bottom"
      >
        <ChevronDown size={16} className="text-white/60" />
      </motion.button>
    )}
  </AnimatePresence>
);

/* ═══════════════════════════════════════════════════════════
 *  FLOATING WINDOW — Main Export
 * ═══════════════════════════════════════════════════════════ */
export default function FloatingWindow({ agent, taskId, onClose, onApprove, onDeny, onCancel, onSend, onOpenGraph }) {
  const [chatInput, setChatInput] = useState("");
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  // Auto-scroll on new messages
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // Only auto-scroll if user is near bottom
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (isNearBottom) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [agent?.logs?.length]);

  // Track scroll position for the "scroll to bottom" button
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShowScrollBtn(el.scrollHeight - el.scrollTop - el.clientHeight > 200);
  };

  const scrollToBottom = () => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  };

  // Find the index of the latest turn (last task_started event)
  const latestTurnIndex = useMemo(() => {
    if (!agent?.logs?.length) return 0;
    for (let i = agent.logs.length - 1; i >= 0; i--) {
      if (agent.logs[i].type === "task_started") return i;
    }
    return 0;
  }, [agent?.logs]);

  // Events belonging to the latest turn only
  const latestTurnLogs = useMemo(() => {
    if (!agent?.logs?.length) return [];
    return agent.logs.slice(latestTurnIndex);
  }, [agent?.logs, latestTurnIndex]);

  // Check if AI is currently working (latest turn only)
  const isThinking = useMemo(() => {
    if (!latestTurnLogs.length) return false;
    const lastEvt = latestTurnLogs[latestTurnLogs.length - 1];
    return agent.isActive && lastEvt?.type !== "task_complete" && lastEvt?.type !== "task_error";
  }, [latestTurnLogs, agent?.isActive]);

  // Whether the latest turn has completed
  const taskCompleted = useMemo(() => {
    return latestTurnLogs.some(evt => evt.type === "task_complete" || evt.type === "task_error");
  }, [latestTurnLogs]);

  const handleSend = () => {
    const msg = chatInput.trim();
    if (!msg || !onSend) return;
    onSend(msg);
    setChatInput("");
    // Refocus input after sending
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  return (
    <AnimatePresence mode="wait">
      <motion.section
        key={taskId}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="flex-1 flex flex-col rounded-2xl overflow-hidden shadow-2xl z-50 bg-[#0A0A0C]/90 backdrop-blur-3xl border border-white/5"
      >
        {/* ── Window Chrome ──────────────────────────── */}
        <div className="flex items-center gap-2 px-4 h-11 border-b border-white/[0.05] bg-black/20 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles size={14} className="text-[#00e5ff] shrink-0" />
            <span className="text-[13px] font-medium truncate max-w-[340px] text-white/90">
              {agent.title}
            </span>
            {agent.isActive ? (
              <span className="aura-badge-dot ml-0.5 shrink-0" />
            ) : agent.status === "error" ? (
              <AlertTriangle size={12} color="#888888" className="ml-0.5 shrink-0" />
            ) : (
              <CheckCircle2 size={12} color="#e5e5e5" className="ml-0.5 shrink-0" />
            )}
          </div>
          
          <div className="flex-1 flex justify-center"></div>

          <div className="ml-auto flex items-center gap-1 text-white/40">
            {agent.isActive && onCancel && (
              <button
                onClick={onCancel}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[#888888]/10 hover:text-[#888888] transition-all"
                title="Stop Task"
              >
                <Square size={10} fill="currentColor" />
              </button>
            )}
            <div className="w-px h-3.5 bg-white/8 mx-0.5" />
            <button className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-white/8 transition-colors" title="Pin">
              <Pin size={13} />
            </button>
            <button
              onClick={onClose}
              data-testid="floating-window-close"
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[#888888]/15 hover:text-[#888888] transition-all"
              title="Close"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        {/* ── Chat Body / Result View ──────────────────────────────── */}
        <div className="flex-1 min-h-0 relative flex flex-col">
          <>
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              className="h-full overflow-y-auto aura-scroll px-4 py-4 space-y-1"
              data-testid="floating-window-logs"
            >
              {/* Empty state */}
              {agent.logs.length === 0 && (
                <div className="flex h-full items-center justify-center flex-col gap-3">
                  <motion.div
                    animate={{ opacity: [0.3, 0.6, 0.3] }}
                    transition={{ duration: 3, repeat: Infinity }}
                    className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#d4d4d4]/10 to-[#e5e5e5]/10 border border-white/[0.06] flex items-center justify-center"
                  >
                    <Sparkles size={28} className="text-[#d4d4d4]/40" />
                  </motion.div>
                  <span className="text-white/25 text-[13px]">Ask Omni AI anything…</span>
                </div>
              )}

              {/* Event stream — with turn separators */}
              {agent.logs.map((evt, i) => {
                // Insert a visual separator before each follow-up turn
                const showSeparator = i > 0 && evt.type === "task_started" && agent.logs.slice(0, i).some(e => e.type === "task_started");
                return (
                  <React.Fragment key={i}>
                    {showSeparator && (
                      <div className="flex items-center gap-3 my-5 mx-2">
                        <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                        <span className="text-[10px] text-white/20 font-mono uppercase tracking-widest shrink-0">follow-up</span>
                        <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                      </div>
                    )}
                    {eventLine(evt, i, onApprove, onDeny, handleSend)}
                  </React.Fragment>
                );
              })}

              {/* Typing indicator */}
              {isThinking && <TypingIndicator />}

              {/* Blueprint — only for the latest turn, only after it completes */}
              {taskCompleted && latestTurnLogs.length > 0 && (
                <motion.div
                  key={`blueprint-${latestTurnIndex}`}
                  initial={{ opacity: 0, scale: 0.98, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="mt-6 mx-2 mb-4 bg-black/40 rounded-xl overflow-hidden border border-white/5"
                >
                  <div className="p-2 border-b border-white/5 bg-black/20 text-xs text-white/50 font-mono uppercase tracking-widest flex items-center gap-2">
                    <Network size={12} /> Execution Flow Blueprint
                  </div>
                  <div className="h-[250px] w-full relative">
                    <BlueprintGraph logs={latestTurnLogs} onOpenGraph={onOpenGraph} />
                  </div>
                </motion.div>
              )}

              <div className="h-4" /> {/* Spacer */}
            </div>

            {/* Scroll-to-bottom overlay */}
            <ScrollToBottom onClick={scrollToBottom} visible={showScrollBtn} />
          </>
        </div>

        {/* ── Chat Input ─────────────────────────────── */}
        <div className="border-t border-white/[0.04] bg-black/25 p-3 shrink-0">
          <div
            className="flex items-end gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-1.5 transition-all focus-within:border-[#d4d4d4]/30 focus-within:bg-white/[0.04] focus-within:shadow-[0_0_20px_rgba(212,212,212,0.06)]"
          >
            <textarea
              ref={inputRef}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Message Omni AI… (Shift+Enter for new line)"
              className="flex-1 bg-transparent text-white/90 text-[13px] px-3 py-2 min-h-[38px] max-h-[120px] outline-none resize-none placeholder-white/25 aura-scroll leading-[1.5]"
              rows={1}
            />
            <button
              onClick={handleSend}
              disabled={!chatInput.trim()}
              className={`w-9 h-9 flex items-center justify-center rounded-xl transition-all shrink-0 ${
                chatInput.trim()
                  ? "bg-[#d4d4d4]/20 text-[#d4d4d4] hover:bg-[#d4d4d4]/35 hover:scale-105 active:scale-95"
                  : "bg-white/[0.03] text-white/15 cursor-not-allowed"
              }`}
              title="Send"
            >
              <Send size={15} />
            </button>
          </div>
          <div className="flex items-center justify-between mt-1.5 px-2">
            <span className="text-[10px] text-white/15 font-mono">
              {agent.isActive ? "Omni AI is working…" : "Ready"}
            </span>
            <span className="text-[10px] text-white/10 font-mono">
              <kbd className="aura-key">⏎</kbd> send · <kbd className="aura-key">⇧⏎</kbd> newline
            </span>
          </div>
        </div>
      </motion.section>
    </AnimatePresence>
  );
}
