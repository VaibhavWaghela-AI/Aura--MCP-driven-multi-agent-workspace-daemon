import React from 'react';
import { motion } from 'framer-motion';

const getStatusColor = (status) => {
  switch(status?.toLowerCase()) {
    case 'ok':
    case 'online':
    case 'success':
      return 'bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.6)]';
    case 'warn':
    case 'warning':
    case 'degraded':
      return 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.6)]';
    case 'error':
    case 'offline':
    case 'failed':
      return 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)] animate-pulse';
    default:
      return 'bg-gray-500';
  }
};

export default function StatusPanel({ title, items = [] }) {
  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="p-5 rounded-2xl border border-white/[0.08] bg-white/[0.02] backdrop-blur-md"
    >
      {title && <h3 className="text-white/80 font-medium mb-4">{title}</h3>}
      <div className="flex flex-wrap gap-4">
        {items.map((item, i) => (
          <motion.div 
            key={i}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="flex items-center gap-3 px-4 py-2.5 rounded-xl border border-white/[0.05] bg-black/30 hover:bg-white/[0.05] transition-colors"
          >
            <div className={`w-2.5 h-2.5 rounded-full ${getStatusColor(item.status)}`} />
            <span className="text-white/70 text-sm font-medium">{item.label}</span>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
