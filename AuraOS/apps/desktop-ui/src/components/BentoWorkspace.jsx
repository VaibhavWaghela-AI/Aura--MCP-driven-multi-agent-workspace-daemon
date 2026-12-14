import React, { useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import GitHubPaneBody from './GitHubPaneBody';
import CyberGraph from './CyberGraph';
import ToolForm from './ToolForm';
import AssistantPane from './AssistantPane';

// ══════════════════════════════════════════════════════════════════════
//  GENERIC PANE REGISTRY
//  Maps known agent/tool node names to user-friendly labels and accents.
//  Any unknown tool gets auto-styled with a generic terminal pane.
// ══════════════════════════════════════════════════════════════════════
const PANE_REGISTRY = {
  supervisor:    { label: 'Neural Core',       icon: '◆', accent: '#00dd66' },
  sys_admin:     { label: 'System Monitor',    icon: '⚙', accent: '#00dd66' },
  web_operator:  { label: 'Web Operator',      icon: '◉', accent: '#00b8cc' },
  web_browser:   { label: 'Web Browser',       icon: '🌐', accent: '#00b8cc' },
  chrome_viewer: { label: 'Visual Feed',       icon: '◎', accent: '#00b8cc' },
  code_git:      { label: 'Code & Git',        icon: '⬡', accent: '#cc00b8' },
  file_system:   { label: 'File System',       icon: '📁', accent: '#cc8800' },
  telegram:      { label: 'Telegram',          icon: '✈', accent: '#2299cc' },
  whatsapp:      { label: 'WhatsApp',          icon: '💬', accent: '#1faa55' },
  linkedin:      { label: 'LinkedIn',          icon: '◈', accent: '#0a55a0' },
  personal_assistant: { label: 'Assistant Hub', icon: '✦', accent: '#cc0044' },
  execute_tool:  { label: 'Executing Tool',    icon: '⚡', accent: '#cc8800' },
  approval_gate: { label: 'Approval Gate',     icon: '⛔', accent: '#cc2233' },
};

/**
 * Look up pane info for any agent key. If not found, generates
 * a clean label from the key name and assigns a default accent.
 */
function getPaneInfo(id) {
  if (PANE_REGISTRY[id]) return PANE_REGISTRY[id];
  // Auto-generate a friendly label from the key
  const label = id
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return { label, icon: '▣', accent: '#9900cc' };
}

// ══════════════════════════════════════════════════════════════════════
//  HYPRLAND-STYLE DWINDLE LAYOUT (Binary Space Partitioning)
// ══════════════════════════════════════════════════════════════════════
const calculateDwindleLayout = (count) => {
  const layouts = [];
  let x = 0, y = 0, w = 100, h = 100;

  for (let i = 0; i < count; i++) {
    if (i === count - 1) {
      layouts.push({ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` });
    } else {
      if (i % 2 === 0) {
        layouts.push({ left: `${x}%`, top: `${y}%`, width: `${w / 2}%`, height: `${h}%` });
        x += w / 2;
        w /= 2;
      } else {
        layouts.push({ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h / 2}%` });
        y += h / 2;
        h /= 2;
      }
    }
  }
  return layouts;
};

// ══════════════════════════════════════════════════════════════════════
//  AGENT PANE COMPONENT
// ══════════════════════════════════════════════════════════════════════
const AgentPane = ({ id, data, layoutStyle, onQuickAction, onFormSubmit, onFormCancel }) => {
  const scrollRef = useRef(null);
  const paneInfo = getPaneInfo(id);

  // Auto-scroll to bottom of the logs
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [data.logs]);

  return (
    <motion.div
        className="agent-pane bento-tile cartoon-wobble-active"
        style={layoutStyle}
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.8, y: -20 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
      >
        {/* Header */}
        <div
          className="agent-pane__header panel-header"
          style={{
            borderBottom: '2px solid #232220',
          }}
        >
          <div className="agent-pane__header-left">
            <span style={{ color: paneInfo.accent }}>{paneInfo.icon}</span>
            <span style={{ fontWeight: 'bold', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#111' }}>
              {paneInfo.label} <span style={{ fontSize: '9px', fontFamily: 'monospace', color: '#888' }}>({id})</span>
            </span>
          </div>
          <div className="agent-pane__header-right">
            <span
              className={`agent-pane__status-tag ${data.isActive ? 'agent-pane__status-tag--active' : 'agent-pane__status-tag--done'}`}
              style={data.isActive ? { borderColor: `${paneInfo.accent}80`, color: paneInfo.accent } : {}}
            >
              {data.isActive ? 'ACTIVE' : 'DONE'}
            </span>
            <span style={{ opacity: 0.5, fontSize: '9px' }}>{data.task || ''}</span>
            <div className="agent-pane__controls" style={{ display: 'flex', gap: '6px', opacity: 0.8 }}>
              <div style={{ width: '10px', height: '10px', borderRadius: '50%', border: '1.5px solid #232220' }} />
              <div style={{ width: '10px', height: '10px', borderRadius: '50%', border: '1.5px solid #232220' }} />
              <div style={{ width: '10px', height: '10px', borderRadius: '50%', border: '1.5px solid #232220' }} />
            </div>
          </div>
        </div>

        {/* Body */}
        <div
          ref={scrollRef}
          className="agent-pane__body"
          style={id === 'code_git' || id === 'personal_assistant' || data.form ? { padding: 0 } : { color: `${paneInfo.accent}e6` }}
        >
          {id === 'code_git' ? (
            <GitHubPaneBody onQuickAction={onQuickAction} />
          ) : id === 'personal_assistant' ? (
            <AssistantPane onQuickAction={onQuickAction} finalResponse={data.finalResponse} />
          ) : data.form ? (
            <ToolForm config={{...data.form, accent: paneInfo.accent}} onSubmit={onFormSubmit} onCancel={onFormCancel} />
          ) : data.type === 'image_viewer' && data.images && data.images.length > 0 ? (
            <div className="agent-pane__image-viewer">
              <img src={data.images[data.images.length - 1]} alt="Live Capture" />
            </div>
          ) : data.logs && data.logs.length > 0 ? (
            <>
              {data.logs.map((log, idx) => (
                <motion.div
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.15 }}
                  key={idx}
                  className="agent-pane__log-line"
                >
                  <span className="agent-pane__log-prompt">{'>'}</span>
                  <span className="agent-pane__log-text">{log}</span>
                </motion.div>
              ))}

              {/* ── RENDER GENERIC FINAL RESPONSE BANNER ── */}
              <AnimatePresence>
                {data.finalResponse && id !== 'personal_assistant' && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.5, delay: 0.2 }}
                    style={{
                      marginTop: '16px',
                      padding: '16px',
                      background: `linear-gradient(135deg, ${paneInfo.accent}20 0%, transparent 100%)`,
                      borderLeft: `3px solid ${paneInfo.accent}`,
                      borderRadius: '4px',
                      color: '#fff',
                      fontFamily: 'monospace',
                      fontSize: '0.9rem',
                      lineHeight: '1.5',
                      position: 'relative'
                    }}
                  >
                    <strong style={{ color: paneInfo.accent, display: 'block', marginBottom: '8px' }}>[AI SYS-OP REPORT]</strong>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{data.finalResponse}</div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          ) : (
            <div className="agent-pane__placeholder" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', opacity: 0.8 }}>
              {data.isActive ? (
                <CyberGraph color={paneInfo.accent} />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <div style={{ fontSize: '2rem', color: paneInfo.accent, marginBottom: '0.5rem' }}>✓</div>
                  <div style={{ letterSpacing: '2px', fontSize: '0.8rem', color: paneInfo.accent }}>
                    [SYS] THREAD COMPLETE
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
    </motion.div>
  );
}

// ══════════════════════════════════════════════════════════════════════
//  BENTO WORKSPACE (Dynamic Tiling Container)
// ══════════════════════════════════════════════════════════════════════
export default function BentoWorkspace({ activeAgents = {}, onQuickAction, onFormSubmit, onFormCancel }) {
  // Include both active AND recently completed agents for display, 
  // BUT exclude DONE agents that have absolutely no visual content (no logs, no images).
  const activeList = Object.entries(activeAgents)
    .filter(([id, data]) => {
      if (!data) return false;
      if (data.isActive) return true; // Always show active panes
      // If it's DONE, only show it if it has something to display or if it's the custom git UI
      const hasLogs = data.logs && data.logs.length > 0;
      const hasImages = data.type === 'image_viewer' && data.images && data.images.length > 0;
      const isCustomUI = id === 'code_git';
      return hasLogs || hasImages || isCustomUI;
    })
    .map(([id, data]) => ({ id, data }));

  if (activeList.length === 0) return null;

  const dwindleLayouts = calculateDwindleLayout(activeList.length);

  return (
    <div className="bento-workspace">
      <AnimatePresence>
        {activeList.map((agent, index) => (
          <AgentPane
            key={agent.id}
            id={agent.id}
            data={agent.data}
            layoutStyle={dwindleLayouts[index]}
            onQuickAction={onQuickAction}
            onFormSubmit={onFormSubmit}
            onFormCancel={onFormCancel}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}
