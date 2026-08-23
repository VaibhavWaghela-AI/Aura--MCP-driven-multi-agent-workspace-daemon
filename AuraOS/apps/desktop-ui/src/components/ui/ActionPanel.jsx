import React from 'react';
import { motion } from 'framer-motion';
import { TerminalSquare, Play } from 'lucide-react';

export default function ActionPanel({ actions = [], onAction }) {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-wrap gap-3 mt-2"
    >
      {actions.map((action, i) => (
        <motion.button
          key={i}
          onClick={() => onAction && onAction(action.prompt)}
          whileHover={{ scale: 1.05, backgroundColor: 'rgba(255,255,255,0.1)' }}
          whileTap={{ scale: 0.95 }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/[0.15] bg-white/[0.05] text-white/90 text-sm font-medium backdrop-blur-md shadow-[0_0_15px_rgba(255,255,255,0.05)] transition-colors group"
        >
          <Play size={14} className="text-[#00e5ff] group-hover:text-white transition-colors" />
          {action.label}
        </motion.button>
      ))}
    </motion.div>
  );
}
