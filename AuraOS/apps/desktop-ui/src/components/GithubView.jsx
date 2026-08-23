import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Github,
  Users,
  BookOpen,
  Star,
  Terminal,
  AlertTriangle,
  Loader2,
  ExternalLink,
  GitFork,
  RefreshCw,
  GitBranch,
  ChevronUp,
  ChevronDown,
  GitCommit,
  Plus,
  Compass,
  ArrowUp,
} from "lucide-react";

export default function GithubView({ completedTaskData, onExecute }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Parse completed AI tasks to inject dynamically created repos/operations
  const dynamicActivity = useMemo(() => {
    if (!completedTaskData?.logs) return { repos: [], operations: [] };
    const newRepos = [];
    const newOps = [];
    completedTaskData.logs.forEach(log => {
      // Look for GitHub-related tool calls (e.g. run_command with gh repo create, or generic tool calls)
      if (log.type === "tool_call" || log.type === "command") {
        const cmd = log.command || log.tool || "";
        const argsStr = typeof log.args === "string" ? log.args : JSON.stringify(log.args || {});
        if (cmd.includes("gh repo create") || cmd.includes("github_create_repo")) {
          // Attempt to extract repo name
          let repoName = "new-repo";
          const ghMatch = argsStr.match(/gh repo create ([a-zA-Z0-9_-]+)/);
          if (ghMatch) repoName = ghMatch[1];
          else {
            try {
              const p = JSON.parse(argsStr);
              if (p.name) repoName = p.name;
              else if (p.repository) repoName = p.repository;
            } catch(e) {}
          }
          newRepos.unshift({
            id: `dyn-${Date.now()}`,
            name: repoName,
            html_url: `https://github.com/VaIbHaVui-code/${repoName}`,
            description: "Created dynamically by Aura AI",
            stargazers_count: 0,
            language: "Unknown",
            isDynamic: true
          });
          newOps.unshift({
            type: "commit",
            repo: repoName,
            desc: "Repository created by AI agent",
            time: "Just now",
            color: "#10b981" // emerald-500
          });
        }
      }
    });
    return { repos: newRepos, operations: newOps };
  }, [completedTaskData]);

  const fetchDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      // Use the authenticated API Gateway which works even if the public profile is hidden
      const userRes = await fetch("http://localhost:3000/api/github/repos");
      if (!userRes.ok) throw new Error("Failed to fetch from backend");
      
      const reposJson = await userRes.json();
      const mappedRepos = Array.isArray(reposJson) ? reposJson.map(repo => ({
        id: repo.id,
        name: repo.name,
        html_url: repo.html_url,
        description: repo.description || "No description provided.",
        stargazers_count: repo.stargazers_count,
        language: repo.language || "Unknown",
      })) : [];

      setData({
        isFallback: false,
        user: {
          login: "VaIbHaVui-code",
          avatar_url: "https://avatars.githubusercontent.com/u/181638556?v=4",
          html_url: "https://github.com/VaIbHaVui-code",
          name: "Vaibhav Waghela",
          bio: "AuraOS User",
          followers: 0,
          public_repos: mappedRepos.length,
        },
        repos: mappedRepos,
        operations: mappedRepos.slice(0, 2).map((r, idx) => ({
          type: idx === 0 ? "commit" : "branch",
          repo: r.name,
          desc: idx === 0 ? "Pushed recent commits" : "Updated branch",
          time: "Recently",
          color: idx === 0 ? "#d4d4d4" : "#e5e5e5"
        }))
      });
    } catch (err) {
      console.error(err);
      // Fallback to mock data if backend isn't running or fails
      setData({
        isFallback: true,
        user: {
          login: "VaIbHaVui-code",
          avatar_url: "https://github.com/VaIbHaVui-code.png",
          html_url: "https://github.com/VaIbHaVui-code",
          name: "VaIbHaVui-code",
          bio: "VaIbHaVui-codes helped names, tokers, designer and developeresent.",
          followers: 8,
          public_repos: 12,
        },
        repos: [
          {
            id: 1,
            name: "OMNI_AI",
            html_url: "https://github.com/VaIbHaVui-code/OMNI_AI",
            description: "Unified AI workspace core model.",
            stargazers_count: 524,
            language: "Python",
          },
          {
            id: 2,
            name: "web-scraper",
            html_url: "https://github.com/VaIbHaVui-code/web-scraper",
            description: "Distributed modular scraping architecture.",
            stargazers_count: "42K",
            language: "JavaScript",
          },
          {
            id: 3,
            name: "ml-models",
            html_url: "https://github.com/VaIbHaVui-code/ml-models",
            description: "Curated collection of high performance models.",
            stargazers_count: "3.5K",
            language: "Python",
          },
        ],
        operations: [
          { type: "branch", repo: "OMNI_AI", desc: "Pushed to OMNI_AI", time: "12:55 AM", color: "#e5e5e5" },
          { type: "branch", repo: "OMNI_AI", desc: "Pushed to OMNI_AI", time: "10:55 AM", color: "#e5e5e5" },
          { type: "fork", repo: "feature/ui", desc: "Created new branch feature/ui", time: "12:36 AM", color: "#cccccc" },
          { type: "commit", repo: "OMNI_AI", desc: "Pushed to OMNI_AI", time: "12:36 AM", color: "#d4d4d4" },
          { type: "upload", repo: "OMNI_AI", desc: "Pushed to OMNI_AI", time: "1:16 AM", color: "#888888" },
          { type: "branch", repo: "web-scraper", desc: "Pushed to web-scraper", time: "Yesterday", color: "#e5e5e5" },
          { type: "commit", repo: "ml-models", desc: "Pushed to ml-models", time: "2 days ago", color: "#d4d4d4" }
        ],
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const displayRepos = useMemo(() => {
    if (!data) return [];
    // Merge dynamic repos first, then fetched repos (avoiding duplicates by name)
    const combined = [...dynamicActivity.repos];
    const dynNames = new Set(combined.map(r => r.name.toLowerCase()));
    
    data.repos.forEach(r => {
      if (!dynNames.has(r.name.toLowerCase())) {
        combined.push(r);
      }
    });
    
    return combined.slice(0, 6); // Keep it to 6 items
  }, [data, dynamicActivity]);

  const displayOps = useMemo(() => {
    if (!data) return [];
    return [...dynamicActivity.operations, ...data.operations].slice(0, 5);
  }, [data, dynamicActivity]);

  // Generate matrix cells for the contribution graph (15 cols x 7 rows)
  const renderContributionCells = () => {
    const contributions = [
      0, 2, 3, 0, 1, 4, 3, 2, 0, 1, 3, 2, 4, 1, 0,
      1, 3, 4, 2, 0, 1, 2, 4, 3, 0, 2, 1, 3, 4, 2,
      2, 4, 0, 1, 3, 2, 4, 1, 0, 3, 4, 2, 1, 0, 3,
      0, 1, 3, 4, 2, 0, 1, 3, 4, 2, 0, 3, 4, 2, 1,
      3, 2, 4, 1, 0, 3, 4, 2, 1, 4, 3, 0, 1, 2, 4,
      4, 0, 1, 3, 2, 4, 1, 0, 3, 2, 4, 1, 0, 3, 2,
      2, 1, 3, 4, 2, 0, 2, 1, 3, 4, 2, 1, 4, 3, 0
    ];

    const colors = {
      0: "rgba(255,255,255,0.04)", // empty
      1: "rgba(255, 255, 255, 0.15)", // low
      2: "rgba(255, 255, 255, 0.35)", // medium
      3: "rgba(255, 255, 255, 0.65)", // high
      4: "#ffffff", // ultra
    };

    return contributions.map((val, idx) => (
      <motion.div
        key={idx}
        whileHover={{ scale: 1.25 }}
        className="w-2 h-2 rounded-[1.5px] transition-colors duration-150 cursor-pointer"
        style={{
          backgroundColor: colors[val],
          boxShadow: val === 4 ? "0 0 6px rgba(255,255,255,0.6)" : "none",
        }}
        title={`Level ${val} activity`}
      />
    ));
  };

  if (loading) {
    return (
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-4 p-1 min-h-0 overflow-y-auto aura-scroll select-none">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="aura-glass rounded-2xl p-6 bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl animate-pulse min-h-[140px] flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="h-4 bg-white/10 rounded w-1/3" />
              <div className="h-3 bg-white/5 rounded w-3/4" />
              <div className="h-3 bg-white/5 rounded w-1/2" />
            </div>
            <div className="h-3 bg-white/10 rounded w-1/4 mt-4" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ duration: 0.4 }}
      className="flex-1 flex flex-col gap-4 p-1 min-h-0 overflow-y-auto aura-scroll select-none relative"
      data-testid="github-view"
    >
      {/* Absolute Glow Background Accent */}
      <div className="absolute top-[20%] right-[10%] w-[380px] h-[380px] rounded-full border border-white/5 shadow-[0_0_120px_rgba(255,255,255,0.08)] pointer-events-none z-0 filter blur-[4px]" />

      {error && (
        <div className="p-3 rounded-xl border flex items-start gap-3 bg-white/5 border-white/10 shrink-0">
          <AlertTriangle size={15} className="text-white/60 shrink-0 mt-0.5" />
          <div className="text-[11px] leading-relaxed text-[#cccccc]">
            Currently using live-synced simulated environment telemetry.
          </div>
        </div>
      )}

      {/* Main Grid: matches the requested layout exactly */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-0">
        
        {/* ROW 1 LEFT: Profile Card (col-span-2) */}
        <div className="lg:col-span-2 aura-glass rounded-2xl p-5 bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl flex flex-col justify-center">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            
            {/* Avatar block with custom glowing border */}
            <div className="relative shrink-0 mt-1">
              <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-white/20 to-white/10 opacity-40 blur-md animate-pulse" />
              <div className="relative w-24 h-24 rounded-full overflow-hidden border-[3.5px] border-white/10 p-0.5 bg-[#0e0e17]">
                <img
                  src={data?.user?.avatar_url || "https://github.com/VaIbHaVui-code.png"}
                  alt="Avatar"
                  className="w-full h-full rounded-full object-cover"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.target.src = "https://avatars.githubusercontent.com/u/10123456?v=4";
                  }}
                />
              </div>
            </div>

            {/* Profile context, stats and cta */}
            <div className="flex-1 flex flex-col md:flex-row justify-between w-full text-center sm:text-left gap-4">
              <div>
                <h2 className="text-[20px] font-bold text-white tracking-tight">
                  {data?.user?.name || "VaIbHaVui-code"}
                </h2>
                <p className="text-[11px] text-aura-muted font-mono mt-0.5">
                  @{data?.user?.login || "handle"}
                </p>
                <p className="text-[12.5px] text-[#c0c6d0] mt-3 leading-relaxed max-w-[480px]">
                  {data?.user?.bio || "VaIbHaVui-codes helped names, tokers, designer and developeresent."}
                </p>
              </div>

              <div className="flex flex-col items-center sm:items-end justify-between shrink-0 gap-4">
                {/* Counters */}
                <div className="flex gap-8 mt-1">
                  <div className="text-center sm:text-right">
                    <div className="text-[24px] font-bold text-white leading-none tracking-tight">
                      {data?.user?.public_repos || 12}
                    </div>
                    <div className="text-[10px] text-aura-muted uppercase tracking-wider font-semibold mt-1">
                      Repos
                    </div>
                  </div>
                  <div className="text-center sm:text-right">
                    <div className="text-[24px] font-bold text-white leading-none tracking-tight">
                      {data?.user?.followers || 8}
                    </div>
                    <div className="text-[10px] text-aura-muted uppercase tracking-wider font-semibold mt-1">
                      Followers
                    </div>
                  </div>
                </div>

                {/* View on GitHub Button */}
                <a
                  href={data?.user?.html_url || "https://github.com/VaIbHaVui-code"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 h-9 px-4 rounded-xl text-[12px] font-medium transition-all duration-300 border hover:shadow-[0_0_15px_rgba(255,255,255,0.15)] select-none font-sans"
                  style={{
                    background: "rgba(255,255,255,0.08)",
                    borderColor: "rgba(255,255,255,0.2)",
                    color: "#ffffff",
                  }}
                >
                  View on GitHub
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>

          </div>
        </div>

        {/* ROW 1 RIGHT: Quick Actions (col-span-1) */}
        <div className="lg:col-span-1 aura-glass rounded-2xl p-5 bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[12px] font-bold tracking-wider uppercase text-[#c0c6d0]">
              Quick Actions
            </h3>
            <ChevronUp size={14} className="text-aura-muted" />
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              className="w-full h-10 px-4 rounded-xl text-[12px] font-medium text-[#c0c6d0] transition-all border border-white/5 bg-white/2 hover:bg-white/5 hover:border-white/20 text-left flex items-center justify-between group"
              onClick={() => onExecute ? onExecute("Create a new GitHub repository.") : alert("Creating a new repository is currently pending orchestrator consent.")}
            >
              <span>New Repository</span>
              <Plus size={13} className="text-aura-muted group-hover:text-white transition-colors" />
            </button>
            <button
              className="w-full h-10 px-4 rounded-xl text-[12px] font-medium text-[#c0c6d0] transition-all border border-white/5 bg-white/2 hover:bg-white/5 hover:border-white/20 text-left flex items-center justify-between group"
              onClick={() => onExecute ? onExecute("Clone the repository to my local workspace.") : alert("Clone flow active. Specify path in Terminal panel.")}
            >
              <span>Clone Repo</span>
              <GitFork size={13} className="text-aura-muted group-hover:text-white transition-colors" />
            </button>
            <button
              className="w-full h-10 px-4 rounded-xl text-[12px] font-medium text-[#c0c6d0] transition-all border border-white/5 bg-white/2 hover:bg-white/5 hover:border-white/20 text-left flex items-center justify-between group"
              onClick={() => onExecute ? onExecute("Show unified workspace issues.") : alert("Showing unified workspace issues.")}
            >
              <span>View Issues</span>
              <Compass size={13} className="text-aura-muted group-hover:text-white transition-colors" />
            </button>
            <button
              className="w-full h-10 px-4 rounded-xl text-[12px] font-medium text-[#c0c6d0] transition-all border border-white/5 bg-white/2 hover:bg-white/5 hover:border-white/20 text-left flex items-center justify-between group"
              onClick={() => onExecute ? onExecute("Pull the latest commits.") : alert("Pulling latest telemetry commits...")}
            >
              <span>Pull Latest</span>
              <RefreshCw size={13} className="text-aura-muted group-hover:text-white transition-colors" />
            </button>
          </div>
        </div>

        {/* ROW 2 LEFT: Repositories inner grid (col-span-2) */}
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {(data?.recent_repos || data?.repos)?.map((repo) => (
            <motion.a
              key={repo.id}
              href={repo.html_url}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ y: -4, borderColor: "rgba(255,255,255,0.2)" }}
              className="aura-glass rounded-2xl p-5 bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl flex flex-col justify-between h-[140px] transition-all group"
            >
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-white tracking-wide truncate group-hover:text-white transition-colors">
                  {repo.name}
                </div>
                <p className="text-[10px] text-aura-muted mt-2 line-clamp-2 leading-relaxed">
                  {repo.description || "No description provided."}
                </p>
              </div>
              <div className="flex items-center justify-between mt-2 pt-1">
                <div className="text-[10px] text-aura-muted flex items-center gap-1.5 font-mono">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor: repo.language === "Python" ? "#d4d4d4" : "#e5e5e5",
                    }}
                  />
                  {repo.language || "Unknown"}
                </div>
                <div className="flex items-center gap-1 text-[#c0c6d0] text-[11px] font-semibold">
                  <Star size={11} className="text-[#ffd166] fill-[#ffd166]" />
                  {repo.stargazers_count || repo.stars || 0}
                </div>
              </div>
            </motion.a>
          ))}
        </div>

        {/* ROW 2 RIGHT: Contribution Heatmap (col-span-1) */}
        <div className="lg:col-span-1 aura-glass rounded-2xl p-4 flex flex-col justify-between bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl h-[140px]">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[12px] font-bold tracking-wider uppercase text-[#c0c6d0]">
              Contribution Graph
            </h3>
            <ChevronDown size={14} className="text-aura-muted" />
          </div>

          {/* 15x7 contribution grid */}
          <div className="flex-1 flex items-center justify-center pt-1 pb-1">
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(15, minmax(0, 1fr))",
                gap: "2px",
              }}
              className="w-full max-w-[150px] mx-auto"
            >
              {renderContributionCells()}
            </div>
          </div>

          {/* Legend indicators */}
          <div className="flex items-center justify-end gap-1.5 text-[9px] text-aura-muted uppercase font-semibold font-mono">
            <span>Less</span>
            <div className="w-2.5 h-2.5 rounded-[1px] bg-white/5" />
            <div className="w-2.5 h-2.5 rounded-[1px] bg-white/10" />
            <div className="w-2.5 h-2.5 rounded-[1px] bg-white/30" />
            <div className="w-2.5 h-2.5 rounded-[1px] bg-white" />
            <span>More</span>
          </div>
        </div>

        {/* ROW 3 LEFT: Recent Activity Timeline (col-span-2) */}
        <div className="lg:col-span-2 aura-glass rounded-2xl p-5 bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[12px] font-bold tracking-wider uppercase text-[#c0c6d0]">
                Recent Activity
              </h3>
              <ChevronUp size={14} className="text-aura-muted" />
            </div>

            <div className="flex flex-col mt-2 pl-1">
              {displayOps.map((op, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-white/2 border border-white/5 hover:bg-white/5 transition-colors group">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-black/40 border border-white/10 flex items-center justify-center shrink-0">
                      {op.type === "commit" ? <GitCommit size={12} color={op.color} /> : <GitBranch size={12} color={op.color} />}
                    </div>
                    <div>
                      <div className="text-[11.5px] font-medium text-white tracking-tight group-hover:text-emerald-400 transition-colors truncate max-w-[160px]">
                        {op.repo}
                      </div>
                      <div className="text-[10px] text-aura-muted truncate max-w-[160px]">
                        {op.desc}
                      </div>
                    </div>
                  </div>
                  <div className="text-[9.5px] text-aura-muted/50 font-mono shrink-0">
                    {op.time}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-2 border-t border-white/5 text-left">
            <a
              href="#"
              onClick={(e) => { e.preventDefault(); if(onExecute) onExecute("Load telemetry archive."); else alert("Telemetry archive loading..."); }}
              className="text-[11px] text-white hover:text-white/70 transition-colors uppercase font-mono font-bold tracking-wider"
            >
              View all activity →
            </a>
          </div>
        </div>

        {/* ROW 3 RIGHT: Languages Breakdown (col-span-1) */}
        <div className="lg:col-span-1 aura-glass rounded-2xl p-5 bg-[#0e0e17]/45 border border-white/5 backdrop-blur-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[12px] font-bold tracking-wider uppercase text-[#c0c6d0]">
                Languages Breakdown
              </h3>
              <BookOpen size={14} className="text-aura-muted" />
            </div>

            <div className="flex flex-col gap-4 mt-2">
              {[
                { name: "Python", percentage: 45, color: "#d4d4d4" },
                { name: "JavaScript", percentage: 30, color: "#e5e5e5" },
                { name: "TypeScript", percentage: 15, color: "#cccccc" },
                { name: "CSS", percentage: 7, color: "#ffffff" },
                { name: "Other", percentage: 3, color: "#888888" }
              ].map((lang, idx) => (
                <div key={idx} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#c0c6d0] font-semibold">{lang.name}</span>
                    <span className="text-aura-muted">{lang.percentage}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: lang.color }}
                    />
                    <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${lang.percentage}%` }}
                        transition={{ duration: 1, delay: idx * 0.1 }}
                        className="h-full rounded-full"
                        style={{ backgroundColor: lang.color }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="text-[9px] text-aura-muted uppercase font-semibold text-center mt-4 font-mono">
            Telemetry aggregated from 12 Repositories
          </div>
        </div>

      </div>
    </motion.div>
  );
}
