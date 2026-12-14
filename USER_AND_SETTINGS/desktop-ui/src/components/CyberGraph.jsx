import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';

export default function CyberGraph({ color }) {
  const [dataPoints, setDataPoints] = useState(Array.from({ length: 20 }, () => Math.random() * 50));
  const [hexStream, setHexStream] = useState([]);

  useEffect(() => {
    const interval = setInterval(() => {
      setDataPoints(prev => {
        const next = [...prev.slice(1), Math.random() * 50 + 20];
        return next;
      });

      // Generate random hex stream
      const hex = Array.from({ length: 4 }, () => 
        Math.floor(Math.random() * 65535).toString(16).padStart(4, '0').toUpperCase()
      ).join(' ');
      
      setHexStream(prev => {
        const next = [hex, ...prev];
        if (next.length > 5) next.pop();
        return next;
      });
    }, 800);

    return () => clearInterval(interval);
  }, []);

  // Generate SVG path for the line graph
  const pathData = dataPoints.map((val, i) => {
    const x = (i / (dataPoints.length - 1)) * 100;
    const y = 100 - val;
    return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');

  // Generate a random mini heatmap
  const heatmapCells = Array.from({ length: 28 }).map((_, i) => Math.random());

  return (
    <div className="cyber-graph-container" style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', gap: '15px', padding: '15px', boxSizing: 'border-box' }}>
      
      {/* Top section: Graph & Heatmap */}
      <div style={{ display: 'flex', gap: '15px', height: '60%' }}>
        
        {/* Animated Line Graph */}
        <div className="cyber-box" style={{ flex: 1, position: 'relative', border: `1px solid ${color}40`, background: `${color}05`, borderRadius: '4px', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 5, left: 5, fontSize: '8px', color: color, letterSpacing: '1px' }}>THREAD LOAD // LIVE</div>
          <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ marginTop: '10px' }}>
            {/* Grid lines */}
            <line x1="0" y1="25" x2="100" y2="25" stroke={`${color}20`} strokeWidth="0.5" strokeDasharray="2,2" />
            <line x1="0" y1="50" x2="100" y2="50" stroke={`${color}20`} strokeWidth="0.5" strokeDasharray="2,2" />
            <line x1="0" y1="75" x2="100" y2="75" stroke={`${color}20`} strokeWidth="0.5" strokeDasharray="2,2" />
            
            {/* Fill gradient */}
            <defs>
              <linearGradient id={`grad-${color.replace('#','')}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.4" />
                <stop offset="100%" stopColor={color} stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path
              d={`${pathData} L 100 100 L 0 100 Z`}
              fill={`url(#grad-${color.replace('#','')})`}
            />
            {/* Stroke line */}
            <motion.path
              d={pathData}
              fill="none"
              stroke={color}
              strokeWidth="1.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1, ease: 'linear' }}
            />
          </svg>
        </div>

        {/* Mini Heatmap */}
        <div className="cyber-box" style={{ width: '80px', border: `1px solid ${color}40`, background: `${color}05`, borderRadius: '4px', padding: '5px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: '8px', color: color, letterSpacing: '1px', marginBottom: '5px' }}>MEMORY</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '2px', flex: 1 }}>
            {heatmapCells.map((val, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0 }}
                animate={{ opacity: val > 0.5 ? 1 : 0.3 }}
                transition={{ duration: 0.5, repeat: Infinity, repeatType: 'reverse', delay: Math.random() * 2 }}
                style={{
                  background: color,
                  borderRadius: '1px',
                  opacity: val
                }}
              />
            ))}
          </div>
        </div>

      </div>

      {/* Bottom section: Hex Data Stream */}
      <div className="cyber-box" style={{ height: '40%', border: `1px solid ${color}40`, background: `${color}05`, borderRadius: '4px', padding: '5px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: '8px', color: color, letterSpacing: '1px', marginBottom: '5px' }}>NODE STREAM BUFFER</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, overflow: 'hidden' }}>
          {hexStream.map((hex, i) => (
            <motion.div
              key={i + hex}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1 - (i * 0.2), x: 0 }}
              style={{ fontSize: '10px', fontFamily: 'monospace', color: color }}
            >
              0x{(Date.now() % 10000).toString(16).padStart(4, '0')} : {hex}
            </motion.div>
          ))}
        </div>
      </div>

    </div>
  );
}
