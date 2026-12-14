import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { TerminalSquare, Activity, Cpu, GitBranch, Container, Plus, X } from "lucide-react";

const ICONS = {
  terminal: TerminalSquare,
  system: Activity,
  processes: Cpu,
  git: GitBranch,
  docker: Container,
};

export default function BottomDock({ agents, activeId, onSelect, onClose, staticTabs = [] }) {
  const dynamicTabs = Object.entries(agents).map(([id, a]) => ({
    id,
    title: a.title,
    icon: TerminalSquare,
    live: a.isActive,
    status: a.status,
    dynamic: true,
  }));

  const all = [...staticTabs, ...dynamicTabs];

  return (
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.15, duration: 0.5 }}
      className="aura-glass rounded-2xl px-3 py-2 flex items-center gap-2"
      data-testid="bottom-dock"
    >
      <div className="text-[10px] tracking-[0.2em] text-aura-muted uppercase mr-1 hidden md:block">
        Active Windows (Dock)
      </div>
      <div className="flex items-center gap-2 flex-1 overflow-x-auto aura-scroll">
        <AnimatePresence initial={false}>
          {all.map((t) => {
            const Icon = t.icon || TerminalSquare;
            const isActive = activeId === t.id;
            return (
              <motion.button
                key={t.id}
                layout
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                whileHover={{ y: -2 }}
                onClick={() => onSelect(t.id)}
                data-testid={`dock-tab-${t.id}`}
                className="group relative flex items-center gap-2 h-9 pl-2.5 pr-3 rounded-xl shrink-0 transition-colors"
                style={{
                  background: isActive ? "rgba(255,255,255,0.08)" : "transparent",
                  border: isActive ? "1px solid rgba(255,255,255,0.15)" : "1px solid transparent",
                }}
              >
                <Icon size={13} color={isActive ? "#ffffff" : "#a3adba"} />
                <span
                  className="text-[11.5px] whitespace-nowrap max-w-[180px] overflow-hidden text-ellipsis"
                  style={{ color: isActive ? "#ffffff" : "#c0c6d0" }}
                >
                  {t.title}
                </span>
                {t.live && <span className="aura-badge-dot" />}
                {t.status === "done" && (
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: "#ffffff", boxShadow: "0 0 8px rgba(255,255,255,0.8)" }}
                  />
                )}
                {t.status === "error" && (
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: "#888888", boxShadow: "0 0 8px rgba(136,136,136,0.8)" }}
                  />
                )}
                {t.dynamic && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      onClose && onClose(t.id);
                    }}
                    className="ml-1 opacity-0 group-hover:opacity-100 transition-opacity text-aura-muted hover:text-white"
                    data-testid={`dock-close-${t.id}`}
                  >
                    <X size={11} />
                  </span>
                )}
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>
      <button
        className="flex items-center gap-1.5 h-9 px-3 rounded-xl text-[11.5px] text-aura-muted hover:text-white hover:bg-white/5 transition-colors border border-dashed"
        style={{ borderColor: "rgba(255,255,255,0.08)" }}
        data-testid="dock-add-window"
      >
        <Plus size={13} />
        Add Window
      </button>
    </motion.div>
  );
}
