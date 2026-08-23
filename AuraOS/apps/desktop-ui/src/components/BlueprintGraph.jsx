import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import * as LucideIcons from 'lucide-react';

/* ═══════════════════════════════════════════════════════════
 *  BLUEPRINT GRAPH — Unreal Engine 5 Style Execution Flow
 *  
 *  Renders the tool execution chain from an agent's logs
 *  as a visual node graph with pins, wires, and grid bg.
 * ═══════════════════════════════════════════════════════════ */

// ── Node Dimensions ────────────────────────────────────────
const NODE_W = 200;
const NODE_H = 72;
const NODE_GAP = 80;
const PIN_R = 6;
const PADDING_X = 40;
const PADDING_Y = 30;

// ── Category Colors ────────────────────────────────────────
const TOOL_COLORS = {
  supervisor:    { bg: '#1a1a3e', border: '#6366f1', pin: '#818cf8' },
  web_operator:  { bg: '#1a2e3e', border: '#06b6d4', pin: '#22d3ee' },
  web_search:    { bg: '#1a2e3e', border: '#06b6d4', pin: '#22d3ee' },
  sys_admin:     { bg: '#1a3e2a', border: '#10b981', pin: '#34d399' },
  researcher:    { bg: '#2e1a3e', border: '#a855f7', pin: '#c084fc' },
  execute_cli:   { bg: '#3e2a1a', border: '#f59e0b', pin: '#fbbf24' },
  bash:          { bg: '#3e2a1a', border: '#f59e0b', pin: '#fbbf24' },
  read_file:     { bg: '#1a3e3e', border: '#14b8a6', pin: '#2dd4bf' },
  write_file:    { bg: '#1a3e3e', border: '#14b8a6', pin: '#2dd4bf' },
  _start:        { bg: '#1e293b', border: '#3b82f6', pin: '#60a5fa' },
  _end:          { bg: '#1e293b', border: '#22c55e', pin: '#4ade80' },
  _default:      { bg: '#1e1e2e', border: '#64748b', pin: '#94a3b8' },
};

function getToolColor(toolName) {
  return TOOL_COLORS[toolName] || TOOL_COLORS._default;
}

// ── Grid Background Pattern ────────────────────────────────
function GridPattern({ width, height }) {
  return (
    <defs>
      <pattern id="bp-grid-small" width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="0.5" />
      </pattern>
      <pattern id="bp-grid-large" width="100" height="100" patternUnits="userSpaceOnUse">
        <rect width="100" height="100" fill="url(#bp-grid-small)" />
        <path d="M 100 0 L 0 0 0 100" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
      </pattern>
    </defs>
  );
}

// ── Single Blueprint Node ──────────────────────────────────
function BlueprintNode({ x, y, label, subtitle, color, isStart, isEnd, index }) {
  const IconComp = isStart ? LucideIcons.MessageSquare 
                 : isEnd ? LucideIcons.CheckCircle2 
                 : LucideIcons[label] || LucideIcons.Zap;

  return (
    <motion.g
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.08, duration: 0.4, ease: 'easeOut' }}
    >
      {/* Node glow */}
      <rect
        x={x - 2} y={y - 2}
        width={NODE_W + 4} height={NODE_H + 4}
        rx={14} ry={14}
        fill="none"
        stroke={color.border}
        strokeWidth="1"
        opacity="0.3"
        filter="url(#bp-glow)"
      />
      
      {/* Node body */}
      <rect
        x={x} y={y}
        width={NODE_W} height={NODE_H}
        rx={12} ry={12}
        fill={color.bg}
        stroke={color.border}
        strokeWidth="1.5"
      />

      {/* Title bar */}
      <rect
        x={x} y={y}
        width={NODE_W} height={24}
        rx={12} ry={12}
        fill={color.border}
        opacity="0.2"
      />
      {/* Bottom corners fix for title bar */}
      <rect
        x={x} y={y + 12}
        width={NODE_W} height={12}
        fill={color.border}
        opacity="0.2"
      />

      {/* Title text */}
      <text
        x={x + 32} y={y + 16}
        fill="white"
        fontSize="11"
        fontWeight="600"
        fontFamily="Inter, system-ui, sans-serif"
      >
        {label.length > 20 ? label.slice(0, 20) + '…' : label}
      </text>

      {/* Icon */}
      <foreignObject x={x + 8} y={y + 4} width={20} height={20}>
        <div xmlns="http://www.w3.org/1999/xhtml" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <IconComp size={14} color={color.pin} />
        </div>
      </foreignObject>

      {/* Subtitle / args */}
      {subtitle && (
        <text
          x={x + 12} y={y + 46}
          fill="rgba(255,255,255,0.4)"
          fontSize="9"
          fontFamily="'JetBrains Mono', monospace"
        >
          {subtitle.length > 28 ? subtitle.slice(0, 28) + '…' : subtitle}
        </text>
      )}

      {/* Status indicator */}
      <circle
        cx={x + NODE_W - 14} cy={y + 14}
        r={4}
        fill={isEnd ? '#22c55e' : color.pin}
        opacity="0.8"
      />

      {/* Input pin (left) */}
      {!isStart && (
        <circle
          cx={x} cy={y + NODE_H / 2}
          r={PIN_R}
          fill={color.bg}
          stroke={color.pin}
          strokeWidth="2"
        />
      )}

      {/* Output pin (right) */}
      {!isEnd && (
        <circle
          cx={x + NODE_W} cy={y + NODE_H / 2}
          r={PIN_R}
          fill={color.bg}
          stroke={color.pin}
          strokeWidth="2"
        />
      )}
    </motion.g>
  );
}

// ── Animated Wire (Bezier Curve) ───────────────────────────
function Wire({ x1, y1, x2, y2, color, index, isExecuting }) {
  const midX = (x1 + x2) / 2;
  const path = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;

  const wireColor = isExecuting ? "#eab308" : color;

  return (
    <motion.g
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: index * 0.08 + 0.15, duration: 0.3 }}
    >
      {/* Wire glow */}
      <path
        d={path}
        fill="none"
        stroke={wireColor}
        strokeWidth="3"
        opacity={isExecuting ? "0.4" : "0.15"}
      />
      {/* Wire line */}
      <motion.path
        d={path}
        fill="none"
        stroke={wireColor}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray={isExecuting ? "6 6" : "none"}
        initial={{ pathLength: 0 }}
        animate={
          isExecuting
            ? { pathLength: 1, strokeDashoffset: [24, 0] }
            : { pathLength: 1, strokeDashoffset: 0 }
        }
        transition={
          isExecuting
            ? { duration: 0.5, repeat: Infinity, ease: "linear" }
            : { delay: index * 0.08, duration: 0.5, ease: "easeInOut" }
        }
      />
      {/* Animated pulse dot */}
      {isExecuting && (
        <circle r="3" fill="#eab308" opacity="0.8">
          <animateMotion dur="1s" repeatCount="indefinite" path={path} />
        </circle>
      )}
    </motion.g>
  );
}

/* ═══════════════════════════════════════════════════════════
 *  MAIN EXPORT
 * ═══════════════════════════════════════════════════════════ */
export default function BlueprintGraph({ logs, onOpenGraph }) {
  const nodes = useMemo(() => {
    if (!logs || logs.length === 0) return [];

    // Find the index of the most recent task_started
    const lastStartIndex = logs.map(e => e.type).lastIndexOf('task_started');
    // Slice logs to only include events for the current/most recent task
    const currentTaskLogs = lastStartIndex >= 0 ? logs.slice(lastStartIndex) : logs;

    // Extract tool_call events to build the execution chain
    const toolEvents = currentTaskLogs.filter(e => e.type === 'tool_call' && e.tool);
    
    // Deduplicate consecutive same-tool events (keep last for stdout)
    const deduped = [];
    for (const evt of toolEvents) {
      const last = deduped[deduped.length - 1];
      if (last && last.tool === evt.tool) {
        // Merge: keep the one with stdout
        if (evt.stdout && evt.stdout !== 'Executing...') {
          deduped[deduped.length - 1] = evt;
        }
      } else {
        deduped.push(evt);
      }
    }

    // Find prompt and result for the MOST RECENT task
    const startEvt = currentTaskLogs.find(e => e.type === 'task_started');
    const endEvt = currentTaskLogs.find(e => e.type === 'task_complete');

    const chain = [];

    // Start node
    chain.push({
      id: '_start',
      label: 'User Query',
      subtitle: startEvt?.prompt?.slice(0, 30) || 'Input',
      color: getToolColor('_start'),
      isStart: true,
    });

    // Tool nodes
    for (const evt of deduped) {
      const argsStr = evt.args ? Object.values(evt.args).join(', ') : '';
      chain.push({
        id: evt.tool + '-' + chain.length,
        label: evt.tool,
        subtitle: argsStr || evt.stdout?.slice(0, 30) || '',
        color: getToolColor(evt.tool),
        isExecuting: evt.stdout === 'Executing...'
      });
    }

    // End node
    chain.push({
      id: '_end',
      label: 'Result',
      subtitle: endEvt?.result?.slice(0, 30) || 'Complete',
      color: getToolColor('_end'),
      isEnd: true,
    });

    return chain;
  }, [logs]);

  if (nodes.length <= 2) return null; // No tools used, skip rendering

  // Calculate SVG dimensions
  const totalW = nodes.length * (NODE_W + NODE_GAP) - NODE_GAP + PADDING_X * 2;
  const totalH = NODE_H + PADDING_Y * 2;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full my-3 rounded-2xl overflow-hidden border border-white/[0.08] bg-[#0a0a1a]"
    >
      {/* Header */}
      <div className="px-4 py-2 border-b border-white/[0.06] bg-white/[0.02] flex items-center gap-2">
        <LucideIcons.Workflow size={14} className="text-[#818cf8]" />
        <span className="text-[11px] font-semibold text-white/60 tracking-wider uppercase">Execution Blueprint</span>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-[10px] text-white/25 font-mono">{nodes.length - 2} tools</span>
          {onOpenGraph && (
            <button
              onClick={onOpenGraph}
              className="p-1 rounded bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-colors"
              title="Jump to Node Graph Page"
            >
              <LucideIcons.ExternalLink size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Graph Canvas */}
      <div className="overflow-x-auto aura-scroll">
        <svg
          width={totalW}
          height={totalH}
          viewBox={`0 0 ${totalW} ${totalH}`}
          xmlns="http://www.w3.org/2000/svg"
          className="block"
        >
          <GridPattern width={totalW} height={totalH} />
          
          {/* Glow filter */}
          <defs>
            <filter id="bp-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Background */}
          <rect width={totalW} height={totalH} fill="url(#bp-grid-large)" />

          {/* Wires */}
          {nodes.slice(0, -1).map((node, i) => {
            const x1 = PADDING_X + i * (NODE_W + NODE_GAP) + NODE_W;
            const y1 = PADDING_Y + NODE_H / 2;
            const x2 = PADDING_X + (i + 1) * (NODE_W + NODE_GAP);
            const y2 = PADDING_Y + NODE_H / 2;
            const nextNode = nodes[i + 1];
            return (
              <Wire
                key={`wire-${i}`}
                x1={x1} y1={y1}
                x2={x2} y2={y2}
                color={nextNode.color.pin}
                index={i}
                isExecuting={nextNode.isExecuting}
              />
            );
          })}

          {/* Nodes */}
          {nodes.map((node, i) => (
            <BlueprintNode
              key={node.id}
              x={PADDING_X + i * (NODE_W + NODE_GAP)}
              y={PADDING_Y}
              label={node.label}
              subtitle={node.subtitle}
              color={node.color}
              isStart={node.isStart}
              isEnd={node.isEnd}
              index={i}
            />
          ))}
        </svg>
      </div>
    </motion.div>
  );
}
