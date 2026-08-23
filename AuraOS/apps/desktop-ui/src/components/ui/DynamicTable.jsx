import React from 'react';
import { motion } from 'framer-motion';

export default function DynamicTable({ title, columns = [], rows = [] }) {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-white/[0.08] bg-black/40 backdrop-blur-md overflow-hidden flex flex-col"
    >
      {title && (
        <div className="px-5 py-4 border-b border-white/[0.08] bg-white/[0.02]">
          <h3 className="text-white/80 font-medium">{title}</h3>
        </div>
      )}
      <div className="overflow-x-auto overflow-y-auto max-h-[400px] aura-scroll">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-white/[0.03] text-white/50 sticky top-0 backdrop-blur-md">
            <tr>
              {columns.map((col, i) => (
                <th key={i} className="px-5 py-3 font-medium">{col}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {rows.map((row, i) => (
              <motion.tr 
                key={i}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
                className="hover:bg-white/[0.02] transition-colors"
              >
                {row.map((cell, j) => (
                  <td key={j} className="px-5 py-3 text-white/80 font-mono text-[13px]">{cell}</td>
                ))}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}
