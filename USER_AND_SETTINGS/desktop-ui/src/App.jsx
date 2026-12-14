import React, { useCallback, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import TopBar from "@/components/TopBar";
import LeftSidebar from "@/components/LeftSidebar";
import RightSidebar from "@/components/RightSidebar";
import BottomDock from "@/components/BottomDock";
import MainFocus from "@/components/MainFocus";
import FloatingWindow from "@/components/FloatingWindow";
import GithubView from "@/components/GithubView";
import TelegramView from "@/components/TelegramView";
import SysAdminView from "@/components/SysAdminView";
import PluginGraphView from "@/components/PluginGraphView";
import WhatsAppView from "@/components/WhatsAppView";
import InstagramView from "@/components/InstagramView";
import LinkedInView from "@/components/LinkedInView";
import BrowserView from "@/components/BrowserView";
import MemoryView from "@/components/MemoryView";
import useAuraSocket from "@/hooks/useAuraSocket";
import BackgroundScene from "@/components/BackgroundScene";
import AuthLayout from "@/components/auth/AuthLayout";
import SettingsView from "@/components/SettingsView";
import { useAuth } from "@/contexts/AuthContext";
import LandingPage from "@/components/LandingPage";

const STATIC_TABS = [
  { id: "terminal", title: "Terminal", live: true },
  { id: "system", title: "System", live: true },
  { id: "github", title: "GitHub", live: true },
  { id: "telegram", title: "Telegram", live: true },
  { id: "graph", title: "Graph", live: true },
  { id: "browser", title: "Browser" },
  { id: "memory", title: "Memory" },
  { id: "settings", title: "Settings" },
];

export default function App() {
  const { currentUser } = useAuth();
  const [activeTabId, setActiveTabId] = useState("terminal");
  const [showLanding, setShowLanding] = useState(true);

  // ── Cinematic Flow State ──────────────────────────────────────
  // Stores the data of the last completed task for Omni Core presentation
  const [completedTaskData, setCompletedTaskData] = useState(null);

  // Called by useAuraSocket when a task finishes successfully.
  const handleTaskComplete = useCallback((taskData) => {
    setCompletedTaskData(taskData);
    // Keep user in the current chat view to see the inline dynamic UI
  }, []);

  const {
    activeAgents,
    telegramEvents,
    orchestrate,
    closeAgent,
    respondApproval,
    cancelTask,
  } = useAuraSocket({ onTaskComplete: handleTaskComplete });

  const [rightOpen, setRightOpen] = useState(true);

  const handleExecute = async (prompt) => {
    const newTaskId = await orchestrate(prompt);
    if (newTaskId) setActiveTabId(newTaskId);
  };

  const renderMainContent = () => {
    // ── Static views ───────────────────────────────────────────
    if (activeTabId === "settings") {
      return <SettingsView />;
    }
    if (activeTabId === "github") {
      return <GithubView completedTaskData={completedTaskData} onExecute={handleExecute} />;
    }
    if (activeTabId === "telegram") {
      return <TelegramView completedTaskData={completedTaskData} activeAgents={activeAgents} telegramEvents={telegramEvents} onExecute={handleExecute} />;
    }
    if (activeTabId === "system") {
      return <SysAdminView activeAgents={activeAgents} onExecute={handleExecute} />;
    }
    if (activeTabId === "whatsapp") {
      return <WhatsAppView onExecute={handleExecute} />;
    }
    if (activeTabId === "instagram") {
      return <InstagramView onExecute={handleExecute} />;
    }
    if (activeTabId === "linkedin") {
      return <LinkedInView onExecute={handleExecute} />;
    }
    if (activeTabId === "graph") {
      return <PluginGraphView />;
    }
    if (activeTabId === "browser") {
      return <BrowserView onExecute={handleExecute} completedTaskData={completedTaskData} activeAgents={activeAgents} />;
    }
    if (activeTabId === "memory") {
      return <MemoryView onExecute={handleExecute} />;
    }

    // ── Stage 2: FloatingWindow (AI executing, chat stream) ───
    const currentAgent = activeAgents[activeTabId];
    if (currentAgent) {
      return (
        <FloatingWindow
          taskId={activeTabId}
          agent={currentAgent}
          onClose={() => {
            closeAgent(activeTabId);
            setActiveTabId("terminal");
          }}
          onApprove={() => respondApproval(activeTabId, "approve")}
          onDeny={(feedback) => respondApproval(activeTabId, "deny", feedback)}
          onCancel={() => cancelTask(activeTabId)}
          onSend={(msg) => orchestrate(msg, activeTabId)}
          onOpenGraph={() => setActiveTabId("graph")}
        />
      );
    }

    // ── Stage 1: MainFocus (User types task) ──────────────────
    return <MainFocus onExecute={async (prompt) => {
      const newTaskId = await orchestrate(prompt);
      if (newTaskId) setActiveTabId(newTaskId);
    }} />;
  };

  if (!currentUser) {
    if (showLanding) {
      return <LandingPage onEnter={() => setShowLanding(false)} />;
    }
    return <AuthLayout />;
  }

  return (
    <div className="h-screen w-screen bg-[#050508] text-white overflow-hidden flex flex-col font-sans select-none relative">
      {/* Background 3D Scene */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <BackgroundScene activeTabId={activeTabId} />
      </div>

      <TopBar connected={true} mockMode={false} metrics={{ cpu: 12, gpu: 34, ram: 16.4 }} onOpenSettings={() => setActiveTabId("settings")} />
      <div className="flex-1 flex overflow-hidden p-2 gap-2 z-10 relative">

        <LeftSidebar activeView={activeTabId} onSelect={setActiveTabId} />

        <main className="flex-1 relative rounded-2xl overflow-hidden flex flex-col">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTabId}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.3 }}
              className="absolute inset-0 flex flex-col"
            >
              {renderMainContent()}
            </motion.div>
          </AnimatePresence>
        </main>

        <RightSidebar
          open={rightOpen}
          onToggle={() => setRightOpen(r => !r)}
          metrics={{ cpu: 12, gpu: 34, ram: 16.4, disk: 120 }}
          history={[]}
          activeView={activeTabId}
        />
      </div>

      <div className="z-20 relative px-2 pb-2">
        <BottomDock
          staticTabs={STATIC_TABS}
          agents={activeAgents || {}}
          activeId={activeTabId}
          onSelect={setActiveTabId}
          onClose={closeAgent}
        />
      </div>
    </div>
  );
}
