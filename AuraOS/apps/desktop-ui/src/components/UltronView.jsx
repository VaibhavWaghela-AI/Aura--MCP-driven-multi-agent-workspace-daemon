import React, { useState, useMemo, useEffect, useRef, Component } from "react";
import { AnimatePresence, motion } from "framer-motion";
import NeuralCore from "@/components/NeuralCore";
import KnowledgeGraph from "@/components/KnowledgeGraph";
import { useVoiceSynthesis } from "@/hooks/useVoiceSynthesis";
import {
  CheckCircle2, AlertTriangle, Zap, ArrowRight, Sparkles
} from "lucide-react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-red-900 text-white p-8">
          <div className="bg-black/50 p-6 rounded-xl">
            <h2 className="text-xl font-bold mb-4">Ultron UI Crashed</h2>
            <pre className="text-xs font-mono">{this.state.error?.toString()}</pre>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ───────────────────────────────────────────────────────────
 *  Task Summary Overlay — floating boxes connected to bot
 * ─────────────────────────────────────────────────────────── */
const TaskSummaryOverlay = ({ taskData, onViewResults, onDismiss }) => {
  const { isSpeaking, speak } = useVoiceSynthesis();
  const hasSpokeRef = useRef(false);
  const [showButton, setShowButton] = useState(false);

  // Extract agent messages and pair them with the most recent tool execution
  const steps = useMemo(() => {
    if (!taskData?.logs) return [];
    
    const pairedSteps = [];
    let lastTool = "OMNI CORE";
    
    for (const evt of taskData.logs) {
      if (evt.type === "tool_call" && evt.tool && evt.stdout !== "Executing...") {
        lastTool = evt.tool;
      } else if (evt.type === "agent_message" && evt.content) {
        // Skip short empty or filler messages
        if (evt.content.trim().length < 2) continue;
        
        pairedSteps.push({
          tool: lastTool.replace(/_/g, " "),
          humanText: evt.content.trim()
        });
      }
    }
    
    // If we have no agent messages (e.g. silent tool execution), fallback to just listing the tools
    if (pairedSteps.length === 0) {
       for (const evt of taskData.logs) {
         if (evt.type === "tool_call" && evt.tool && evt.stdout !== "Executing...") {
            pairedSteps.push({
               tool: evt.tool.replace(/_/g, " "),
               humanText: "Task executed successfully."
            });
         }
       }
    }
    
    return pairedSteps.slice(0, 8); // Max 8 boxes
  }, [taskData]);

  const hasUiRender = useMemo(
    () => taskData?.logs?.some(e => e.type === "ui_render") || false,
    [taskData]
  );

  // Speak the summary once
  useEffect(() => {
    if (!taskData?.finalText || hasSpokeRef.current) return;
    hasSpokeRef.current = true;
    
    // Truncate for speech (don't read a novel)
    const summary = taskData.finalText.slice(0, 500);
    speak(summary);

    // Show the "View Results" button after a delay
    const timer = setTimeout(() => setShowButton(true), 3000);
    return () => clearTimeout(timer);
  }, [taskData, speak]);

  if (!taskData) return null;

  // Split steps into left and right columns
  const leftSteps = steps.slice(0, Math.ceil(steps.length / 2));
  const rightSteps = steps.slice(Math.ceil(steps.length / 2));

  return (
    <div className="absolute inset-0 z-20 pointer-events-none">
      
      {/* Left Column HUD */}
      <div className="absolute left-10 top-1/2 -translate-y-1/2 flex flex-col gap-6 w-[380px] pointer-events-auto">
        {leftSteps.map((step, i) => (
          <motion.div
            key={`left-${i}`}
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.2 + i * 0.15, type: "spring" }}
            className="p-4 rounded-2xl backdrop-blur-2xl"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.1)",
              boxShadow: "0 10px 40px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.05)",
            }}
          >
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-white/[0.05]">
              <CheckCircle2 size={14} className="text-white/70" />
              <span className="text-white/90 font-medium tracking-wide text-xs uppercase">{step.tool}</span>
            </div>
            <div className="text-white/50 text-[11px] font-mono whitespace-pre-wrap max-h-[120px] overflow-y-auto aura-scroll pr-2 leading-relaxed">
              {step.humanText}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Right Column HUD */}
      <div className="absolute right-10 top-1/2 -translate-y-1/2 flex flex-col gap-6 w-[380px] pointer-events-auto">
        {rightSteps.map((step, i) => (
          <motion.div
            key={`right-${i}`}
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.4 + i * 0.15, type: "spring" }}
            className="p-4 rounded-2xl backdrop-blur-2xl"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.1)",
              boxShadow: "0 10px 40px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.05)",
            }}
          >
            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-white/[0.05]">
              <CheckCircle2 size={14} className="text-white/70" />
              <span className="text-white/90 font-medium tracking-wide text-xs uppercase">{step.tool}</span>
            </div>
            <div className="text-white/50 text-[11px] font-mono whitespace-pre-wrap max-h-[120px] overflow-y-auto aura-scroll pr-2 leading-relaxed">
              {step.humanText}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Speaking indicator */}
      {isSpeaking && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute bottom-32 left-1/2 -translate-x-1/2 pointer-events-none"
        >
          <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-black/40 border border-white/10 backdrop-blur-xl">
            <div className="flex gap-0.5">
              {[0, 1, 2, 3, 4].map(i => (
                <motion.div
                  key={i}
                  className="w-1 bg-white/70 rounded-full"
                  animate={{ height: [4, 16, 4] }}
                  transition={{ duration: 0.5, delay: i * 0.1, repeat: Infinity }}
                />
              ))}
            </div>
            <span className="text-[11px] font-mono text-white/60 uppercase tracking-wider">Omni AI speaking…</span>
          </div>
        </motion.div>
      )}

      {/* "View Detailed Results" button */}
      <AnimatePresence>
        {showButton && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute bottom-20 left-1/2 -translate-x-1/2 flex gap-3 pointer-events-auto"
          >
            {hasUiRender && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={onViewResults}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-[13px] font-semibold transition-all"
                style={{
                  background: "linear-gradient(135deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.02) 100%)",
                  border: "1px solid rgba(255,255,255,0.2)",
                  color: "#ffffff",
                  boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
                }}
              >
                <Sparkles size={14} />
                View Detailed Results
                <ArrowRight size={14} />
              </motion.button>
            )}
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onDismiss}
              className="flex items-center gap-2 px-4 py-3 rounded-xl text-[12px] font-medium transition-all"
              style={{
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.1)",
                color: "rgba(255,255,255,0.5)",
              }}
            >
              Dismiss
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════
 *  ULTRON VIEW — Main Export (Omni Core Hub)
 * ═══════════════════════════════════════════════════════════ */
export default function UltronView({ 
  activeAgents, 
  orchestrate, 
  closeAgent, 
  respondApproval, 
  cancelTask,
  activeTabId,
  setActiveTabId,
  completedTaskData,
  onClearTaskData,
}) {
  const isThinking = useMemo(() => {
    return Object.values(activeAgents).some(agent => agent.isActive);
  }, [activeAgents]);

  // Determine if the bot is currently speaking (for NeuralCore animation)
  const [botSpeaking, setBotSpeaking] = useState(false);

  return (
    <ErrorBoundary>
      <div className="absolute inset-0 z-0 overflow-hidden bg-[#050508] pointer-events-auto">
        
        {/* Background & Visualizers */}
        <KnowledgeGraph agentData={activeAgents} />
        
        <ErrorBoundary>
          <NeuralCore isThinking={isThinking} isSpeaking={botSpeaking} />
        </ErrorBoundary>

        {/* Task Summary Overlay — appears when a task just completed */}
        <AnimatePresence>
          {completedTaskData && (
            <TaskSummaryOverlay
              taskData={completedTaskData}
              onViewResults={() => setActiveTabId("__result__")}
              onDismiss={onClearTaskData}
            />
          )}
        </AnimatePresence>

        {/* Input bar at the bottom — always available */}
        <div className="absolute inset-0 z-30 flex items-end pb-8 justify-center pointer-events-none">
           <motion.div 
             initial={{ opacity: 0, y: 20 }}
             animate={{ opacity: 1, y: 0 }}
             className="pointer-events-auto max-w-2xl w-full px-4"
           >
             <div className="relative group">
                <input 
                  type="text" 
                  placeholder={completedTaskData 
                    ? "Ask a follow-up question…" 
                    : "Omni Control Protocol Active. Enter directive..."
                  }
                  className="w-full bg-black/30 border border-white/10 rounded-xl px-6 py-4 text-white placeholder-white/30 focus:outline-none focus:border-white/30 focus:bg-black/50 transition-all font-mono tracking-widest text-[14px] backdrop-blur-xl shadow-xl focus:shadow-2xl"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.target.value.trim()) {
                       // Clear previous task data when starting a new task
                       if (onClearTaskData) onClearTaskData();
                       orchestrate(e.target.value.trim());
                       e.target.value = '';
                    }
                  }}
                />
             </div>
           </motion.div>
        </div>
      </div>
    </ErrorBoundary>
  );
}
