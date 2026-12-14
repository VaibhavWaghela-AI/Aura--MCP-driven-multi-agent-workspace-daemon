import React from 'react';
import { motion } from 'framer-motion';
import * as LucideIcons from 'lucide-react';

export default function MetricCard({ label, value, trend, icon }) {
  const IconComponent = icon && LucideIcons[icon] ? LucideIcons[icon] : LucideIcons.Activity;
  const isPositive = trend && trend.startsWith('+');
  const isNegative = trend && trend.startsWith('-');
  const trendColor = isPositive ? 'text-green-400' : isNegative ? 'text-red-400' : 'text-white/50';

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      whileHover={{ scale: 1.02, boxShadow: '0 8px 30px rgba(0,229,255,0.15)' }}
      className="relative overflow-hidden p-5 rounded-2xl border border-white/[0.08] bg-white/[0.02] backdrop-blur-md flex flex-col gap-2 group transition-all"
    >
      {/* Background Glow */}
      <div className="absolute -inset-0.5 bg-gradient-to-br from-[#00e5ff]/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-xl z-0" />
      
      <div className="relative z-10 flex items-center justify-between">
        <span className="text-white/60 text-sm font-medium tracking-wide">{label}</span>
        <div className="p-2 rounded-xl bg-white/[0.04] border border-white/[0.05]">
          <IconComponent size={18} className="text-[#00e5ff]" />
        </div>
      </div>
      
      <div className="relative z-10 flex items-end justify-between mt-2">
        <span className="text-3xl font-bold text-white tracking-tight">{value}</span>
        {trend && (
          <span className={`text-xs font-semibold px-2 py-1 rounded-full bg-white/[0.05] ${trendColor}`}>
            {trend}
          </span>
        )}
      </div>
    </motion.div>
  );
}
