import React from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import DynamicRenderer from './ui/DynamicRenderer';
import BlueprintGraph from './BlueprintGraph';

export default function ResultView({ completedTaskData, onBack }) {
  if (!completedTaskData) return null;

  const { title, logs = [], finalText } = completedTaskData;
  const uiRenderEvents = logs.filter(evt => evt.type === 'ui_render');
  const hasUiRenders = uiRenderEvents.length > 0;
  const hasToolCalls = logs.some(evt => evt.type === 'tool_call');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="absolute inset-0 z-50 flex flex-col bg-[#050508] text-white/90"
    >
      {/* Top Nav */}
      <div className="flex-none h-14 border-b border-white/[0.05] bg-white/[0.02] backdrop-blur-md px-4 flex items-center justify-between">
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={onBack}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-white/[0.05] text-white/70 hover:text-white/90 transition-colors cursor-pointer"
        >
          <ArrowLeft size={16} />
          <span className="text-sm font-medium">Back to Omni Core</span>
        </motion.button>
        
        <div className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none">
          <span className="text-sm font-semibold tracking-wide text-white/90">{title || 'Task Complete'}</span>
        </div>

        <div className="w-[120px]"></div> {/* Spacer for center alignment */}
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto aura-scroll p-6 md:p-10">
        <div className="max-w-5xl mx-auto flex flex-col gap-8">
          
          {hasUiRenders ? (
            <div className="flex flex-col gap-6">
              {uiRenderEvents.map((evt, i) => (
                <DynamicRenderer key={i} ui={evt.ui} />
              ))}
            </div>
          ) : (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="aura-glass p-8 rounded-2xl bg-black/20 border border-white/[0.05]"
            >
              <div className="text-[11px] font-mono text-white/40 uppercase tracking-wider mb-4">
                Task Summary
              </div>
              <div className="prose prose-invert prose-sm max-w-none text-white/80 leading-relaxed">
                <ReactMarkdown>{finalText || 'No summary provided.'}</ReactMarkdown>
              </div>
            </motion.div>
          )}

          {hasToolCalls && (
            <div className="mt-8">
              <div className="text-[11px] font-mono text-white/40 uppercase tracking-wider mb-3 px-2">
                Execution Graph
              </div>
              <BlueprintGraph logs={logs} />
            </div>
          )}

        </div>
      </div>
    </motion.div>
  );
}
