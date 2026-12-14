import React from 'react';
import { motion } from 'framer-motion';
import * as LucideIcons from 'lucide-react';
import DynamicChart from './DynamicChart';
import DynamicTable from './DynamicTable';

/* ═══════════════════════════════════════════════════════════
 *  ATOMIC PRIMITIVE RENDERERS
 *  These are the "Lego blocks" the AI snaps together to
 *  build any UI layout it can imagine, for any plugin.
 * ═══════════════════════════════════════════════════════════ */

// ── Color Palette ──────────────────────────────────────────
const COLORS = {
  white:   '#e5e5e5',
  muted:   '#a3a3a3',
  dim:     '#525252',
  cyan:    '#00e5ff',
  magenta: '#d946ef',
  green:   '#34d399',
  red:     '#f87171',
  amber:   '#fbbf24',
  purple:  '#a78bfa',
  blue:    '#60a5fa',
  orange:  '#fb923c',
  pink:    '#f472b6',
  dark:    '#1e293b',
  gray:    '#6b7280',
  slate:   '#475569',
  teal:    '#2dd4bf',
  indigo:  '#818cf8',
  lime:    '#a3e635',
  yellow:  '#facc15',
};

// Gradient-safe colors (brighter versions for glow effects)
const GRADIENT_COLORS = {
  ...COLORS,
  white:   '#ffffff',
  dark:    '#334155',
  gray:    '#9ca3af',
  slate:   '#64748b',
};

const resolveColor = (c) => COLORS[c] || c || COLORS.white;
const resolveGradientColor = (c) => GRADIENT_COLORS[c] || c || GRADIENT_COLORS.white;

// ── Hex to RGBA helper (ensures valid CSS for transparency) ──
function hexToRgba(hex, alpha) {
  // Handle named colors that resolve to our palette
  const resolved = COLORS[hex] || hex || '#ffffff';
  // If it's already an rgba, just return it
  if (resolved.startsWith('rgba')) return resolved;
  // Parse hex
  const clean = resolved.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 0;
  const g = parseInt(clean.substring(2, 4), 16) || 0;
  const b = parseInt(clean.substring(4, 6), 16) || 0;
  return `rgba(${r},${g},${b},${alpha})`;
}

// ── Size Scales ────────────────────────────────────────────
const TEXT_SIZE = {
  xs: 'text-[10px]',
  sm: 'text-[12px]',
  md: 'text-[14px]',
  lg: 'text-[18px]',
  xl: 'text-[24px]',
  '2xl': 'text-[32px]',
  '3xl': 'text-[40px]',
};

const ICON_SIZE = {
  xs: 12,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
  '2xl': 48,
  '3xl': 64,
};

const GAP_SIZE = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
};

const resolveGap = (g) => {
  if (!g) return undefined;
  if (GAP_SIZE[g] !== undefined) return `${GAP_SIZE[g]}px`;
  if (typeof g === 'number') return `${g * 4}px`;
  return undefined;
};

const FONT_WEIGHT = {
  normal: 'font-normal',
  medium: 'font-medium',
  semibold: 'font-semibold',
  bold: 'font-bold',
};

// ── Recursive Node Renderer ────────────────────────────────
function RenderNode({ node, onAction, index = 0 }) {
  if (!node || !node.type) return null;

  const children = node.children?.map((child, i) => (
    <RenderNode key={i} node={child} onAction={onAction} index={i} />
  ));

  switch (node.type) {

    // ── Layout: Card ──────────────────────────────────
    case 'Card': {
      const g0 = resolveGradientColor(node.gradient?.[0]);
      const g1 = resolveGradientColor(node.gradient?.[1]);
      const hasGradient = node.gradient && g0 && g1;
      return (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.08, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="relative p-5 rounded-2xl border border-white/[0.07] backdrop-blur-xl flex flex-col gap-3 overflow-hidden"
          style={{
            background: hasGradient
              ? `linear-gradient(145deg, ${hexToRgba(g0, 0.12)}, ${hexToRgba(g1, 0.05)})`
              : 'rgba(255,255,255,0.025)',
            boxShadow: hasGradient
              ? `0 0 40px ${hexToRgba(g0, 0.06)}, inset 0 1px 0 rgba(255,255,255,0.04)`
              : 'inset 0 1px 0 rgba(255,255,255,0.04)',
          }}
        >
          {/* Subtle top-edge glow */}
          {hasGradient && (
            <div
              className="absolute top-0 left-0 right-0 h-px"
              style={{ background: `linear-gradient(90deg, transparent, ${hexToRgba(g0, 0.3)}, transparent)` }}
            />
          )}
          {children}
        </motion.div>
      );
    }

    // ── Layout: HStack ────────────────────────────────
    case 'HStack':
      return (
        <div
          className="flex items-center gap-3 flex-wrap"
          style={{
            justifyContent: node.justify === 'space-between' ? 'space-between'
              : node.justify === 'center' ? 'center'
              : node.justify === 'end' ? 'flex-end'
              : 'flex-start',
            alignItems: node.align || 'center',
            gap: resolveGap(node.gap),
          }}
        >
          {children}
        </div>
      );

    // ── Layout: VStack ────────────────────────────────
    case 'VStack':
      return (
        <div
          className="flex flex-col gap-3"
          style={{
            alignItems: node.align || 'stretch',
            gap: resolveGap(node.gap),
          }}
        >
          {children}
        </div>
      );

    // ── Layout: Grid ──────────────────────────────────
    case 'Grid':
      return (
        <div
          className="grid gap-4"
          style={{
            gridTemplateColumns: `repeat(${node.cols || 2}, 1fr)`,
          }}
        >
          {children}
        </div>
      );

    // ── Primitive: Text ───────────────────────────────
    case 'Text':
      return (
        <span
          className={`${TEXT_SIZE[node.size || 'md']} ${FONT_WEIGHT[node.weight || 'normal']} ${node.mono ? 'font-mono' : ''} leading-relaxed`}
          style={{ color: resolveColor(node.color) }}
        >
          {node.content}
        </span>
      );

    // ── Primitive: Badge ──────────────────────────────
    case 'Badge': {
      const c = resolveColor(node.color || 'cyan');
      return (
        <motion.span
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: index * 0.05 }}
          className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border"
          style={{
            color: c,
            backgroundColor: hexToRgba(c, 0.1),
            borderColor: hexToRgba(c, 0.2),
            boxShadow: `0 0 12px ${hexToRgba(c, 0.08)}`,
          }}
        >
          {node.label}
        </motion.span>
      );
    }

    // ── Primitive: Icon ───────────────────────────────
    case 'Icon': {
      const IconComp = LucideIcons[node.name] || LucideIcons.CircleDot;
      const parsedSize = ICON_SIZE[node.size] || (typeof node.size === 'number' ? node.size : parseInt(node.size, 10)) || 18;
      const iconColor = resolveColor(node.color || 'cyan');
      return (
        <div
          className="shrink-0 flex items-center justify-center"
          style={{
            width: node.boxSize ? `${node.boxSize}px` : undefined,
            height: node.boxSize ? `${node.boxSize}px` : undefined,
            filter: `drop-shadow(0 0 6px ${hexToRgba(iconColor, 0.3)})`,
          }}
        >
          <IconComp
            size={parsedSize}
            style={{ color: iconColor }}
            strokeWidth={1.8}
          />
        </div>
      );
    }

    // ── Primitive: Button ─────────────────────────────
    case 'Button': {
      const bc = resolveColor(node.color || 'cyan');
      return (
        <motion.button
          whileHover={{ scale: 1.03, boxShadow: `0 0 20px ${hexToRgba(bc, 0.2)}` }}
          whileTap={{ scale: 0.97 }}
          onClick={() => onAction && node.action && onAction(node.action)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border backdrop-blur-md transition-colors cursor-pointer"
          style={{
            color: bc,
            borderColor: hexToRgba(bc, 0.25),
            backgroundColor: hexToRgba(bc, 0.08),
          }}
        >
          {node.icon && (() => {
            const BtnIcon = LucideIcons[node.icon];
            return BtnIcon ? <BtnIcon size={14} /> : null;
          })()}
          {node.label}
        </motion.button>
      );
    }

    // ── Primitive: Image ──────────────────────────────
    case 'Image':
      return (
        <img
          src={node.src}
          alt={node.alt || ''}
          className="rounded-xl max-h-[300px] object-cover w-full border border-white/[0.08]"
        />
      );

    // ── Primitive: Divider ────────────────────────────
    case 'Divider':
      return (
        <div
          className="w-full h-px my-2"
          style={{
            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.08), transparent)',
          }}
        />
      );

    // ── Primitive: ProgressBar ────────────────────────
    case 'ProgressBar': {
      const pc = resolveColor(node.color || 'cyan');
      return (
        <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${node.value || 0}%` }}
            transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
            className="h-full rounded-full"
            style={{
              background: `linear-gradient(90deg, ${pc}, ${hexToRgba(pc, 0.6)})`,
              boxShadow: `0 0 8px ${hexToRgba(pc, 0.4)}`,
            }}
          />
        </div>
      );
    }

    // ── Primitive: Spacer ─────────────────────────────
    case 'Spacer':
      return <div className="flex-1" />;

    // ── Power: Chart (delegates to DynamicChart) ──────
    case 'LineChart':
    case 'BarChart':
    case 'AreaChart': {
      const chartType = node.type.replace('Chart', '').toLowerCase();
      return <DynamicChart type={chartType} {...node.props} />;
    }

    // ── Power: DataTable (delegates to DynamicTable) ──
    case 'DataTable':
      return <DynamicTable {...node.props} />;

    // ── Fallback ──────────────────────────────────────
    default:
      return (
        <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400 text-xs font-mono">
          Unknown: {node.type}
        </div>
      );
  }
}

/* ═══════════════════════════════════════════════════════════
 *  DYNAMIC RENDERER — Top-level container
 * ═══════════════════════════════════════════════════════════ */
export default function DynamicRenderer({ ui, onAction }) {
  if (!ui) return null;

  // Support both flat component arrays (legacy) and recursive trees
  const isLegacy = ui.components && !ui.children;

  return (
    <motion.div
      initial={{ opacity: 0, y: 15, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="w-full my-4 overflow-hidden rounded-2xl border border-white/[0.06] backdrop-blur-xl"
      style={{
        background: 'linear-gradient(160deg, rgba(15,23,42,0.95), rgba(2,6,23,0.98))',
        boxShadow: '0 4px 40px rgba(0,0,0,0.4), 0 0 1px rgba(255,255,255,0.05), inset 0 1px 0 rgba(255,255,255,0.04)',
      }}
    >
      {/* Chrome / Header */}
      <div
        className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-2"
        style={{ background: 'rgba(255,255,255,0.015)' }}
      >
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]/70" />
          <div className="w-2.5 h-2.5 rounded-full bg-[#febc2e]/70" />
          <div className="w-2.5 h-2.5 rounded-full bg-[#28c840]/70" />
        </div>
        {ui.title && (
          <span className="ml-2 text-[13px] font-semibold text-white/70 tracking-wide">
            {ui.title}
          </span>
        )}
      </div>

      {/* Canvas */}
      <div className="p-5 flex flex-col gap-4">
        {isLegacy
          ? ui.components.map((comp, i) => (
              <RenderNode key={i} node={comp} onAction={onAction} index={i} />
            ))
          : <RenderNode node={ui} onAction={onAction} />
        }
      </div>
    </motion.div>
  );
}
