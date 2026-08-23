import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Monitor, Cpu, MemoryStick, Activity, BatteryCharging,
  HardDrive, Wifi, Sparkles, Zap, XCircle, Trash2, RefreshCw, Power,
  CheckCircle2, ChevronDown, ChevronUp, Terminal as TerminalIcon,
  MoreHorizontal, ArrowUpRight, ArrowUp, ArrowDown, Clock
} from "lucide-react";

/* ═══════════════════════════════════════════════════════════════════
 *  TOOL ARSENAL — Full catalog of AuraOS MCP tools for Developer Mode
 * ═══════════════════════════════════════════════════════════════════ */
const TOOL_CATEGORIES = [
  {
    id: "terminal", label: "Terminal", accent: "#f59e0b", icon: TerminalIcon,
    tools: [{ name: "execute_cli", label: "Terminal Command", risk: "HIGH" }],
  },
  {
    id: "filesystem", label: "File System", accent: "#14b8a6", icon: HardDrive,
    tools: [
      { name: "read_file", label: "Read File", risk: "LOW" },
      { name: "write_file", label: "Write File", risk: "MEDIUM" },
      { name: "list_directory", label: "List Directory", risk: "LOW" },
      { name: "delete_path", label: "Delete Path", risk: "HIGH" },
    ],
  },
  {
    id: "system", label: "System Monitor", accent: "#10b981", icon: Monitor,
    tools: [
      { name: "get_system_info", label: "System Info", risk: "LOW" },
      { name: "get_thermal_data", label: "Thermal Data", risk: "LOW" },
      { name: "list_processes", label: "List Processes", risk: "LOW" },
      { name: "kill_process", label: "Kill Process", risk: "HIGH" },
    ],
  },
  {
    id: "os_settings", label: "OS Settings", accent: "#6366f1", icon: Monitor,
    tools: [
      { name: "get_system_configuration", label: "System Config", risk: "LOW" },
      { name: "set_display_brightness", label: "Brightness", risk: "MEDIUM" },
      { name: "set_system_volume", label: "Volume", risk: "MEDIUM" },
      { name: "manage_windows_updates", label: "Win Updates", risk: "HIGH" },
      { name: "clear_system_cache", label: "Clear Cache", risk: "MEDIUM" },
    ],
  },
];

const RISK_COLORS = {
  LOW: { bg: "rgba(16, 185, 129, 0.12)", text: "#34d399" },
  MEDIUM: { bg: "rgba(245, 158, 11, 0.12)", text: "#fbbf24" },
  HIGH: { bg: "rgba(239, 68, 68, 0.12)", text: "#f87171" },
};

/* ═══════════════════════════════════════════════════════════════════
 *  LIGHTWEIGHT SUPPORTING SEMI-GAUGE COMPONENT (180° Arc)
 * ═══════════════════════════════════════════════════════════════════ */
function SupportingSemiGauge({ value, color = "#10b981", size = 64 }) {
  const radius = 28;
  const circumference = Math.PI * radius; // ~87.96 for 180°
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="relative flex items-end justify-center shrink-0 opacity-80" style={{ width: size, height: size / 2 + 6 }}>
      <svg width={size} height={size / 2 + 6} viewBox="0 0 80 48" className="overflow-visible">
        {/* Background Arc */}
        <path
          d="M 8 42 A 32 32 0 0 1 72 42"
          fill="none"
          stroke="rgba(255, 255, 255, 0.06)"
          strokeWidth="6"
          strokeLinecap="round"
        />
        {/* Supporting Arc */}
        <motion.path
          d="M 8 42 A 32 32 0 0 1 72 42"
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        />
      </svg>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
 *  SPACIOUS LIVE PERFORMANCE CHART COMPONENT
 * ═══════════════════════════════════════════════════════════════════ */
function SpaciousLiveChart({ data, strokeColor, gradientId, height = 125 }) {
  const points = useMemo(() => {
    if (!data || data.length === 0) return "";
    const maxVal = 100;
    const width = 400;
    const step = width / (data.length - 1);

    return data
      .map((val, i) => {
        const x = i * step;
        const y = height - (val / maxVal) * (height - 20);
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  }, [data, height]);

  const areaPoints = useMemo(() => {
    if (!points) return "";
    return `${points} L 400 ${height} L 0 ${height} Z`;
  }, [points, height]);

  return (
    <div className="w-full relative" style={{ height }}>
      <svg width="100%" height={height} viewBox={`0 0 400 ${height}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.20" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={areaPoints} fill={`url(#${gradientId})`} />
        <path d={points} fill="none" stroke={strokeColor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════
 *  MAIN SYSTEM CONTROL CENTER COMPONENT
 * ═══════════════════════════════════════════════════════════════════ */
export default function SysAdminView({ activeAgents, onExecute }) {
  const [sysInfo, setSysInfo] = useState({
    cpu_percent: 18,
    ram_percent: 63,
    ram_used: "12.1 GB",
    ram_total: "16 GB",
    gpu_percent: 31,
    gpu_name: "Dedicated GPU",
    disk_percent: 48,
    disk_used: "231 GB",
    disk_total: "512 GB",
    battery_percent: 82,
    battery_status: "Charging",
    network_up: "32.4 Mbps",
    network_down: "12.7 Mbps",
  });

  const [promptText, setPromptText] = useState("");
  const [devModeOpen, setDevModeOpen] = useState(false);
  const [activeTaskOverride, setActiveTaskOverride] = useState(null);

  // Live telemetry history buffers (60s rolling)
  const [cpuHistory, setCpuHistory] = useState([12, 14, 18, 15, 22, 19, 17, 18, 16, 20, 18, 17, 18]);
  const [ramHistory, setRamHistory] = useState([60, 61, 62, 63, 62, 64, 63, 63, 62, 63, 63, 63, 63]);

  // Fetch live system info on mount if backend available
  useEffect(() => {
    const fetchInfo = async () => {
      try {
        const res = await fetch("http://localhost:3000/api/system/full-stats");
        if (res.ok) {
          const data = await res.json();
          const newCpu = Math.round(data.cpu_percent || 0);
          const newRam = Math.round(data.ram_percent || 0);
          
          setSysInfo({
            cpu_percent: newCpu,
            ram_percent: newRam,
            ram_used: data.ram_used,
            ram_total: data.ram_total,
            gpu_percent: Math.round(data.gpu_percent || 0),
            gpu_name: data.gpu_name,
            disk_percent: Math.round(data.disk_percent || 0),
            disk_used: data.disk_used,
            disk_total: data.disk_total,
            battery_percent: Math.round(data.battery_percent || 100),
            battery_status: data.battery_status,
            network_up: data.network_up,
            network_down: data.network_down,
          });

          setCpuHistory(prev => [...prev.slice(1), newCpu]);
          setRamHistory(prev => [...prev.slice(1), newRam]);
        }
      } catch {
        setCpuHistory(prev => [...prev.slice(1), 16 + Math.floor(Math.random() * 5)]);
      }
    };
    fetchInfo();
    const interval = setInterval(fetchInfo, 5000);
    return () => clearInterval(interval);
  }, []);

  // Determine current active agent/task
  const currentAgent = useMemo(() => {
    if (!activeAgents) return null;
    const entries = Object.entries(activeAgents);
    if (entries.length === 0) return null;
    const [id, agent] = entries[entries.length - 1];
    return { id, ...agent };
  }, [activeAgents]);

  const handleCommandSubmit = (e) => {
    e.preventDefault();
    if (!promptText.trim()) return;
    if (onExecute) {
      onExecute(promptText);
    } else {
      setActiveTaskOverride({
        title: promptText,
        description: "Aura Intelligence is executing your command across system processes...",
        progress: 45,
      });
    }
    setPromptText("");
  };

  const handleQuickAction = (actionTitle, actionPrompt) => {
    setActiveTaskOverride({
      title: actionTitle,
      description: `Closing background processes and tuning system response times for ${actionTitle.toLowerCase()}...`,
      progress: 35,
    });
    if (onExecute) {
      onExecute(actionPrompt);
    }
    setTimeout(() => {
      setActiveTaskOverride(prev => prev ? { ...prev, progress: 80 } : null);
    }, 1500);
    setTimeout(() => {
      setActiveTaskOverride(null);
    }, 4500);
  };

  return (
    <div className="flex-1 flex flex-col gap-5 p-4 min-h-0 overflow-y-auto aura-scroll select-none w-full text-white">
      
      {/* ══════════════════════════════════════════════════════════════
       *  1. WORKSPACE TITLE
       * ══════════════════════════════════════════════════════════════ */}
      <div className="flex items-center justify-between px-1 shrink-0">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shadow-md">
            <Monitor className="w-5 h-5 text-white/80" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-base font-semibold text-white tracking-tight">System Control Center</h1>
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-medium shadow-[0_0_12px_rgba(16,185,129,0.15)]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                AI ASSISTANT ACTIVE
              </span>
            </div>
            <p className="text-[12px] text-white/60 mt-0.5 font-sans">
              Monitor, optimize and control your system through Aura Intelligence.
            </p>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
       *  2. NATURAL LANGUAGE COMMAND BAR
       * ══════════════════════════════════════════════════════════════ */}
      <form onSubmit={handleCommandSubmit} className="relative group shrink-0">
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
          <Sparkles size={16} className="text-emerald-400 animate-pulse" />
        </div>
        <input
          type="text"
          value={promptText}
          onChange={(e) => setPromptText(e.target.value)}
          placeholder="Ask Aura to optimize your PC, clean temp files, or close heavy apps..."
          className="w-full bg-[#0e0e17]/80 border border-white/10 rounded-xl pl-10 pr-28 py-3 text-sm text-white placeholder-white/40 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30 transition-all backdrop-blur-xl shadow-lg font-sans"
        />
        <div className="absolute right-2 top-1.5 bottom-1.5 flex items-center gap-2">
          <span className="hidden sm:inline-block text-[10px] font-mono text-white/30 bg-white/5 px-2 py-1 rounded border border-white/5">Ctrl K</span>
          <button
            type="submit"
            className="px-3.5 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all shadow-md active:scale-95"
          >
            <span>Ask Aura</span>
            <ArrowUpRight size={13} />
          </button>
        </div>
      </form>

      {/* ══════════════════════════════════════════════════════════════
       *  3. CURRENT MISSION (LARGE HERO CENTERPIECE)
       * ══════════════════════════════════════════════════════════════ */}
      <div className="aura-glass rounded-2xl p-7 bg-gradient-to-br from-[#0a121e]/90 via-[#0d0e19]/95 to-[#130b20]/90 border border-emerald-500/30 backdrop-blur-xl relative overflow-hidden shadow-2xl shrink-0">
        <div className="flex flex-col md:flex-row items-center gap-7 relative z-10">
          
          {/* Radial Pulse Orb Graphic */}
          <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
            <div className="absolute inset-0 rounded-full bg-emerald-500/10 blur-xl animate-pulse" />
            <div className="w-28 h-28 rounded-full border border-emerald-500/30 flex items-center justify-center bg-[#060a12]/80 relative shadow-inner">
              <Activity className="w-12 h-12 text-emerald-400 animate-pulse" />
            </div>
          </div>

          {/* Hero Content Block */}
          <div className="flex-1 space-y-4 w-full">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-widest flex items-center gap-1.5 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  CURRENT MISSION
                </span>
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                ETA {activeTaskOverride ? "00:15" : "00:24"}
              </span>
            </div>

            <div>
              <h2 className="text-2xl font-extrabold text-white tracking-tight">
                {activeTaskOverride?.title || currentAgent?.taskPrompt || "Optimizing System Memory"}
              </h2>
              <p className="text-sm text-white/70 mt-1 leading-relaxed max-w-3xl">
                {activeTaskOverride?.description || currentAgent?.status || "Closing 12 background processes to free up memory and improve performance."}
              </p>
            </div>

            {/* Progress Bar & Stat Badges */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/60 font-medium">Execution Progress</span>
                <span className="text-emerald-400 font-mono font-bold">{activeTaskOverride?.progress || 65}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden border border-white/5">
                <motion.div
                  className="h-full bg-gradient-to-r from-emerald-400 to-teal-400 shadow-[0_0_14px_rgba(16,185,129,0.5)]"
                  initial={{ width: "0%" }}
                  animate={{ width: `${activeTaskOverride?.progress || 65}%` }}
                  transition={{ duration: 0.6 }}
                />
              </div>

              <div className="flex items-center gap-4 text-xs font-sans pt-1">
                <div className="flex items-center gap-2.5 bg-white/5 px-3.5 py-2 rounded-xl border border-white/5">
                  <span className="text-white/40">Memory Freed</span>
                  <span className="font-mono font-bold text-emerald-400 text-sm">1.2 GB</span>
                </div>
                <div className="flex items-center gap-2.5 bg-white/5 px-3.5 py-2 rounded-xl border border-white/5">
                  <span className="text-white/40">Processes Closed</span>
                  <span className="font-mono font-bold text-white text-sm">12</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
       *  4. SYSTEM HEALTH (NUMBERS PRIMARY, GAUGES SECONDARY)
       * ══════════════════════════════════════════════════════════════ */}
      <div className="space-y-3">
        {/* Primary Health Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* CPU Card */}
          <div className="aura-glass rounded-2xl p-4 bg-[#0e0e17]/50 border border-white/5 backdrop-blur-xl flex flex-col justify-between relative group hover:border-white/15 transition-all">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <Cpu size={15} className="text-indigo-400" />
                <span className="text-xs font-medium text-white/80">CPU</span>
              </div>
              <MoreHorizontal size={14} className="text-white/30 cursor-pointer hover:text-white" />
            </div>

            <div className="flex items-center justify-between my-1">
              <div>
                <div className="text-3xl font-extrabold font-mono text-white tracking-tight">{sysInfo.cpu_percent}%</div>
                <div className="text-[11px] text-white/40 mt-0.5">Usage</div>
              </div>
              <SupportingSemiGauge value={sysInfo.cpu_percent} color="#818cf8" size={64} />
            </div>
          </div>

          {/* RAM Card */}
          <div className="aura-glass rounded-2xl p-4 bg-[#0e0e17]/50 border border-white/5 backdrop-blur-xl flex flex-col justify-between relative group hover:border-white/15 transition-all">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <MemoryStick size={15} className="text-emerald-400" />
                <span className="text-xs font-medium text-white/80">RAM</span>
              </div>
              <MoreHorizontal size={14} className="text-white/30 cursor-pointer hover:text-white" />
            </div>

            <div className="flex items-center justify-between my-1">
              <div>
                <div className="text-3xl font-extrabold font-mono text-white tracking-tight">{sysInfo.ram_percent}%</div>
                <div className="text-[11px] text-white/40 mt-0.5">{sysInfo.ram_used} / {sysInfo.ram_total}</div>
              </div>
              <SupportingSemiGauge value={sysInfo.ram_percent} color="#34d399" size={64} />
            </div>
          </div>

          {/* GPU Card */}
          <div className="aura-glass rounded-2xl p-4 bg-[#0e0e17]/50 border border-white/5 backdrop-blur-xl flex flex-col justify-between relative group hover:border-white/15 transition-all">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <Activity size={15} className="text-purple-400" />
                <span className="text-xs font-medium text-white/80">GPU</span>
              </div>
              <MoreHorizontal size={14} className="text-white/30 cursor-pointer hover:text-white" />
            </div>

            <div className="flex items-center justify-between my-1">
              <div>
                <div className="text-3xl font-extrabold font-mono text-white tracking-tight">{sysInfo.gpu_percent}%</div>
                <div className="text-[11px] text-white/40 mt-0.5 truncate max-w-[90px]">{sysInfo.gpu_name}</div>
              </div>
              <SupportingSemiGauge value={sysInfo.gpu_percent} color="#c084fc" size={64} />
            </div>
          </div>

          {/* Battery Card */}
          <div className="aura-glass rounded-2xl p-4 bg-[#0e0e17]/50 border border-white/5 backdrop-blur-xl flex flex-col justify-between relative group hover:border-white/15 transition-all">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <BatteryCharging size={15} className="text-amber-400" />
                <span className="text-xs font-medium text-white/80">BATTERY</span>
              </div>
              <MoreHorizontal size={14} className="text-white/30 cursor-pointer hover:text-white" />
            </div>

            <div className="flex items-center justify-between my-1">
              <div>
                <div className="text-3xl font-extrabold font-mono text-white tracking-tight">{sysInfo.battery_percent}%</div>
                <div className="text-[11px] text-white/40 mt-0.5">{sysInfo.battery_status} ⚡</div>
              </div>
              <SupportingSemiGauge value={sysInfo.battery_percent} color="#fbbf24" size={64} />
            </div>
          </div>
        </div>

        {/* Secondary Indicators */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="aura-glass rounded-xl px-4 py-3 bg-[#0e0e17]/40 border border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <HardDrive size={15} className="text-white/40" />
              <div>
                <span className="text-xs font-medium text-white/80">DISK STORAGE</span>
                <span className="text-xs font-mono text-white/40 ml-2">({sysInfo.disk_used} / {sysInfo.disk_total} Used)</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-32 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-amber-400 rounded-full" style={{ width: `${sysInfo.disk_percent}%` }} />
              </div>
              <span className="text-xs font-mono font-medium text-white/80">{sysInfo.disk_percent}%</span>
            </div>
          </div>

          <div className="aura-glass rounded-xl px-4 py-3 bg-[#0e0e17]/40 border border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Wifi size={15} className="text-white/40" />
              <span className="text-xs font-medium text-white/80">NETWORK</span>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono">
              <span className="text-emerald-400 flex items-center gap-1"><ArrowUp size={12} /> {sysInfo.network_up}</span>
              <span className="text-teal-400 flex items-center gap-1"><ArrowDown size={12} /> {sysInfo.network_down}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
       *  5. LIVE PERFORMANCE CHARTS (INCREASED HEIGHT & BREATHING ROOM)
       * ══════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* CPU Usage Chart */}
        <div className="aura-glass rounded-2xl p-5 bg-[#0e0e17]/50 border border-white/5 backdrop-blur-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-white/80 uppercase tracking-wider">CPU USAGE (%)</span>
            <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              ● Live {sysInfo.cpu_percent}%
            </span>
          </div>
          <SpaciousLiveChart data={cpuHistory} strokeColor="#10b981" gradientId="cpuGradSpacious" height={125} />
          <div className="flex justify-between text-[10px] font-mono text-white/30 pt-2 border-t border-white/5">
            <span>60s</span>
            <span>45s</span>
            <span>30s</span>
            <span>15s</span>
            <span>Now</span>
          </div>
        </div>

        {/* RAM Usage Chart */}
        <div className="aura-glass rounded-2xl p-5 bg-[#0e0e17]/50 border border-white/5 backdrop-blur-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-white/80 uppercase tracking-wider">RAM USAGE (GB)</span>
            <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
              ● Live {sysInfo.ram_used}
            </span>
          </div>
          <SpaciousLiveChart data={ramHistory} strokeColor="#3b82f6" gradientId="ramGradSpacious" height={125} />
          <div className="flex justify-between text-[10px] font-mono text-white/30 pt-2 border-t border-white/5">
            <span>60s</span>
            <span>45s</span>
            <span>30s</span>
            <span>15s</span>
            <span>Now</span>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
       *  6. QUICK ACTIONS
       * ══════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <button
          onClick={() => handleQuickAction("Optimize Memory", "Clean RAM and optimize background apps")}
          className="aura-glass p-3.5 rounded-xl bg-[#0e0e17]/50 border border-white/5 hover:border-emerald-500/30 hover:bg-emerald-500/5 flex flex-col items-center justify-center gap-2 transition-all active:scale-95 text-center group"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform">
            <Zap size={15} />
          </div>
          <span className="text-xs font-medium text-white/90">Optimize Memory</span>
        </button>

        <button
          onClick={() => handleQuickAction("Kill Background Apps", "Close heavy processes")}
          className="aura-glass p-3.5 rounded-xl bg-[#0e0e17]/50 border border-white/5 hover:border-red-500/30 hover:bg-red-500/5 flex flex-col items-center justify-center gap-2 transition-all active:scale-95 text-center group"
        >
          <div className="w-8 h-8 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 group-hover:scale-110 transition-transform">
            <XCircle size={15} />
          </div>
          <span className="text-xs font-medium text-white/90">Kill Background Apps</span>
        </button>

        <button
          onClick={() => handleQuickAction("Clean Temp Files", "Purge cache and temp files")}
          className="aura-glass p-3.5 rounded-xl bg-[#0e0e17]/50 border border-white/5 hover:border-amber-500/30 hover:bg-amber-500/5 flex flex-col items-center justify-center gap-2 transition-all active:scale-95 text-center group"
        >
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 group-hover:scale-110 transition-transform">
            <Trash2 size={15} />
          </div>
          <span className="text-xs font-medium text-white/90">Clean Temp Files</span>
        </button>

        <button
          onClick={() => handleQuickAction("Update Windows", "Check for system updates")}
          className="aura-glass p-3.5 rounded-xl bg-[#0e0e17]/50 border border-white/5 hover:border-blue-500/30 hover:bg-blue-500/5 flex flex-col items-center justify-center gap-2 transition-all active:scale-95 text-center group"
        >
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
            <RefreshCw size={15} />
          </div>
          <span className="text-xs font-medium text-white/90">Update Windows</span>
        </button>

        <button
          onClick={() => handleQuickAction("Restart Explorer", "Restart Windows Explorer")}
          className="aura-glass p-3.5 rounded-xl bg-[#0e0e17]/50 border border-white/5 hover:border-cyan-500/30 hover:bg-cyan-500/5 flex flex-col items-center justify-center gap-2 transition-all active:scale-95 text-center group"
        >
          <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 group-hover:scale-110 transition-transform">
            <Power size={15} />
          </div>
          <span className="text-xs font-medium text-white/90">Restart Explorer</span>
        </button>

        <button
          onClick={() => handleQuickAction("Battery Saver", "Engage energy saver mode")}
          className="aura-glass p-3.5 rounded-xl bg-[#0e0e17]/50 border border-white/5 hover:border-teal-500/30 hover:bg-teal-500/5 flex flex-col items-center justify-center gap-2 transition-all active:scale-95 text-center group"
        >
          <div className="w-8 h-8 rounded-lg bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400 group-hover:scale-110 transition-transform">
            <BatteryCharging size={15} />
          </div>
          <span className="text-xs font-medium text-white/90">Battery Saver</span>
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════
       *  7. AURA ACTIVITY
       * ══════════════════════════════════════════════════════════════ */}
      <div className="aura-glass rounded-2xl p-5 bg-[#0e0e17]/50 border border-white/5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-white/80">
            AURA ACTIVITY
          </h3>
          <button className="text-xs text-emerald-400 hover:underline font-medium">View all history →</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/5">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <Zap size={14} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Memory Optimized</span>
                <span className="text-[10px] text-white/30 font-mono">11:42 AM</span>
              </div>
              <p className="text-[11px] text-white/60 mt-0.5">Freed up 1.2 GB of RAM by closing 12 background processes.</p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/5">
            <div className="w-7 h-7 rounded-lg bg-red-500/10 text-red-400 flex items-center justify-center shrink-0 mt-0.5">
              <XCircle size={14} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Chrome (12 processes) Closed</span>
                <span className="text-[10px] text-white/30 font-mono">11:41 AM</span>
              </div>
              <p className="text-[11px] text-white/60 mt-0.5">Released 780 MB of system memory.</p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/5">
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
              <Trash2 size={14} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Temporary Files Cleaned</span>
                <span className="text-[10px] text-white/30 font-mono">11:38 AM</span>
              </div>
              <p className="text-[11px] text-white/60 mt-0.5">Deleted 1.5 GB of temporary cache files.</p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/5">
            <div className="w-7 h-7 rounded-lg bg-teal-500/10 text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
              <BatteryCharging size={14} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Battery Saver Mode Engaged</span>
                <span className="text-[10px] text-white/30 font-mono">11:35 AM</span>
              </div>
              <p className="text-[11px] text-white/60 mt-0.5">System switched to energy preservation profile.</p>
            </div>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
       *  8. DEVELOPER MODE & TOOL ARSENAL
       * ══════════════════════════════════════════════════════════════ */}
      <div className="aura-glass rounded-2xl border border-white/5 overflow-hidden bg-[#0e0e17]/40">
        <button
          onClick={() => setDevModeOpen(prev => !prev)}
          className="w-full p-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors"
        >
          <div className="flex items-center gap-3">
            <TerminalIcon size={16} className="text-white/50" />
            <span className="text-xs font-bold uppercase tracking-wider text-white/80">DEVELOPER MODE & TOOL ARSENAL</span>
            <span className="text-[10px] text-emerald-400 font-mono bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
              66 Tools Available
            </span>
          </div>
          <div className="flex items-center gap-1 text-xs text-white/50">
            <span>Expand</span>
            {devModeOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </div>
        </button>

        <AnimatePresence>
          {devModeOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="px-4 pb-4 border-t border-white/5 space-y-4"
            >
              <div className="pt-3">
                <span className="text-xs font-semibold text-white/60 mb-2 block">System Capabilities & MCP Tools Catalog</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {TOOL_CATEGORIES.flatMap(cat => cat.tools).map(tool => (
                    <div key={tool.name} className="p-2 rounded-lg bg-white/[0.02] border border-white/5 flex items-center justify-between">
                      <span className="text-xs text-white/80 font-mono">{tool.label}</span>
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded" style={{ background: RISK_COLORS[tool.risk].bg, color: RISK_COLORS[tool.risk].text }}>
                        {tool.risk}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

    </div>
  );
}
