import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Brain,
  Sparkles,
  Settings,
  Database,
  Target,
  Users,
  Calendar,
  BookOpen,
  UserCheck,
  Github,
  Globe,
  Code,
  FileText,
  ArrowUpRight,
  ChevronDown
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line
} from "recharts";

// ── Usage Area Chart Mock Data ──────────────────────────────────────
const usageData = [
  { time: "12 AM", usage: 22 },
  { time: "2 AM", usage: 35 },
  { time: "4 AM", usage: 58 },
  { time: "6 AM", usage: 40 },
  { time: "8 AM", usage: 48 },
  { time: "10 AM", usage: 72 },
  { time: "12 PM", usage: 60 },
  { time: "2 PM", usage: 85 },
  { time: "4 PM", usage: 70 },
  { time: "6 PM", usage: 52 },
  { time: "8 PM", usage: 58 },
  { time: "10 PM", usage: 42 },
  { time: "12 AM", usage: 20 },
];

// ── Distribution Donut Mock Data ─────────────────────────────────────
const distributionData = [
  { name: "Episodic Memory", value: 68, color: "#10b981", count: "105" },
  { name: "Knowledge Base", value: 22, color: "#0284c7", count: "34" },
  { name: "User Preferences", value: 10, color: "#f59e0b", count: "15" },
];

// ── Category Sparklines Data ─────────────────────────────────────────
const episodicSparkline = [
  { v: 10 }, { v: 18 }, { v: 14 }, { v: 25 }, { v: 22 }, { v: 35 }, { v: 30 }, { v: 42 }, { v: 38 }, { v: 50 }
];

const knowledgeSparkline = [
  { v: 12 }, { v: 20 }, { v: 18 }, { v: 28 }, { v: 25 }, { v: 32 }, { v: 40 }, { v: 36 }, { v: 48 }, { v: 55 }
];

const preferencesSparkline = [
  { v: 15 }, { v: 22 }, { v: 19 }, { v: 24 }, { v: 28 }, { v: 22 }, { v: 35 }, { v: 30 }, { v: 38 }, { v: 45 }
];

// ── Recent Memories Mock Data ────────────────────────────────────────
const recentMemories = [
  { id: 1, icon: Github, title: "GitHub Repository", time: "2 min ago", color: "#e2e8f0" },
  { id: 2, icon: Globe, title: "Browser Search", time: "12 min ago", color: "#0ea5e9" },
  { id: 3, icon: Code, title: "Python Project", time: "25 min ago", color: "#a855f7" },
  { id: 4, icon: FileText, title: "Resume.pdf", time: "1 hour ago", color: "#f97316" },
  { id: 5, icon: BookOpen, title: "React Documentation", time: "2 hours ago", color: "#10b981" },
];

export default function MemoryView({ onExecute }) {
  const [query, setQuery] = useState("");
  const [hoveredCategory, setHoveredCategory] = useState(null);

  const [realUsageData, setRealUsageData] = useState(usageData);
  const [realDistData, setRealDistData] = useState(distributionData);
  const [totalMem, setTotalMem] = useState(154);
  const [realRecent, setRealRecent] = useState([]);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [statsRes, recentRes] = await Promise.all([
          fetch("http://localhost:8000/api/memory/stats"),
          fetch("http://localhost:8000/api/memory/recent")
        ]);

        if (statsRes.ok) {
          const stats = await statsRes.json();
          setTotalMem(stats.episodes || 0);

          // We'll fake the "usage" chart just so it keeps animating, as it looks nice
          setRealUsageData(prev => {
            const now = new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit', second:'2-digit', hour12: false});
            const usage = 40 + Math.random() * 20; // Fake usage for the animation
            const newArr = [...prev, { time: now, usage }];
            if (newArr.length > 13) newArr.shift();
            return newArr;
          });

          // Map distribution
          let ep = 0, kn = 0, pr = 0;
          for (const [tc, count] of Object.entries(stats.distribution || {})) {
            if (tc === "browser" || tc === "general") ep += count;
            else if (tc === "coder") kn += count;
            else pr += count;
          }
          
          const total = stats.episodes || 1; // prevent div zero
          setRealDistData([
            { name: "Episodic Memory", value: Math.round((ep/total)*100), color: "#10b981", count: ep },
            { name: "Knowledge Base", value: Math.round((kn/total)*100), color: "#0284c7", count: kn },
            { name: "User Preferences", value: Math.round((pr/total)*100), color: "#f59e0b", count: pr },
          ]);
        }

        if (recentRes.ok) {
          const recent = await recentRes.json();
          const mapped = recent.map((item, idx) => {
            const tc = item.metadata?.task_class || "general";
            let IconComp = BookOpen;
            let color = "#10b981";
            if (tc === "browser") { IconComp = Globe; color = "#0ea5e9"; }
            else if (tc === "coder") { IconComp = Code; color = "#a855f7"; }
            
            const title = item.metadata?.prompt_preview || `Memory ${idx}`;
            
            // Format time ago
            const ts = item.metadata?.timestamp || Date.now()/1000;
            const diffSec = Math.floor(Date.now()/1000 - ts);
            let timeStr = `${diffSec} sec ago`;
            if (diffSec > 60) timeStr = `${Math.floor(diffSec/60)} min ago`;
            if (diffSec > 3600) timeStr = `${Math.floor(diffSec/3600)} hr ago`;

            return {
              id: item.id || idx,
              icon: IconComp,
              title: title,
              time: timeStr,
              color: color
            };
          });
          setRealRecent(mapped);
        }

      } catch (err) {
        console.error("Failed to fetch memory from backend:", err);
      }
    };
    
    fetchStats();
    const intId = setInterval(fetchStats, 2000);
    return () => clearInterval(intId);
  }, []);

  const handleAskAura = (e) => {
    if (e) e.preventDefault();
    if (!query.trim()) return;
    if (onExecute) {
      onExecute(query);
    }
    setQuery("");
  };

  return (
    <div className="flex-1 flex flex-col gap-4 p-5 pb-12 overflow-y-auto aura-scroll text-white select-none">
      
      {/* ── 1. WORKSPACE HEADER ────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shadow-lg">
            <Brain className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-[17px] font-semibold text-white tracking-wide">Memory Workspace</h1>
              <span className="flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                AI MEMORY ENGINE ACTIVE
              </span>
            </div>
            <p className="text-[12px] text-aura-muted mt-0.5">
              Aura remembers, understands and connects information to help you better.
            </p>
          </div>
        </div>

        <button className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[12px] text-white/90 transition-all shadow-sm">
          <Settings className="w-3.5 h-3.5 text-aura-muted" />
          Memory Settings
        </button>
      </div>

      {/* ── 2. CONVERSATIONAL MEMORY COMMAND BAR ───────────────────── */}
      <form onSubmit={handleAskAura} className="aura-glass rounded-2xl p-2 flex items-center gap-3 border border-white/10 shadow-xl bg-black/40">
        <div className="pl-3 flex items-center justify-center">
          <Sparkles className="w-4 h-4 text-amber-400" />
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask Aura about anything you've learned, stored, or remembered..."
          className="flex-1 bg-transparent text-[13px] text-white placeholder-aura-muted focus:outline-none font-sans"
        />
        <div className="flex items-center gap-2 pr-1">
          <span className="aura-key text-[10.5px]">Ctrl K</span>
          <button 
            type="submit"
            disabled={!query.trim()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 disabled:opacity-50 text-[12px] font-medium text-emerald-300 transition-all active:scale-95"
          >
            Ask Aura <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>

      {/* ── 3. MEMORY OVERVIEW HERO (Centerpiece Composition) ───────── */}
      <div className="aura-glass rounded-2xl p-6 relative overflow-hidden border border-white/10 bg-gradient-to-br from-[#0c0d12]/90 via-[#0a0a0f]/80 to-[#07080c]/90 shadow-2xl flex flex-col justify-between min-h-[350px]">
        {/* Top Header Badge */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold tracking-widest text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 uppercase">
            MEMORY OVERVIEW
          </span>
        </div>

        {/* Hero Body: Left Content + Right Interactive 3D Cylinder Composition */}
        <div className="flex flex-col lg:flex-row items-stretch justify-between gap-6 my-auto pt-2">
          
          {/* Left Side: Title, Description & Statistics */}
          <div className="flex-1 flex flex-col justify-between max-w-xl">
            <div>
              <h2 className="text-2xl font-bold text-white tracking-tight leading-tight">
                Aura Long-Term Memory Engine
              </h2>
              <p className="text-[12.5px] text-aura-muted leading-relaxed mt-2 max-w-md">
                Aura continuously organizes conversations, documents and user preferences into long-term memory.
              </p>
            </div>

            {/* Statistics Cards (Bottom Left of Hero) */}
            <div className="grid grid-cols-3 gap-3 mt-6">
              <div className="aura-glass rounded-xl p-3 border border-white/5 bg-white/[0.02] flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <Database className="w-4.5 h-4.5 text-emerald-400" />
                </div>
                <div>
                  <div className="text-xl font-bold text-white tracking-tight">{totalMem}</div>
                  <div className="text-[10.5px] text-aura-muted uppercase tracking-wider">Total Memories</div>
                </div>
              </div>

              <div className="aura-glass rounded-xl p-3 border border-white/5 bg-white/[0.02] flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                  <Target className="w-4.5 h-4.5 text-cyan-400" />
                </div>
                <div>
                  <div className="text-xl font-bold text-white tracking-tight">97%</div>
                  <div className="text-[10.5px] text-aura-muted uppercase tracking-wider">Retrieval Accuracy</div>
                </div>
              </div>

              <div className="aura-glass rounded-xl p-3 border border-white/5 bg-white/[0.02] flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <Users className="w-4.5 h-4.5 text-amber-400" />
                </div>
                <div>
                  <div className="text-xl font-bold text-white tracking-tight">42</div>
                  <div className="text-[10.5px] text-aura-muted uppercase tracking-wider">Active Sessions</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Side: Interactive 3D Stacked Proportional Cylinder + Connected Labels on Left */}
          <div className="flex-1 flex items-center justify-center lg:justify-end gap-4 relative py-2">
            
            <div className="relative w-[480px] h-[240px] flex items-center justify-between">
              
              {/* Connected Legend Labels (Positioned on the LEFT Side of Cylinder) */}
              <div className="flex flex-col justify-between h-[180px] z-50 pr-2">
                
                {/* Episodic Memory Label */}
                <div
                  onMouseEnter={() => setHoveredCategory("episodic")}
                  onMouseLeave={() => setHoveredCategory(null)}
                  className="flex items-center justify-between w-[205px] cursor-pointer transition-all duration-200 hover:translate-x-1"
                  style={{
                    opacity: hoveredCategory === null || hoveredCategory === "episodic" ? 1 : 0.45
                  }}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#10b981]" />
                      <span className="text-[13px] font-semibold text-white tracking-wide">Episodic Memory</span>
                    </div>
                    <div className="text-[11px] text-aura-muted pl-4">{realDistData[0].count} Memories</div>
                  </div>
                  <span className="text-xl font-bold text-emerald-400">{realDistData[0].value}%</span>
                </div>

                {/* Knowledge Base Label */}
                <div
                  onMouseEnter={() => setHoveredCategory("knowledge")}
                  onMouseLeave={() => setHoveredCategory(null)}
                  className="flex items-center justify-between w-[205px] cursor-pointer transition-all duration-200 hover:translate-x-1"
                  style={{
                    opacity: hoveredCategory === null || hoveredCategory === "knowledge" ? 1 : 0.45
                  }}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#0ea5e9]" />
                      <span className="text-[13px] font-semibold text-white tracking-wide">Knowledge Base</span>
                    </div>
                    <div className="text-[11px] text-aura-muted pl-4">{realDistData[1].count} Memories</div>
                  </div>
                  <span className="text-xl font-bold text-cyan-400">{realDistData[1].value}%</span>
                </div>

                {/* User Preferences Label */}
                <div
                  onMouseEnter={() => setHoveredCategory("preferences")}
                  onMouseLeave={() => setHoveredCategory(null)}
                  className="flex items-center justify-between w-[205px] cursor-pointer transition-all duration-200 hover:translate-x-1"
                  style={{
                    opacity: hoveredCategory === null || hoveredCategory === "preferences" ? 1 : 0.45
                  }}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b]" />
                      <span className="text-[13px] font-semibold text-white tracking-wide">User Preferences</span>
                    </div>
                    <div className="text-[11px] text-aura-muted pl-4">{realDistData[2].count} Memories</div>
                  </div>
                  <span className="text-xl font-bold text-amber-400">{realDistData[2].value}%</span>
                </div>

              </div>

              {/* Animated Cylinder Stack Group (Positioned on the Right Side) */}
              <motion.div
                animate={{ y: [0, -3, 0] }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                className="relative w-[260px] h-[220px] shrink-0"
              >
                {/* SVG 3D Cylinder Geometry + Left-side SVG Connector Lines */}
                <svg className="w-full h-full overflow-visible" viewBox="0 0 260 220">
                  <defs>
                    {/* Emerald Layer Gradients */}
                    <linearGradient id="emeraldTop" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#6ee7b7" />
                      <stop offset="50%" stopColor="#10b981" />
                      <stop offset="100%" stopColor="#047857" />
                    </linearGradient>
                    <linearGradient id="emeraldSide" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#065f46" />
                      <stop offset="25%" stopColor="#047857" />
                      <stop offset="60%" stopColor="#10b981" />
                      <stop offset="85%" stopColor="#059669" />
                      <stop offset="100%" stopColor="#064e3b" />
                    </linearGradient>

                    {/* Cyan Layer Gradients */}
                    <linearGradient id="cyanTop" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#7dd3fc" />
                      <stop offset="50%" stopColor="#0ea5e9" />
                      <stop offset="100%" stopColor="#0369a1" />
                    </linearGradient>
                    <linearGradient id="cyanSide" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#075985" />
                      <stop offset="25%" stopColor="#0284c7" />
                      <stop offset="60%" stopColor="#38bdf8" />
                      <stop offset="85%" stopColor="#0ea5e9" />
                      <stop offset="100%" stopColor="#0c4a6e" />
                    </linearGradient>

                    {/* Amber Layer Gradients */}
                    <linearGradient id="amberTop" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#fde047" />
                      <stop offset="50%" stopColor="#f59e0b" />
                      <stop offset="100%" stopColor="#b45309" />
                    </linearGradient>
                    <linearGradient id="amberSide" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#78350f" />
                      <stop offset="25%" stopColor="#d97706" />
                      <stop offset="60%" stopColor="#fbbf24" />
                      <stop offset="85%" stopColor="#f59e0b" />
                      <stop offset="100%" stopColor="#451a03" />
                    </linearGradient>
                  </defs>

                  {/* ── SVG CONNECTOR LINES (From Left Labels to Left Edge of Cylinder) ── */}
                  {/* Line 1: Episodic Layer (68%) */}
                  <path d="M -25 30 L -5 30 L 15 79.5 L 35 79.5" fill="none" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 3" opacity={hoveredCategory === null || hoveredCategory === "episodic" ? "0.9" : "0.3"} />
                  <circle cx="-25" cy="30" r="3.5" fill="#10b981" />
                  <circle cx="35" cy="79.5" r="3.5" fill="#10b981" />

                  {/* Line 2: Knowledge Base Layer (22%) */}
                  <path d="M -25 105 L -5 105 L 15 149 L 35 149" fill="none" stroke="#0ea5e9" strokeWidth="1.5" strokeDasharray="3 3" opacity={hoveredCategory === null || hoveredCategory === "knowledge" ? "0.9" : "0.3"} />
                  <circle cx="-25" cy="105" r="3.5" fill="#0ea5e9" />
                  <circle cx="35" cy="149" r="3.5" fill="#0ea5e9" />

                  {/* Line 3: User Preferences Layer (10%) */}
                  <path d="M -25 170 L -5 170 L 15 178.5 L 35 178.5" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="3 3" opacity={hoveredCategory === null || hoveredCategory === "preferences" ? "0.9" : "0.3"} />
                  <circle cx="-25" cy="170" r="3.5" fill="#f59e0b" />
                  <circle cx="35" cy="178.5" r="3.5" fill="#f59e0b" />

                  {/* ── LAYER 3: USER PREFERENCES (10% - Bottom Disk) ── */}
                  <g
                    onMouseEnter={() => setHoveredCategory("preferences")}
                    onMouseLeave={() => setHoveredCategory(null)}
                    className="cursor-pointer transition-all duration-300"
                    style={{
                      opacity: hoveredCategory === null || hoveredCategory === "preferences" ? 1 : 0.4,
                      filter: hoveredCategory === "preferences" ? "drop-shadow(0 0 14px rgba(245, 158, 11, 0.95)) brightness(1.3)" : "none"
                    }}
                  >
                    <path
                      d="M 35 171 L 35 186 A 75 20 0 0 0 185 186 L 185 171 A 75 20 0 0 1 35 171 Z"
                      fill="url(#amberSide)"
                      stroke="rgba(245, 158, 11, 0.4)"
                      strokeWidth="0.75"
                    />
                    <ellipse
                      cx="110"
                      cy="171"
                      rx="75"
                      ry="20"
                      fill="url(#amberTop)"
                      stroke="rgba(255, 255, 255, 0.4)"
                      strokeWidth="1"
                    />
                  </g>

                  {/* ── LAYER 2: KNOWLEDGE BASE (22% - Middle Disk) ── */}
                  <g
                    onMouseEnter={() => setHoveredCategory("knowledge")}
                    onMouseLeave={() => setHoveredCategory(null)}
                    className="cursor-pointer transition-all duration-300"
                    style={{
                      opacity: hoveredCategory === null || hoveredCategory === "knowledge" ? 1 : 0.4,
                      filter: hoveredCategory === "knowledge" ? "drop-shadow(0 0 14px rgba(14, 165, 233, 0.95)) brightness(1.3)" : "none"
                    }}
                  >
                    <path
                      d="M 35 133 L 35 165 A 75 20 0 0 0 185 165 L 185 133 A 75 20 0 0 1 35 133 Z"
                      fill="url(#cyanSide)"
                      stroke="rgba(14, 165, 233, 0.4)"
                      strokeWidth="0.75"
                    />
                    <ellipse
                      cx="110"
                      cy="133"
                      rx="75"
                      ry="20"
                      fill="url(#cyanTop)"
                      stroke="rgba(255, 255, 255, 0.45)"
                      strokeWidth="1"
                    />
                  </g>

                  {/* ── LAYER 1: EPISODIC MEMORY (68% - Tall Top Disk) ── */}
                  <g
                    onMouseEnter={() => setHoveredCategory("episodic")}
                    onMouseLeave={() => setHoveredCategory(null)}
                    className="cursor-pointer transition-all duration-300"
                    style={{
                      opacity: hoveredCategory === null || hoveredCategory === "episodic" ? 1 : 0.4,
                      filter: hoveredCategory === "episodic" ? "drop-shadow(0 0 16px rgba(16, 185, 129, 0.95)) brightness(1.3)" : "none"
                    }}
                  >
                    <path
                      d="M 35 32 L 35 127 A 75 20 0 0 0 185 127 L 185 32 A 75 20 0 0 1 35 32 Z"
                      fill="url(#emeraldSide)"
                      stroke="rgba(16, 185, 129, 0.4)"
                      strokeWidth="0.75"
                    />
                    <ellipse
                      cx="110"
                      cy="32"
                      rx="75"
                      ry="20"
                      fill="url(#emeraldTop)"
                      stroke="rgba(255, 255, 255, 0.6)"
                      strokeWidth="1.2"
                    />
                  </g>
                </svg>
              </motion.div>

            </div>

          </div>

        </div>

      </div>

      {/* ── 4. MEMORY CATEGORY CARDS (Three Cards) ─────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        
        {/* Card 1: Episodic Memory */}
        <div
          onMouseEnter={() => setHoveredCategory("episodic")}
          onMouseLeave={() => setHoveredCategory(null)}
          className={`aura-glass rounded-2xl p-4 border transition-all flex flex-col justify-between cursor-pointer ${
            hoveredCategory === "episodic"
              ? "border-emerald-500/40 bg-emerald-500/[0.06] shadow-[0_0_20px_rgba(16,185,129,0.2)]"
              : "border-white/10 bg-black/30 hover:bg-white/[0.03]"
          }`}
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                <Calendar className="w-4.5 h-4.5" />
              </div>
              <div>
                <span className="text-[13px] font-semibold text-white">Episodic Memory</span>
                <div className="text-2xl font-bold text-emerald-400 leading-tight">{realDistData[0].value}%</div>
              </div>
            </div>
            
            {/* Sparkline Graph */}
            <div className="w-24 h-9">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={episodicSparkline}>
                  <Line type="monotone" dataKey="v" stroke="#10b981" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/5">
            <span className="text-[11.5px] text-aura-muted">Conversation History & Session Data</span>
            <span className="text-[10.5px] font-medium text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 shrink-0">
              {realDistData[0].count} Memories
            </span>
          </div>
        </div>

        {/* Card 2: Knowledge Base */}
        <div
          onMouseEnter={() => setHoveredCategory("knowledge")}
          onMouseLeave={() => setHoveredCategory(null)}
          className={`aura-glass rounded-2xl p-4 border transition-all flex flex-col justify-between cursor-pointer ${
            hoveredCategory === "knowledge"
              ? "border-cyan-500/40 bg-cyan-500/[0.06] shadow-[0_0_20px_rgba(14,165,233,0.2)]"
              : "border-white/10 bg-black/30 hover:bg-white/[0.03]"
          }`}
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
                <BookOpen className="w-4.5 h-4.5" />
              </div>
              <div>
                <span className="text-[13px] font-semibold text-white">Knowledge Base</span>
                <div className="text-2xl font-bold text-cyan-400 leading-tight">{realDistData[1].value}%</div>
              </div>
            </div>

            {/* Sparkline Graph */}
            <div className="w-24 h-9">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={knowledgeSparkline}>
                  <Line type="monotone" dataKey="v" stroke="#0ea5e9" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/5">
            <span className="text-[11.5px] text-aura-muted">Stored Documents & Knowledge</span>
            <span className="text-[10.5px] font-medium text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-full border border-cyan-500/20 shrink-0">
              {realDistData[1].count} Memories
            </span>
          </div>
        </div>

        {/* Card 3: User Preferences */}
        <div
          onMouseEnter={() => setHoveredCategory("preferences")}
          onMouseLeave={() => setHoveredCategory(null)}
          className={`aura-glass rounded-2xl p-4 border transition-all flex flex-col justify-between cursor-pointer ${
            hoveredCategory === "preferences"
              ? "border-amber-500/40 bg-amber-500/[0.06] shadow-[0_0_20px_rgba(245,158,11,0.2)]"
              : "border-white/10 bg-black/30 hover:bg-white/[0.03]"
          }`}
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <UserCheck className="w-4.5 h-4.5" />
              </div>
              <div>
                <span className="text-[13px] font-semibold text-white">User Preferences</span>
                <div className="text-2xl font-bold text-amber-400 leading-tight">{realDistData[2].value}%</div>
              </div>
            </div>

            {/* Sparkline Graph */}
            <div className="w-24 h-9">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={preferencesSparkline}>
                  <Line type="monotone" dataKey="v" stroke="#f59e0b" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/5">
            <span className="text-[11.5px] text-aura-muted">Personalized Settings & Preferences</span>
            <span className="text-[10.5px] font-medium text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 shrink-0">
              {realDistData[2].count} Memories
            </span>
          </div>
        </div>
      </div>

      {/* ── 5. MEMORY ANALYTICS (Memory Usage 65% + Memory Distribution 35%) ─ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left Column (65% width): MEMORY USAGE */}
        <div className="lg:col-span-8 aura-glass rounded-2xl p-5 border border-white/10 bg-black/30 flex flex-col justify-between min-h-[280px]">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-[13.5px] font-bold uppercase tracking-wider text-white">MEMORY USAGE</h3>
              <span className="text-[11px] text-aura-muted">Last 24 Hours</span>
            </div>
            
            <button className="flex items-center gap-1.5 text-[11.5px] text-aura-muted bg-white/5 hover:bg-white/10 px-2.5 py-1 rounded-lg border border-white/10">
              Last 24 Hours <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Area Chart: Purple line with soft gradient, hover tooltip only, no vertical guide line/crosshair */}
          <div className="w-full h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={realUsageData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="usagePurpleGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#c084fc" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#c084fc" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#52525b" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} domain={[0, 100]} />
                <Tooltip
                  cursor={false}
                  contentStyle={{
                    backgroundColor: "rgba(10, 10, 15, 0.95)",
                    borderColor: "rgba(192, 132, 252, 0.3)",
                    borderRadius: "10px",
                    boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
                    color: "#fff",
                    fontSize: "12px"
                  }}
                  itemStyle={{ color: "#c084fc" }}
                  formatter={(val) => [`${val}% Usage`, "Memory"]}
                />
                <Area
                  type="monotone"
                  dataKey="usage"
                  stroke="#c084fc"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#usagePurpleGrad)"
                  dot={false}
                  activeDot={{ r: 5, fill: "#c084fc", stroke: "#ffffff", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Column (35% width): MEMORY DISTRIBUTION */}
        <div className="lg:col-span-4 aura-glass rounded-2xl p-5 border border-white/10 bg-black/30 flex flex-col justify-between min-h-[280px]">
          <h3 className="text-[13.5px] font-bold uppercase tracking-wider text-white mb-2">MEMORY DISTRIBUTION</h3>

          <div className="flex items-center justify-between flex-1">
            {/* Donut Chart with Center Text */}
            <div className="relative w-[150px] h-[150px] flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={realDistData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={65}
                    paddingAngle={3}
                    dataKey="value"
                    stroke="none"
                  >
                    {realDistData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              {/* Center Total Count */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xl font-bold text-white leading-none">{totalMem}</span>
                <span className="text-[9.5px] font-semibold text-aura-muted tracking-widest uppercase mt-0.5">TOTAL</span>
              </div>
            </div>

            {/* Matching Legend */}
            <div className="flex flex-col gap-3 pr-2">
              {realDistData.map((item) => (
                <div key={item.name} className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-[12px] text-white/90 font-medium">{item.name}</span>
                  </div>
                  <span className="text-[13px] font-bold text-white">{item.value}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>

      {/* ── 6. RECENT MEMORIES (Horizontal Cards with Flow Timeline) ───── */}
      <div className="aura-glass rounded-2xl p-4 border border-white/10 bg-black/30">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[12.5px] font-bold uppercase tracking-wider text-white">RECENT MEMORIES</h3>
          <button className="text-[12px] text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1">
            View all →
          </button>
        </div>

        {/* 5 Horizontal Cards connected by subtle timeline nodes */}
        <div className="flex items-center justify-between gap-2 relative">
          {realRecent.length === 0 ? (
            <div className="text-white/50 text-xs w-full text-center py-4">No recent memories found yet. Run an AI task to generate memories!</div>
          ) : realRecent.map((item, idx) => {
            const IconComp = item.icon;
            const isLast = idx === realRecent.length - 1;

            return (
              <React.Fragment key={item.id}>
                {/* Item Card */}
                <div className="flex-1 aura-glass rounded-xl p-3 border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] transition-all flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                    <IconComp className="w-4 h-4" style={{ color: item.color }} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-semibold text-white truncate">{item.title}</div>
                    <div className="text-[10.5px] text-aura-muted">{item.time}</div>
                  </div>
                </div>

                {/* Horizontal Timeline Connector Node */}
                {!isLast && (
                  <div className="flex items-center justify-center w-6 shrink-0">
                    <div className="w-full h-[1px] bg-white/10 relative flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-white/20" />
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

    </div>
  );
}
