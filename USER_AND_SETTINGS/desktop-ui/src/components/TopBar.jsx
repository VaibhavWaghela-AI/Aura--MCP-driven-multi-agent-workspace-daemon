import React from "react";
import { motion } from "framer-motion";
import { Bell, Settings, Search, ChevronRight } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

const Metric = ({ label, value, color }) => (
  <div className="flex items-center gap-1.5" data-testid={`metric-${label.toLowerCase()}`}>
    <span className="text-[10.5px] uppercase tracking-[0.14em] text-aura-muted">{label}</span>
    <span className="text-[11.5px] font-medium" style={{ color }}>
      {value}
    </span>
  </div>
);

export default function TopBar({ mockMode, connected, metrics, onOpenSettings }) {
  const { currentUser } = useAuth();
  
  return (
    <motion.header
      initial={{ y: -12, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
      className="aura-glass flex items-center gap-4 px-4 h-14 rounded-2xl"
      data-testid="aura-top-bar"
    >
      {/* Brand */}
      <div className="flex items-center gap-2 min-w-[190px]">
        <div className="relative w-7 h-7 grid place-items-center rounded-md" style={{ background: "rgba(0,230,118,0.08)", border: "1px solid rgba(0,230,118,0.25)" }}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M12 3l7 18h-3.2l-1.4-3.6H9.6L8.2 21H5l7-18z" fill="#ffffff" />
            <path d="M10.4 14.4h3.2L12 10.1l-1.6 4.3z" fill="#0a0a0f" />
          </svg>
        </div>
        <span className="text-[13px] font-semibold aura-neon-text">AURA OS</span>
        <ChevronRight size={12} className="text-aura-muted" />
        <span className="text-[12.5px] text-aura-muted">Terminal</span>
      </div>

      {/* Search */}
      <div className="flex-1 max-w-[560px] mx-auto">
        <div
          className="aura-glass aura-input-glow flex items-center gap-2 px-3 h-9 rounded-xl transition-shadow"
          style={{ background: "rgba(0,0,0,0.35)" }}
        >
          <Search size={13} className="text-aura-muted" />
          <input
            data-testid="topbar-search-input"
            placeholder="Search anything…"
            className="flex-1 bg-transparent outline-none text-[12.5px] placeholder:text-aura-muted"
          />
          <div className="flex items-center gap-1">
            <span className="aura-key">Ctrl</span>
            <span className="aura-key">K</span>
          </div>
        </div>
      </div>

      {/* Metrics */}
      <div className="hidden md:flex items-center gap-4">
        <Metric label="CPU" value={`${metrics.cpu.toFixed(0)}%`} color="#e5e5e5" />
        <Metric label="GPU" value={`${metrics.gpu.toFixed(0)}%`} color="#d4d4d4" />
        <Metric label="RAM" value={`${metrics.ram.toFixed(1)} GB`} color="#a3a3a3" />
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2 pl-2">
        <div
          data-testid="connection-badge"
          className="flex items-center gap-1.5 px-2 h-7 rounded-lg"
          style={{
            background: connected ? "rgba(0,230,118,0.08)" : "rgba(255,86,120,0.08)",
            border: `1px solid ${connected ? "rgba(0,230,118,0.3)" : "rgba(255,86,120,0.3)"}`,
          }}
        >
          <span className="aura-badge-dot" style={{ background: connected ? "#ffffff" : "#555555", boxShadow: `0 0 10px ${connected ? "rgba(255,255,255,0.8)" : "rgba(85,85,85,0.8)"}` }} />
          <span className="text-[10.5px] tracking-wider uppercase" style={{ color: connected ? "#ffffff" : "#aaaaaa" }}>
            {mockMode ? "MOCK" : connected ? "LIVE" : "OFFLINE"}
          </span>
        </div>
        <button data-testid="topbar-notifications" className="w-8 h-8 grid place-items-center rounded-lg hover:bg-white/5 transition-colors">
          <Bell size={14} className="text-aura-muted" />
        </button>
        <button data-testid="topbar-settings" onClick={onOpenSettings} className="w-8 h-8 grid place-items-center rounded-lg hover:bg-white/5 transition-colors">
          <Settings size={14} className="text-aura-muted" />
        </button>
        <button
          onClick={onOpenSettings}
          data-testid="topbar-avatar"
          className="w-8 h-8 rounded-full overflow-hidden grid place-items-center font-semibold text-[12px] hover:ring-2 hover:ring-white/20 transition-all cursor-pointer"
          style={{ background: "linear-gradient(135deg,#ffffff,#a3a3a3)", color: "#000000" }}
          title="Account Profile"
        >
          {currentUser?.photoURL ? (
            <img src={currentUser.photoURL} alt="Profile" className="w-full h-full object-cover" />
          ) : (
            currentUser?.email ? currentUser.email.charAt(0).toUpperCase() : "U"
          )}
        </button>
      </div>
    </motion.header>
  );
}
