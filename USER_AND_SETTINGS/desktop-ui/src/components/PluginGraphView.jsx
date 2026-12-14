import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import ForceGraph3D from 'react-force-graph-3d';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'framer-motion';
import { Network, RefreshCw, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

/* ═══════════════════════════════════════════════════════════
 *  PLUGIN GRAPH VIEW — Full-Page 3D Force-Directed Graph
 *  
 *  Shows all available plugins, tools, sub-agents, and their
 *  connections as an interactive explorable 3D network.
 * ═══════════════════════════════════════════════════════════ */

// ── Category Definitions ───────────────────────────────────
const CATEGORIES = {
  core:          { color: '#ff003c', label: 'Core' },
  sub_agent:     { color: '#6366f1', label: 'Sub-Agents' },
  system:        { color: '#10b981', label: 'System Tools' },
  web:           { color: '#06b6d4', label: 'Web Tools' },
  communication: { color: '#f59e0b', label: 'Communication' },
  ai:            { color: '#a855f7', label: 'AI & Models' },
  plugin:        { color: '#ec4899', label: 'Plugins' },
  memory:        { color: '#8b5cf6', label: 'Memory' },
};

// ── Classify a tool/plugin into a category ─────────────────
function classifyTool(name) {
  const n = name.toLowerCase();
  if (['supervisor', 'planner', 'auraos', 'manage_subagents', 'manage_task', 'invoke_subagent', 'send_message'].includes(n)) return 'core';
  if (['omni_agent', 'sys_admin_fixer', 'ui_polisher', 'ironclad_builder', 'react_builder', 'whatsapp_backend_builder', 'whatsapp_frontend_builder', 'tools_implementer', 'streaming_implementer', 'backend_telegram_broadcast'].includes(n)) return 'sub_agent';
  if (['execute_cli', 'bash', 'read_file', 'write_file', 'file_system', 'run_command', 'write_to_file', 'replace_file_content', 'view_file'].includes(n)) return 'system';
  if (['web_search', 'web_browser', 'chrome_viewer', 'scrape_url', 'read_url_content', 'search_web'].includes(n)) return 'web';
  if (['telegram', 'whatsapp', 'linkedin', 'email', 'slack', 'telegram_broadcast', 'whatsapp_sync', 'telegram_bridge', 'github_proxy'].includes(n)) return 'communication';
  if (['llm', 'nemotron', 'gemini', 'openai', 'embedding', 'generate_image'].includes(n)) return 'ai';
  if (['chromadb', 'unified_memory', 'rag', 'recall'].includes(n)) return 'memory';
  return 'plugin';
}

// ── Build Graph Data from Backend Health Info ──────────────
function buildGraphData(healthData) {
  const nodes = [];
  const links = [];

  // Central core node
  nodes.push({
    id: 'auraos-core',
    name: 'AuraOS Core',
    category: 'core',
    val: 30,
    description: 'The central orchestration engine',
  });

  // Sub-agents
  const subAgents = healthData?.sub_agents || [
    'omni_agent',
    'sys_admin_fixer',
    'ui_polisher',
    'react_builder',
    'whatsapp_backend_builder',
    'whatsapp_frontend_builder'
  ];
  subAgents.forEach(agent => {
    nodes.push({
      id: `agent-${agent}`,
      name: agent.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      category: 'sub_agent',
      val: 15,
      description: `Sub-agent: ${agent}`,
    });
    links.push({ source: 'auraos-core', target: `agent-${agent}` });
  });

  // Plugins / Skills
  const plugins = healthData?.plugins || [];
  plugins.forEach(plugin => {
    const cat = classifyTool(plugin);
    nodes.push({
      id: `plugin-${plugin}`,
      name: plugin.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      category: cat,
      val: 8,
      description: `Plugin: ${plugin}`,
    });
    // Connect plugins to the most relevant sub-agent, or core
    const relevantAgent = subAgents.find(a => {
      if (cat === 'web' && a === 'omni_agent') return true;
      if (cat === 'system' && a === 'sys_admin_fixer') return true;
      if (cat === 'ai' && a === 'omni_agent') return true;
      if (cat === 'communication' && (a === 'whatsapp_backend_builder' || a === 'backend_telegram_broadcast')) return true;
      return false;
    });
    links.push({
      source: relevantAgent ? `agent-${relevantAgent}` : 'auraos-core',
      target: `plugin-${plugin}`,
    });
  });

  // Memory subsystem
  const memoryInfo = healthData?.memory;
  if (memoryInfo) {
    nodes.push({
      id: 'memory-system',
      name: 'Unified Memory',
      category: 'memory',
      val: 12,
      description: `ChromaDB RAG — ${memoryInfo.total_episodes || 0} episodes`,
    });
    links.push({ source: 'auraos-core', target: 'memory-system' });
  }

  // LLM routing
  const routing = healthData?.routing;
  if (routing) {
    nodes.push({
      id: 'llm-routing',
      name: 'LLM Router',
      category: 'ai',
      val: 12,
      description: typeof routing === 'string' ? routing : 'Multi-model routing',
    });
    links.push({ source: 'auraos-core', target: 'llm-routing' });
  }

  // Built-in tools (always present)
  const builtinTools = ['run_command', 'view_file', 'write_to_file', 'replace_file_content', 'search_web'];
  builtinTools.forEach(tool => {
    if (!nodes.some(n => n.id === `plugin-${tool}`)) {
      const cat = classifyTool(tool);
      nodes.push({
        id: `tool-${tool}`,
        name: tool.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
        category: cat,
        val: 6,
        description: `Built-in tool: ${tool}`,
      });
      const relevantAgent = subAgents.find(a => {
        if (cat === 'web' && a === 'omni_agent') return true;
        if (cat === 'system' && a === 'sys_admin_fixer') return true;
        return false;
      });
      links.push({
        source: relevantAgent ? `agent-${relevantAgent}` : 'auraos-core',
        target: `tool-${tool}`,
      });
    }
  });

  return { nodes, links };
}

// ── Custom 3D Node Rendering ───────────────────────────────
function createNodeObject(node) {
  const cat = CATEGORIES[node.category] || CATEGORIES.plugin;
  const color = new THREE.Color(cat.color);

  const group = new THREE.Group();

  // Core sphere
  const sphereGeo = new THREE.SphereGeometry(node.val * 0.3, 32, 32);
  const sphereMat = new THREE.MeshPhongMaterial({
    color: color,
    emissive: color,
    emissiveIntensity: 0.4,
    transparent: true,
    opacity: 0.85,
  });
  const sphere = new THREE.Mesh(sphereGeo, sphereMat);
  group.add(sphere);

  // Outer glow ring
  const ringGeo = new THREE.RingGeometry(node.val * 0.35, node.val * 0.4, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: color,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  group.add(ring);

  // Text sprite
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = 256;
  canvas.height = 64;
  ctx.font = 'bold 20px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(node.name, 128, 36);
  
  const texture = new THREE.CanvasTexture(canvas);
  const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: 0.8 });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(20, 5, 1);
  sprite.position.set(0, -node.val * 0.5, 0);
  group.add(sprite);

  return group;
}

/* ═══════════════════════════════════════════════════════════
 *  MAIN COMPONENT
 * ═══════════════════════════════════════════════════════════ */
export default function PluginGraphView() {
  const [healthData, setHealthData] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [loading, setLoading] = useState(true);
  const graphRef = useRef();

  // Fetch health/plugin data
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      setHealthData(data);
    } catch (e) {
      // Fallback: use defaults
      setHealthData({
        sub_agents: [
          'omni_agent',
          'sys_admin_fixer',
          'ui_polisher',
          'react_builder',
          'whatsapp_backend_builder',
          'whatsapp_frontend_builder'
        ],
        plugins: [
          'telegram_broadcast',
          'whatsapp_sync',
          'github_proxy',
          'generate_image',
          'read_url_content',
          'invoke_subagent'
        ],
        memory: { total_episodes: 24 },
        routing: 'Gemini Flash / Pro Routing',
      });
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const graphData = useMemo(() => {
    if (!healthData) return { nodes: [], links: [] };
    return buildGraphData(healthData);
  }, [healthData]);

  const handleNodeClick = useCallback((node) => {
    setSelectedNode(node);
    // Zoom to node
    if (graphRef.current) {
      const distance = 80;
      const distRatio = 1 + distance / Math.hypot(node.x, node.y, node.z);
      graphRef.current.cameraPosition(
        { x: node.x * distRatio, y: node.y * distRatio, z: node.z * distRatio },
        node,
        1500
      );
    }
  }, []);

  return (
    <div className="w-full h-full relative bg-[#050508] overflow-hidden">
      {/* 3D Force Graph */}
      <ForceGraph3D
        ref={graphRef}
        graphData={graphData}
        backgroundColor="#050508"
        showNavInfo={false}
        nodeThreeObject={createNodeObject}
        nodeLabel={node => `${node.name}\n${node.description || ''}`}
        linkColor={() => 'rgba(255,255,255,0.08)'}
        linkWidth={1}
        linkOpacity={0.4}
        linkDirectionalParticles={2}
        linkDirectionalParticleWidth={1.5}
        linkDirectionalParticleSpeed={0.005}
        linkDirectionalParticleColor={() => '#00e5ff'}
        onNodeClick={handleNodeClick}
        d3VelocityDecay={0.3}
        warmupTicks={80}
        cooldownTime={3000}
      />

      {/* Header Overlay */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="absolute top-0 left-0 right-0 px-6 py-4 bg-gradient-to-b from-black/80 to-transparent pointer-events-none"
      >
        <div className="flex items-center gap-3 pointer-events-auto">
          <Network size={20} className="text-[#00e5ff]" />
          <h1 className="text-white/90 text-lg font-semibold tracking-wide">Plugin & Tool Graph</h1>
          <button
            onClick={fetchData}
            className="ml-4 p-2 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
            title="Refresh"
          >
            <RefreshCw size={14} className={`text-white/50 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </motion.div>

      {/* Legend */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.3 }}
        className="absolute bottom-6 left-6 p-4 rounded-2xl border border-white/[0.08] bg-black/70 backdrop-blur-xl flex flex-col gap-2"
      >
        <span className="text-[10px] text-white/40 uppercase tracking-widest font-semibold mb-1">Legend</span>
        {Object.entries(CATEGORIES).map(([key, cat]) => (
          <div key={key} className="flex items-center gap-2">
            <div
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: cat.color, boxShadow: `0 0 8px ${cat.color}60` }}
            />
            <span className="text-[11px] text-white/60">{cat.label}</span>
          </div>
        ))}
      </motion.div>

      {/* Selected Node Detail Panel */}
      <AnimatePresence>
        {selectedNode && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="absolute top-20 right-6 w-72 p-5 rounded-2xl border border-white/[0.1] bg-black/80 backdrop-blur-xl flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div
                  className="w-4 h-4 rounded-full"
                  style={{
                    backgroundColor: CATEGORIES[selectedNode.category]?.color || '#fff',
                    boxShadow: `0 0 12px ${CATEGORIES[selectedNode.category]?.color || '#fff'}80`,
                  }}
                />
                <span className="text-white/90 font-semibold">{selectedNode.name}</span>
              </div>
              <button
                onClick={() => setSelectedNode(null)}
                className="text-white/30 hover:text-white/60 transition-colors"
              >
                ✕
              </button>
            </div>
            <span className="text-[10px] text-white/30 uppercase tracking-widest">
              {CATEGORIES[selectedNode.category]?.label || 'Unknown'}
            </span>
            <p className="text-[12px] text-white/50 leading-relaxed">
              {selectedNode.description}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

