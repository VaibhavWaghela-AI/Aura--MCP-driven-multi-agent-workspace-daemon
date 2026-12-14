import React, { useState } from "react";
import { motion } from "framer-motion";
import { Mic, Plus, Play, FolderOpen, Github, MonitorPlay, Settings2 } from "lucide-react";
import AuraLogo3D from "./AuraLogo3D";

const suggestions = [
  { icon: FolderOpen, color: "#e5e5e5", title: "Show files", sub: "on Desktop", prompt: "Show files on Desktop" },
  { icon: Github, color: "#d4d4d4", title: "Check", sub: "Git status", prompt: "Check Git status" },
  { icon: MonitorPlay, color: "#a3a3a3", title: "Show running", sub: "applications", prompt: "Show running applications" },
  { icon: Settings2, color: "#737373", title: "System", sub: "overview", prompt: "Show system overview" },
];

export default function MainFocus({ onExecute }) {
  const [value, setValue] = useState("");

  const submit = (prompt) => {
    const p = (prompt ?? value).trim();
    if (!p) return;
    onExecute(p);
    setValue("");
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
      className="flex-1 flex flex-col items-center justify-center px-6 min-h-0 overflow-y-auto aura-scroll"
      data-testid="main-focus"
    >
      {/* Logo */}
      <motion.div
        className="relative"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.1, duration: 0.6 }}
      >
        <div className="aura-focus-ring" />
        <AuraLogo3D />
      </motion.div>

      {/* Title */}
      <motion.div
        className="text-center -mt-2"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
      >
        <div className="text-[26px] tracking-[0.22em] aura-neon-text font-semibold">AURA TERMINAL</div>
        <div className="text-[12.5px] text-aura-muted mt-1">Natural Language Command Engine</div>
        <div className="text-[11.5px] text-white mt-0.5 opacity-60">Powered by Aura Intelligence</div>
      </motion.div>

      {/* Input */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35, duration: 0.5 }}
        className="w-full max-w-[720px] mt-7"
      >
        <div
          className="aura-glass aura-input-glow rounded-2xl p-4 transition-all"
          style={{ border: "1px solid rgba(255,255,255,0.15)" }}
        >
          <textarea
            data-testid="ask-aura-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={2}
            placeholder="Ask Aura anything…"
            className="w-full bg-transparent outline-none resize-none text-[14px] placeholder:text-aura-muted"
          />
          <div className="flex items-center justify-between mt-2">
            <div className="flex items-center gap-1.5">
              <button
                data-testid="ask-aura-voice"
                className="w-9 h-9 grid place-items-center rounded-full hover:bg-white/5 transition-colors border border-white/5"
              >
                <Mic size={14} className="text-aura-muted" />
              </button>
              <button
                data-testid="ask-aura-attach"
                className="w-9 h-9 grid place-items-center rounded-full hover:bg-white/5 transition-colors border border-white/5"
              >
                <Plus size={14} className="text-aura-muted" />
              </button>
            </div>
            <motion.button
              data-testid="ask-aura-execute"
              onClick={() => submit()}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center gap-2 h-9 px-4 rounded-xl text-[12.5px] font-medium"
              style={{
                background: "rgba(255,255,255,0.08)",
                color: "#ffffff",
                border: "1px solid rgba(255,255,255,0.2)",
                boxShadow: "0 0 16px rgba(255,255,255,0.05)",
              }}
            >
              <span>Execute</span>
              <Play size={12} fill="#ffffff" color="#ffffff" />
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* Suggestions */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="grid grid-cols-2 md:grid-cols-4 gap-3 w-full max-w-[720px] mt-5 mb-2"
      >
        {suggestions.map((s, i) => {
          const Icon = s.icon;
          return (
            <motion.button
              key={s.prompt}
              onClick={() => submit(s.prompt)}
              whileHover={{ y: -3 }}
              transition={{ delay: 0.55 + i * 0.05 }}
              className="aura-glass aura-suggestion rounded-xl p-3 text-left hover:border-[rgba(255,255,255,0.3)] transition-colors"
              data-testid={`suggestion-${i}`}
            >
              <div
                className="aura-suggestion-icon w-8 h-8 grid place-items-center rounded-lg mb-2 transition-transform"
                style={{ background: `${s.color}22`, border: `1px solid ${s.color}44` }}
              >
                <Icon size={14} color={s.color} />
              </div>
              <div className="text-[12px] font-medium leading-tight">{s.title}</div>
              <div className="text-[11px] text-aura-muted leading-tight">{s.sub}</div>
            </motion.button>
          );
        })}
      </motion.div>
    </motion.div>
  );
}
