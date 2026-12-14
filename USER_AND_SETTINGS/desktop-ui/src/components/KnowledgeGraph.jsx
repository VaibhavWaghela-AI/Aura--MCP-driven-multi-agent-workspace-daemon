import React, { useMemo } from 'react';
import ForceGraph3D from 'react-force-graph-3d';
import * as THREE from 'three';

// --------------------------------------------------------
// Knowledge Graph (Obsidian-style)
// --------------------------------------------------------
export default function KnowledgeGraph({ agentData }) {
  // Generate some dummy data representing "memories" and "thoughts" 
  // until we wire it up to the real agent memory backend.
  const graphData = useMemo(() => {
    const nodes = [];
    const links = [];
    const numNodes = 80;

    // Core concept nodes
    nodes.push({ id: 'core', group: 0, val: 20, name: 'AuraOS Core' });
    nodes.push({ id: 'os', group: 1, val: 10, name: 'OS Control' });
    nodes.push({ id: 'network', group: 2, val: 10, name: 'Network Relay' });
    nodes.push({ id: 'memory', group: 3, val: 10, name: 'Long-term Memory' });

    links.push({ source: 'core', target: 'os' });
    links.push({ source: 'core', target: 'network' });
    links.push({ source: 'core', target: 'memory' });

    // Procedural nodes representing thoughts/actions
    for (let i = 4; i < numNodes; i++) {
      nodes.push({ 
        id: `node-${i}`, 
        group: Math.floor(Math.random() * 4), 
        val: 1 + Math.random() * 3,
        name: `Data Fragment ${i}`
      });
      
      // Connect to a random existing node to form a web
      const target = nodes[Math.floor(Math.random() * i)].id;
      links.push({ source: `node-${i}`, target });
    }

    return { nodes, links };
  }, []);

  return (
    <div className="absolute inset-0 z-0 pointer-events-none opacity-40">
      <ForceGraph3D
        graphData={graphData}
        backgroundColor="#050508" // Match NeuralCore background
        showNavInfo={false}
        nodeLabel="name"
        nodeColor={node => {
          switch(node.group) {
            case 0: return '#ff003c'; // Red core
            case 1: return '#00e5ff'; // Cyan OS
            case 2: return '#a7ffd3'; // Green Network
            case 3: return '#7c4dff'; // Purple Memory
            default: return '#ffffff';
          }
        }}
        nodeResolution={16}
        linkColor={() => 'rgba(0, 229, 255, 0.15)'}
        linkOpacity={0.3}
        linkWidth={0.5}
        enableNodeDrag={false}
        enableNavigationControls={false} // It's a background element
        d3VelocityDecay={0.1}
        // Very slow auto-rotation for cinematic effect
        onEngineTick={() => {
           // We'll handle rotation via a custom camera script if needed, 
           // but force-graph has some internal drift.
        }}
      />
    </div>
  );
}
