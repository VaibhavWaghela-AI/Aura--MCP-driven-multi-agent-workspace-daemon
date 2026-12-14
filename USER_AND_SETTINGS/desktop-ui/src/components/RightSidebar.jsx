import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LineChart, Line, ResponsiveContainer } from "recharts";
import {
  Activity,
  Clock,
  StickyNote,
  Pin,
  MoreHorizontal,
  FolderOpen,
  GitBranch,
  Cpu,
  Globe,
  ChevronRight,
  ChevronLeft,
  Lock,
  Layers,
  Bell,
  CheckCircle2,
  ListFilter,
  Database,
  Users,
  BookOpen,
  UserCheck,
  Brain,
  HardDrive
} from "lucide-react";

const Sparkline = ({ data, dataKey, color }) => (
  <div style={{ width: 90, height: 26 }}>
    <ResponsiveContainer>
      <LineChart data={data}>
        <Line
          type="monotone"
          dataKey={dataKey}
          stroke={color}
          strokeWidth={1.6}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  </div>
);

const Row = ({ label, value, color, data, dataKey }) => (
  <div className="flex items-center justify-between py-1.5" data-testid={`stat-row-${label.toLowerCase()}`}>
    <span className="text-[11.5px] tracking-wide text-aura-muted uppercase">{label}</span>
    <span className="text-[12px] font-medium" style={{ color }}>{value}</span>
    <Sparkline data={data} dataKey={dataKey} color={color} />
  </div>
);

const commands = [
  { icon: FolderOpen, color: "#e5e5e5", label: "List files in Desktop", t: "22:42" },
  { icon: GitBranch, color: "#d4d4d4", label: "Git status", t: "22:41" },
  { icon: Cpu, color: "#a3a3a3", label: "Show system overview", t: "22:40" },
  { icon: Globe, color: "#737373", label: "Open browser", t: "22:38" },
];

export default function RightSidebar({ open, onToggle, metrics, history, activeView }) {
  const isBrowserView = activeView === "browser";
  const isMemoryView = activeView === "memory";

  return (
    <>
      {/* Toggle rail */}
      <button
        onClick={onToggle}
        data-testid="right-sidebar-toggle"
        className="aura-glass w-7 h-16 grid place-items-center rounded-l-xl rounded-r-none border-r-0 shrink-0 hover:bg-white/5"
        title={open ? "Hide panel" : "Show panel"}
      >
        {open ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.aside
            key="right-sidebar"
            initial={{ x: 40, opacity: 0, width: 0 }}
            animate={{ x: 0, opacity: 1, width: 300 }}
            exit={{ x: 40, opacity: 0, width: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            className="aura-scroll overflow-y-auto overflow-x-hidden shrink-0"
            data-testid="right-sidebar"
          >
            <div className="flex flex-col gap-3 pl-1 pr-0 pb-2">
              {isMemoryView ? (
                <>
                  {/* Card 1: Memory Health */}
                  <div className="aura-glass rounded-2xl p-4 border border-white/10" data-testid="card-memory-health">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Brain size={14} className="text-emerald-400" />
                        <span className="text-[12px] font-bold tracking-wider uppercase text-white">MEMORY HEALTH</span>
                      </div>
                      <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Excellent
                      </span>
                    </div>

                    <div className="flex flex-col items-center justify-center py-2">
                      <div className="relative w-24 h-24 flex items-center justify-center">
                        <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                          <path
                            className="text-white/10"
                            strokeWidth="3.5"
                            stroke="currentColor"
                            fill="none"
                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                          />
                          <path
                            className="text-emerald-400"
                            strokeDasharray="98, 100"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            stroke="currentColor"
                            fill="none"
                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-xl font-bold text-white leading-none">98%</span>
                          <span className="text-[9.5px] font-medium text-emerald-400 mt-0.5">Healthy</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-aura-muted text-center mt-3">
                        Memory system is running optimally.
                      </p>
                    </div>
                  </div>

                  {/* Card 2: Memory Stats */}
                  <div className="aura-glass rounded-2xl p-4 border border-white/10" data-testid="card-memory-stats">
                    <div className="flex items-center justify-between mb-3 border-b border-white/5 pb-2">
                      <span className="text-[12px] font-bold tracking-wider uppercase text-white">MEMORY STATS</span>
                    </div>

                    <div className="space-y-3 text-[12px]">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Database size={14} className="text-emerald-400" />
                          <span className="text-white/90">Total Memories</span>
                        </div>
                        <span className="font-bold text-white">154</span>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Users size={14} className="text-cyan-400" />
                          <span className="text-white/90">Active Sessions</span>
                        </div>
                        <span className="font-bold text-white">42</span>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <BookOpen size={14} className="text-purple-400" />
                          <span className="text-white/90">Documents Indexed</span>
                        </div>
                        <span className="font-bold text-white">31</span>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <UserCheck size={14} className="text-amber-400" />
                          <span className="text-white/90">User Preferences</span>
                        </div>
                        <span className="font-bold text-amber-400">12</span>
                      </div>
                    </div>
                  </div>

                  {/* Card 3: Storage */}
                  <div className="aura-glass rounded-2xl p-4 border border-white/10" data-testid="card-memory-storage">
                    <div className="flex items-center justify-between mb-3 border-b border-white/5 pb-2">
                      <span className="text-[12px] font-bold tracking-wider uppercase text-white">STORAGE</span>
                    </div>

                    <div className="space-y-3.5 text-[11.5px]">
                      <div>
                        <div className="flex justify-between mb-1.5">
                          <span className="text-aura-muted">10.8 GB / 16 GB Used</span>
                          <span className="text-white font-bold">68%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full bg-emerald-400 transition-all duration-300" style={{ width: "68%" }} />
                        </div>
                      </div>

                      <div className="pt-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-aura-muted">Embedding Index</span>
                          <span className="text-[10.5px] text-emerald-400 flex items-center gap-1 font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Healthy
                          </span>
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between mb-1.5">
                          <span className="text-aura-muted">Compression</span>
                          <span className="text-purple-400 font-bold">92%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full bg-purple-500 transition-all duration-300" style={{ width: "92%" }} />
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : isBrowserView ? (
                <>
                  {/* Card 1: Active Browser Session */}
                  <div className="aura-glass rounded-2xl p-3.5" data-testid="card-browser-session">
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-center gap-2">
                        <Globe size={14} className="text-emerald-400" />
                        <span className="text-[12.5px] font-medium text-white">Browser Session</span>
                      </div>
                      <span className="flex items-center gap-1 text-[10.5px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Active
                      </span>
                    </div>

                    <div className="space-y-2 text-[11.5px]">
                      <div className="flex justify-between py-1 border-b border-white/5">
                        <span className="text-aura-muted">Current URL</span>
                        <span className="text-white font-mono truncate max-w-[160px]">openai.com</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-white/5">
                        <span className="text-aura-muted">Connection</span>
                        <span className="text-emerald-400 font-medium flex items-center gap-1">
                          <Lock size={11} /> Secured TLS
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-white/5">
                        <span className="text-aura-muted">AI Controller</span>
                        <span className="text-white/90 font-medium">Browsing</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-aura-muted">Session Time</span>
                        <span className="text-white font-mono">02m 31s</span>
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Session Queue */}
                  <div className="aura-glass rounded-2xl p-3.5" data-testid="card-session-queue">
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-center gap-2">
                        <Layers size={14} className="text-white" />
                        <span className="text-[12.5px] font-medium text-white">Session Queue</span>
                      </div>
                      <span className="text-[10.5px] text-aura-muted font-mono">2 Running</span>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-[11px] mb-1">
                          <span className="text-white/80 font-medium truncate max-w-[170px]">Research React UI libraries</span>
                          <span className="text-emerald-400 font-mono text-[10.5px]">82%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full bg-emerald-400 transition-all duration-300" style={{ width: "82%" }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-[11px] mb-1">
                          <span className="text-white/80 font-medium truncate max-w-[170px]">Compare pricing plans</span>
                          <span className="text-cyan-400 font-mono text-[10.5px]">45%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full bg-cyan-400 transition-all duration-300" style={{ width: "45%" }} />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card 3: Recent Browser Notifications */}
                  <div className="aura-glass rounded-2xl p-3.5" data-testid="card-browser-alerts">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Bell size={14} className="text-white" />
                        <span className="text-[12.5px] font-medium text-white">Browser Activity</span>
                      </div>
                      <MoreHorizontal size={14} className="text-aura-muted" />
                    </div>

                    <div className="flex flex-col divide-y divide-white/5 text-[11.5px]">
                      <div className="py-2 flex items-start justify-between gap-2">
                        <div>
                          <div className="text-white/90 font-medium">Page load completed</div>
                          <div className="text-[10.5px] text-aura-muted font-mono">openai.com</div>
                        </div>
                        <span className="text-[10px] text-aura-muted shrink-0">10s ago</span>
                      </div>

                      <div className="py-2 flex items-start justify-between gap-2">
                        <div>
                          <div className="text-white/90 font-medium">DOM elements distilled</div>
                          <div className="text-[10.5px] text-aura-muted font-mono">142 nodes indexed</div>
                        </div>
                        <span className="text-[10px] text-aura-muted shrink-0">45s ago</span>
                      </div>

                      <div className="py-2 flex items-start justify-between gap-2">
                        <div>
                          <div className="text-white/90 font-medium">Summary extracted</div>
                          <div className="text-[10.5px] text-aura-muted font-mono">Key announcements</div>
                        </div>
                        <span className="text-[10px] text-aura-muted shrink-0">1m ago</span>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* System Health */}
                  <div className="aura-glass rounded-2xl p-3.5" data-testid="card-system-health">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Activity size={14} className="text-emerald-400" />
                        <span className="text-[12.5px] font-semibold text-white">System Health</span>
                      </div>
                      <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Excellent
                      </span>
                    </div>

                    <div className="space-y-2 text-[11.5px]">
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-aura-muted">CPU</span>
                          <span className="text-white font-mono font-medium">{metrics.cpu.toFixed(0)}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full bg-indigo-500 transition-all duration-300" style={{ width: `${metrics.cpu}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-aura-muted">RAM</span>
                          <span className="text-white font-mono font-medium">{metrics.ram.toFixed(1)} GB</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full bg-emerald-400 transition-all duration-300" style={{ width: `${(metrics.ram / 16) * 100}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-aura-muted">GPU</span>
                          <span className="text-white font-mono font-medium">{metrics.gpu.toFixed(0)}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full bg-purple-500 transition-all duration-300" style={{ width: `${metrics.gpu}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-aura-muted">Battery</span>
                          <span className="text-white font-mono font-medium">82%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full bg-cyan-400 transition-all duration-300" style={{ width: "82%" }} />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Running Services */}
                  <div className="aura-glass rounded-2xl p-3.5" data-testid="card-running-services">
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-white/80" />
                        <span className="text-[12.5px] font-semibold text-white">Running Services</span>
                      </div>
                      <span className="text-[10px] text-aura-muted font-mono">18 Active</span>
                    </div>

                    <div className="space-y-2 text-[11.5px]">
                      <div className="flex items-center justify-between py-1 border-b border-white/5">
                        <span className="text-white/80">Windows Update</span>
                        <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Running
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-white/5">
                        <span className="text-white/80">Security Center</span>
                        <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Running
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-white/5">
                        <span className="text-white/80">Windows Defender</span>
                        <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Running
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1">
                        <span className="text-white/80">Aura Service</span>
                        <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Running
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* System Notifications */}
                  <div className="aura-glass rounded-2xl p-3.5" data-testid="card-system-notifications">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Bell size={14} className="text-white/80" />
                        <span className="text-[12.5px] font-semibold text-white">Notifications</span>
                      </div>
                    </div>

                    <div className="flex flex-col divide-y divide-white/5 text-[11.5px]">
                      <div className="py-2 flex items-start justify-between gap-2">
                        <div>
                          <div className="text-white/90 font-medium">Windows Update available</div>
                          <div className="text-[10.5px] text-aura-muted">Ready to install</div>
                        </div>
                        <span className="text-[10px] text-aura-muted shrink-0">2h ago</span>
                      </div>

                      <div className="py-2 flex items-start justify-between gap-2">
                        <div>
                          <div className="text-white/90 font-medium">Backup recommended</div>
                          <div className="text-[10.5px] text-aura-muted">Weekly scheduled check</div>
                        </div>
                        <span className="text-[10px] text-aura-muted shrink-0">5h ago</span>
                      </div>

                      <div className="py-2 flex items-start justify-between gap-2">
                        <div>
                          <div className="text-white/90 font-medium">System optimized</div>
                          <div className="text-[10.5px] text-emerald-400">1.2 GB RAM freed</div>
                        </div>
                        <span className="text-[10px] text-aura-muted shrink-0">10m ago</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
