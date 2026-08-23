import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Terminal,
  Github,
  Send,
  Globe,
  BrainCircuit,
  Settings,
  Cpu,
  Network,
  UserCircle2,
  MessageSquare,
  Linkedin
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

const navItems = [
  { key: "terminal", label: "Terminal", icon: Terminal },
  { key: "system", label: "System", icon: Cpu },
  { key: "github", label: "GitHub", icon: Github },
  {
    key: "communication_hub",
    label: "Communication Hub",
    icon: MessageSquare,
    isSection: true,
    children: [
      { key: "telegram", label: "Telegram", icon: Send },
      { key: "linkedin", label: "LinkedIn", icon: Linkedin },
    ],
  },
  { key: "graph", label: "Graph", icon: Network },
  { key: "browser", label: "Browser", icon: Globe },
  { key: "memory", label: "Memory", icon: BrainCircuit },
  { key: "settings", label: "Settings", icon: Settings },
];

export default function LeftSidebar({ activeView, onSelect }) {
  const [hovered, setHovered] = useState(false);
  const { currentUser } = useAuth();
  const active = activeView || "terminal";

  const isCommChildActive = active === "telegram" || active === "linkedin";

  return (
    <motion.aside
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      animate={{ width: hovered ? 190 : 64 }}
      transition={{ type: "spring", stiffness: 260, damping: 30 }}
      className="aura-glass rounded-2xl flex flex-col justify-between py-3 overflow-hidden shrink-0 select-none"
      data-testid="left-sidebar"
    >
      <div className="flex flex-col gap-1 px-2 overflow-y-auto aura-scroll flex-1">
        {navItems.map((it) => {
          if (it.isSection) {
            const ParentIcon = it.icon;

            return (
              <div key={it.key} className="flex flex-col gap-1 my-0.5">
                {/* Category Header: Communication Hub */}
                <div
                  data-testid={`sidebar-${it.key}`}
                  className="relative flex items-center h-10 rounded-xl px-3 transition-colors"
                  style={{
                    background: isCommChildActive ? "rgba(255,255,255,0.04)" : "transparent",
                  }}
                >
                  <div className="flex items-center gap-3">
                    <ParentIcon
                      size={isCommChildActive ? 21 : 19}
                      className="shrink-0"
                      color={isCommChildActive ? "var(--accent-color, #ffffff)" : "#8f97a3"}
                    />
                    <AnimatePresence>
                      {hovered && (
                        <motion.span
                          key="lbl"
                          initial={{ opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -6 }}
                          transition={{ duration: 0.16 }}
                          className="font-medium tracking-wide text-[12px] whitespace-nowrap opacity-90"
                          style={{ color: isCommChildActive ? "var(--accent-color, #ffffff)" : "#c0c6d0" }}
                        >
                          {it.label}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Static Child Items (Telegram & LinkedIn) - Always Visible */}
                <div className="flex flex-col gap-1">
                  {it.children.map((child) => {
                    const ChildIcon = child.icon;
                    const isChildActive = active === child.key;
                    return (
                      <button
                        key={child.key}
                        data-testid={`sidebar-${child.key}`}
                        onClick={() => onSelect && onSelect(child.key)}
                        className="relative flex items-center gap-3 h-9 rounded-xl transition-colors hover:bg-white/5"
                        style={{
                          paddingLeft: hovered ? "1.75rem" : "0.75rem",
                          paddingRight: "0.75rem",
                          background: isChildActive ? "rgba(255,255,255,0.08)" : "transparent",
                          border: isChildActive ? "1px solid rgba(255,255,255,0.15)" : "1px solid transparent",
                        }}
                      >
                        <ChildIcon
                          size={isChildActive ? 19 : 17}
                          className="shrink-0"
                          color={isChildActive ? "var(--accent-color, #ffffff)" : "#8f97a3"}
                        />
                        <AnimatePresence>
                          {hovered && (
                            <motion.span
                              key="child-lbl"
                              initial={{ opacity: 0, x: -6 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -6 }}
                              transition={{ duration: 0.16 }}
                              className="font-medium tracking-wide text-[11.5px] whitespace-nowrap"
                              style={{ color: isChildActive ? "var(--accent-color, #ffffff)" : "#a3adba" }}
                            >
                              {child.label}
                            </motion.span>
                          )}
                        </AnimatePresence>
                        {isChildActive && (
                          <motion.div
                            layoutId="sidebar-indicator"
                            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-md"
                            style={{ background: "var(--accent-color, #ffffff)", boxShadow: "0 0 12px var(--accent-color, #ffffff)" }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          const Icon = it.icon;
          const isActive = active === it.key;
          return (
            <button
              key={it.key}
              data-testid={`sidebar-${it.key}`}
              onClick={() => {
                onSelect && onSelect(it.key);
              }}
              className="relative flex items-center gap-3 h-11 rounded-xl px-3 hover:bg-white/5 transition-colors"
              style={{
                background: isActive ? "rgba(255,255,255,0.08)" : "transparent",
                border: isActive ? "1px solid rgba(255,255,255,0.15)" : "1px solid transparent",
              }}
            >
              <Icon
                size={isActive ? 22 : 20}
                className="shrink-0"
                color={isActive ? "var(--accent-color, #ffffff)" : "#8f97a3"}
              />
              <AnimatePresence>
                {hovered && (
                  <motion.span
                    key="lbl"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.16 }}
                    className="font-medium tracking-wide text-[12.5px] whitespace-nowrap"
                    style={{ color: isActive ? "var(--accent-color, #ffffff)" : "#c0c6d0" }}
                  >
                    {it.label}
                  </motion.span>
                )}
              </AnimatePresence>
              {isActive && (
                <motion.div
                  layoutId="sidebar-indicator"
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-md"
                  style={{ background: "var(--accent-color, #ffffff)", boxShadow: "0 0 12px var(--accent-color, #ffffff)" }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="px-3 mt-3 shrink-0">
        <div className="flex items-center gap-2 h-10 rounded-xl">
          <div className="relative w-7 h-7 rounded-full bg-white/10 flex items-center justify-center shrink-0">
            {currentUser?.photoURL ? (
              <img src={currentUser.photoURL} alt="Profile" className="w-full h-full rounded-full object-cover" />
            ) : (
              <UserCircle2 size={26} className="text-aura-muted" />
            )}
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-green-500 ring-2 ring-[#0a0a0f]" />
          </div>
          <AnimatePresence>
            {hovered && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-[11px] leading-tight overflow-hidden">
                <div className="text-[12px] font-medium text-white truncate w-28">
                  {currentUser?.displayName || currentUser?.email?.split('@')[0] || "Aura User"}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 opacity-80">
                  <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#ffffff]"></div>
                  <div className="text-white text-[10px]">online</div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.aside>
  );
}
