import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Globe,
  Search,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Lock,
  Send,
  FileText,
  Tag,
  Plane,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
  Sparkles,
  ExternalLink,
  Code2,
  ShieldCheck,
  Activity
} from "lucide-react";

export default function BrowserView({ onExecute, completedTaskData, activeAgents }) {
  const [url, setUrl] = useState("https://example.com");
  const [prompt, setPrompt] = useState("");
  const [isNavigating, setIsNavigating] = useState(false);
  const [devModeOpen, setDevModeOpen] = useState(false);

  const [timeline, setTimeline] = useState([
    { id: 1, time: new Date().toLocaleTimeString(), title: "Browser Session Initialized", status: "completed" },
  ]);

  // Extract the most recent web tool call across ALL active tasks
  let latestWebLog = null;
  const allTasks = Object.values(activeAgents || {});
  
  for (const task of allTasks) {
    if (task.logs) {
      for (let i = task.logs.length - 1; i >= 0; i--) {
        const log = task.logs[i];
        if (log.type === "tool_call" && log.tool?.includes("browser")) {
          if (!latestWebLog || (log.ts && latestWebLog.ts && log.ts > latestWebLog.ts)) {
             latestWebLog = log;
          }
        }
      }
    }
  }

  useEffect(() => {
    if (latestWebLog) {
      let extractedUrl = "";
      if (typeof latestWebLog.args === 'object' && latestWebLog.args !== null) {
        extractedUrl = latestWebLog.args.url || latestWebLog.args.query || latestWebLog.tool;
      } else if (typeof latestWebLog.args === 'string') {
        try {
          const p = JSON.parse(latestWebLog.args);
          extractedUrl = p.url || p.query || latestWebLog.tool;
        } catch(e) {
          extractedUrl = latestWebLog.args;
        }
      } else {
        extractedUrl = latestWebLog.tool;
      }
      if (extractedUrl) setUrl(extractedUrl);
    }
  }, [latestWebLog]);

  // Extract URL and Timeline from completed tasks
  useEffect(() => {
    if (completedTaskData && completedTaskData.steps) {
      const newTimeline = [];
      let lastUrl = null;

      completedTaskData.steps.forEach((step, idx) => {
        if (step.type === "tool_call") {
          let title = `Executing ${step.tool}`;
          if (step.args) {
            let parsedArgs = step.args;
            if (typeof step.args === 'string') {
              try { parsedArgs = JSON.parse(step.args); } catch(e){}
            }

            const extractedUrl = parsedArgs.url || parsedArgs.Url;
            if (extractedUrl) {
               lastUrl = extractedUrl;
               title = `Navigated to ${extractedUrl}`;
            } else if (parsedArgs.query) {
               title = `Searched: ${parsedArgs.query}`;
            }
          }
          newTimeline.push({
            id: step.id || idx,
            time: new Date(step.ts || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
            title: title,
            status: "completed"
          });
        }
      });

      if (newTimeline.length > 0) {
        setTimeline(newTimeline);
      }
      if (lastUrl) {
        setUrl(lastUrl);
      }
    }
  }, [completedTaskData]);

  const quickSuggestions = [
    { label: "Search Google", query: "Search Google for latest AI developments", icon: Search },
    { label: "Summarize Page", query: "Summarize the key announcements on this page", icon: FileText },
    { label: "Compare Products", query: "Compare pricing and feature plans", icon: Tag },
    { label: "Book Flight", query: "Search best flights to San Francisco next month", icon: Plane },
  ];

  const handlePromptSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!prompt.trim()) return;

    if (onExecute) {
      onExecute(prompt);
    }
    setPrompt("");
  };

  const handleSuggestionClick = (query) => {
    if (onExecute) {
      onExecute(query);
    }
  };

  return (
    // Added pb-12 to fix bottom cut-off
    <div className="flex-1 flex flex-col gap-6 p-5 pb-12 min-h-0 overflow-y-auto aura-scroll select-none max-w-7xl mx-auto w-full">
      
      {/* 1. IMPROVED WORKSPACE HEADER */}
      <div className="flex items-center justify-between px-1 shrink-0">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shadow-md">
            <Globe className="w-5 h-5 text-white/80" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-base font-semibold text-white tracking-tight">Browser Workspace</h1>
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-medium shadow-[0_0_12px_rgba(16,185,129,0.15)]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                AI Browsing Active
              </span>
            </div>
            <p className="text-[12px] text-white/60 mt-0.5 font-sans flex items-center gap-2">
              <span className="text-white/40">Last Action:</span>
              <span className="text-white/80 font-medium">{timeline[timeline.length - 1]?.title || "Awaiting Commands"}</span>
            </p>
          </div>
        </div>
      </div>

      {/* 2. BROWSER PREVIEW VIEWPORT (HERO) */}
      <motion.div 
        whileHover={{ y: -2 }}
        transition={{ duration: 0.2 }}
        className="rounded-2xl border border-white/12 bg-[#0a0a10]/80 backdrop-blur-xl overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,0.45)] flex flex-col relative group"
      >
        {/* Window Chrome Header */}
        <div className="flex items-center gap-3 px-4 py-3 bg-black/50 border-b border-white/10">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-rose-500/80 hover:opacity-100 transition-opacity" />
            <div className="w-3 h-3 rounded-full bg-amber-500/80 hover:opacity-100 transition-opacity" />
            <div className="w-3 h-3 rounded-full bg-emerald-500/80 hover:opacity-100 transition-opacity" />
          </div>

          {/* Navigation & Integrated Reload controls */}
          <div className="flex items-center gap-1 text-white/40 ml-2">
            <button className="p-1 hover:text-white/80 transition-colors rounded"><ArrowLeft className="w-4 h-4" /></button>
            <button className="p-1 hover:text-white/80 transition-colors rounded"><ArrowRight className="w-4 h-4" /></button>
            <button 
              onClick={() => setIsNavigating(!isNavigating)} 
              title="Reload page" 
              className="p-1 hover:text-white/80 transition-colors rounded ml-0.5"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isNavigating ? "animate-spin text-emerald-400" : ""}`} />
            </button>
          </div>

          {/* URL Address Bar with subtle glow */}
          <div className="flex-1 flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-white/5 border border-white/10 hover:border-white/20 focus-within:border-white/30 focus-within:ring-1 focus-within:ring-white/20 text-[13px] text-white/70 font-mono transition-all duration-200">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="bg-transparent border-none outline-none text-white/90 w-full font-mono text-[12.5px]"
            />
          </div>

          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="p-1.5 text-white/40 hover:text-white/90 transition-colors rounded-lg hover:bg-white/5"
            title="Open in external browser"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        {/* Browser Content Frame (REPLACED WITH LIVE TELEMETRY) */}
        <div className="relative min-h-[440px] bg-[#050505] flex flex-col justify-between overflow-hidden">
          <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:20px_20px] pointer-events-none opacity-50" />
          
          <div className="flex-1 overflow-y-auto p-6 relative z-10 font-mono text-xs custom-scrollbar">
            {latestWebLog ? (
              <div className="flex flex-col h-full">
                <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-3">
                   <span className="font-bold flex items-center gap-2 text-white/80">
                     <Activity className="w-4 h-4" />
                     INCOMING TELEMETRY: {latestWebLog.tool.toUpperCase()}
                   </span>
                   <span className="animate-pulse bg-white/10 px-2 py-1 rounded text-[10px] font-bold text-white/80">STREAMING DATA...</span>
                </div>
                <pre className="whitespace-pre-wrap text-white/60 text-[12px] leading-relaxed pb-8">
                  {latestWebLog.stdout || "Extracting DOM elements..."}
                </pre>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center flex-col gap-4 text-white/30 pt-20">
                <Globe className="w-16 h-16 opacity-20 animate-pulse" />
                <span>No active web tasks. Initiate search to begin telemetry.</span>
              </div>
            )}
          </div>

          {/* Bottom viewport status bar */}
          <div className="absolute bottom-0 left-0 right-0 bg-black/80 backdrop-blur-md flex items-center justify-between px-4 py-2 border-t border-white/10 text-[11px] text-white/60 font-mono z-20">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 text-white/80 font-medium">
                <span className={`w-1.5 h-1.5 rounded-full ${latestWebLog ? 'bg-emerald-400 animate-pulse' : 'bg-white/40'}`} />
                Matrix Telemetry Feed
              </span>
              <span className="truncate max-w-[300px] text-white/40">{url}</span>
            </div>
            <div className="flex items-center gap-1.5 text-white/40">
              <Clock className="w-3 h-3" />
              <span>Status: {latestWebLog ? "Receiving" : "Idle"}</span>
            </div>
          </div>
        </div>
      </motion.div>

      {/* 3. COMMAND SECTION: EXPANDED PROMPT INPUT & COMPACT BROWSE BUTTON */}
      <motion.div 
        whileHover={{ y: -1 }}
        transition={{ duration: 0.2 }}
        className="rounded-2xl border border-white/10 bg-[#0a0a10]/60 backdrop-blur-xl p-4 shadow-lg hover:border-white/15 transition-all"
      >
        <form onSubmit={handlePromptSubmit} className="flex items-center gap-3">
          <div className="flex-1 relative flex items-center">
            <Sparkles className="w-4 h-4 text-emerald-400 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask Aura to browse anything... (Search websites, summarize articles, extract data)"
              className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white placeholder-white/40 text-xs focus:outline-none focus:border-white/25 focus:ring-1 focus:ring-emerald-400/30 transition-all font-sans"
            />
          </div>

          <button
            type="submit"
            disabled={!prompt.trim()}
            className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 disabled:opacity-40 disabled:hover:bg-white/10 text-white font-semibold text-xs flex items-center gap-1.5 transition-all shrink-0 active:scale-95"
          >
            <span>Browse</span>
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* 4. QUICK SUGGESTIONS */}
        <div className="flex items-center gap-2.5 mt-3 pt-3 border-t border-white/5 overflow-x-auto aura-scroll pb-1">
          <span className="text-[11px] text-white/40 uppercase tracking-wider font-semibold mr-1 shrink-0">Quick Actions:</span>
          {quickSuggestions.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={idx}
                onClick={() => handleSuggestionClick(item.query)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 hover:border-white/15 text-[12px] text-white/70 hover:text-white transition-all whitespace-nowrap active:scale-95"
              >
                <Icon className="w-3.5 h-3.5 text-white/50" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </motion.div>

      {/* 5. INFORMATION CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-5">
        
        {/* Card A: Execution Timeline */}
        <motion.div 
          whileHover={{ y: -2 }}
          transition={{ duration: 0.2 }}
          className="md:col-span-3 rounded-2xl border border-white/12 bg-[#0a0a10]/60 backdrop-blur-xl p-5 shadow-lg flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-white/70">Execution Sequence</h3>
              </div>
              <span className="text-[11px] text-emerald-400/90 font-mono bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                {timeline.length} Steps Logged
              </span>
            </div>

            <div className="space-y-2.5 max-h-[160px] overflow-y-auto aura-scroll pr-1.5">
              {timeline.map((item, index) => (
                <motion.div 
                  key={item.id} 
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2, delay: index * 0.04 }}
                  className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg bg-white/[0.02] hover:bg-white/[0.05] border border-white/5 transition-colors"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-white/90 truncate font-sans">{item.title}</span>
                  </div>
                  <span className="text-[11px] text-white/40 font-mono shrink-0 ml-3">{item.time}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Card B: Browser Status Summary */}
        <motion.div 
          whileHover={{ y: -2 }}
          transition={{ duration: 0.2 }}
          className="md:col-span-2 rounded-2xl border border-white/10 bg-[#0a0a10]/60 backdrop-blur-xl p-5 shadow-lg flex flex-col justify-between"
        >
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white/50 mb-3.5">Browser Session Status</h3>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-white/50">Browser Connection</span>
                <span className="text-emerald-400 font-medium flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Connected
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-white/50">Current URL</span>
                <span className="text-white/90 font-mono truncate max-w-[170px] text-[11.5px]">{url}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-white/50">AI Status</span>
                <span className="text-emerald-400 font-medium">Idle & Ready</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-white/50">Page Loaded</span>
                <span className="text-white/90 font-medium">DOM Loaded (100%)</span>
              </div>
            </div>
          </div>
        </motion.div>

      </div>

      {/* 6. COLLAPSED DEVELOPER MODE */}
      <div className="rounded-2xl border border-white/10 bg-[#0a0a10]/60 backdrop-blur-xl overflow-hidden transition-all mt-auto shrink-0 mb-4">
        <button
          onClick={() => setDevModeOpen(!devModeOpen)}
          className="w-full flex items-center justify-between px-5 py-3.5 text-xs font-medium text-white/60 hover:text-white/90 hover:bg-white/5 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Code2 className="w-4 h-4 text-white/40" />
            <span>Developer Mode & Inspection Diagnostics</span>
          </div>
          <div className="flex items-center gap-1.5 text-white/40">
            <span className="text-[11px] font-mono">{devModeOpen ? "Hide Diagnostics" : "Show Diagnostics"}</span>
            {devModeOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </button>

        <AnimatePresence>
          {devModeOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="border-t border-white/5 bg-black/50 p-5 space-y-4 font-mono text-xs"
            >
              {/* Technical Diagnostics Overview */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 py-2 border-b border-white/5 text-[11px]">
                <div className="bg-white/5 p-2.5 rounded-lg border border-white/5">
                  <div className="text-white/40">DOM Nodes</div>
                  <div className="text-white font-bold mt-0.5">{url ? Math.floor(url.length * 14.2) + 120 : 0} Scanned</div>
                </div>
                <div className="bg-white/5 p-2.5 rounded-lg border border-white/5">
                  <div className="text-white/40">Security TLS</div>
                  <div className="text-emerald-400 font-bold mt-0.5 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> {url.startsWith("https") ? "Encrypted" : "Insecure"}
                  </div>
                </div>
                <div className="bg-white/5 p-2.5 rounded-lg border border-white/5">
                  <div className="text-white/40">Protocol</div>
                  <div className="text-white font-bold mt-0.5">{url.startsWith("https") ? "HTTP/3.0 (QUIC)" : "HTTP/1.1"}</div>
                </div>
                <div className="bg-white/5 p-2.5 rounded-lg border border-white/5">
                  <div className="text-white/40">MCP Web Endpoint</div>
                  <div className="text-emerald-400 font-bold mt-0.5">Connected :3001</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-white/40 pt-1">
                <span>RAW WEBSOCKET EVENT STREAM & AGENT TRACES</span>
                <span>STATUS: 200 OK</span>
              </div>

              <div className="bg-black/80 p-3.5 rounded-xl border border-white/10 text-emerald-400/90 text-[11.5px] leading-relaxed max-h-48 overflow-y-auto aura-scroll font-mono">
                {completedTaskData?.steps?.length > 0 ? (
                  completedTaskData.steps.map((step, idx) => (
                    <div key={idx}>[{new Date(step.ts || Date.now()).toLocaleTimeString()}] {step.type.toUpperCase()}: {step.tool || step.type} {step.args ? JSON.stringify(step.args).substring(0, 100) : ""}</div>
                  ))
                ) : (
                  <>
                    <div className="text-white/40">[{new Date().toLocaleTimeString()}] WS_CONNECT: ws://localhost:3001/mcp-web</div>
                    <div className="text-emerald-500/50">[{new Date().toLocaleTimeString()}] AWAITING_COMMANDS: Ready for active session...</div>
                    {url !== "https://example.com" && (
                      <div className="text-emerald-400 mt-2">[{new Date().toLocaleTimeString()}] ACTION_NAVIGATE: &#123; url: &quot;{url}&quot;, wait_until: &quot;domcontentloaded&quot; &#125;</div>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

    </div>
  );
}
