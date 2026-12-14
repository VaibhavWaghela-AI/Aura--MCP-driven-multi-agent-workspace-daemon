import React from 'react';
import { motion } from 'framer-motion';
import { Globe, Code, Cpu, ChevronRight, Terminal, Layers } from 'lucide-react';
import BackgroundScene from './BackgroundScene';

export default function LandingPage({ onEnter }) {
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.2, delayChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 30 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.8, ease: "easeOut" } }
  };

  return (
    <div className="min-h-screen w-screen bg-[#050508] flex flex-col relative overflow-y-auto overflow-x-hidden font-sans text-white select-none">
      {/* Background 3D Scene */}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-50">
        <BackgroundScene activeTabId="terminal" />
      </div>

      {/* Top Navbar */}
      <motion.nav 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8 }}
        className="z-20 flex justify-between items-center px-10 py-4 border-b border-white/[0.05] bg-black/20 backdrop-blur-md sticky top-0"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-[0_0_15px_rgba(99,102,241,0.5)]">
            <Layers size={16} className="text-white" />
          </div>
          <span className="font-bold text-lg tracking-wider">Aura OS</span>
        </div>
        <div className="flex items-center gap-8 text-sm font-medium text-white/50">
          <span className="hover:text-white transition-colors cursor-pointer">Features</span>
          <span className="hover:text-white transition-colors cursor-pointer">Agents</span>
          <span className="hover:text-white transition-colors cursor-pointer">Documentation</span>
          <button 
            onClick={onEnter}
            className="px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all border border-white/10"
          >
            Sign In
          </button>
        </div>
      </motion.nav>

      {/* Main Content */}
      <div className="flex-1 z-10 flex flex-col items-center justify-center px-6">
        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="max-w-5xl w-full flex flex-col items-center text-center"
        >
          {/* Eyebrow */}
          <motion.div variants={itemVariants} className="mb-6 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold uppercase tracking-widest shadow-[0_0_20px_rgba(99,102,241,0.15)]">
            <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
            v2.0 is Live
          </motion.div>

          {/* Headline */}
          <motion.h1 variants={itemVariants} className="text-6xl md:text-8xl font-black tracking-tight mb-6">
            Command the Web. <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400">
              Autonomously.
            </span>
          </motion.h1>

          {/* Subheadline */}
          <motion.p variants={itemVariants} className="text-lg md:text-xl text-white/50 max-w-2xl mb-8 font-medium leading-relaxed">
            Aura OS deploys specialized AI agents directly on your machine to write code, design assets, and execute complex workflows while you watch.
          </motion.p>

          {/* CTA Buttons */}
          <motion.div variants={itemVariants} className="flex flex-col sm:flex-row gap-6 mb-12">
            <button 
              onClick={onEnter}
              className="group relative px-8 py-4 bg-white text-black rounded-2xl font-bold text-lg overflow-hidden transition-all hover:scale-105"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 opacity-0 group-hover:opacity-20 transition-opacity" />
              <div className="flex items-center gap-3">
                Initialize Aura
                <ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" />
              </div>
            </button>
            <button className="px-8 py-4 rounded-2xl font-bold text-lg text-white bg-white/5 border border-white/10 hover:bg-white/10 transition-all backdrop-blur-md">
              Watch Keynote
            </button>
          </motion.div>

          {/* Features Bento */}
          <motion.div variants={itemVariants} className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
            {/* Card 1 */}
            <div className="group p-8 rounded-3xl bg-black/40 backdrop-blur-xl border border-white/5 hover:border-white/20 transition-all duration-500 flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-500 shadow-[0_0_30px_rgba(59,130,246,0)] group-hover:shadow-[0_0_30px_rgba(59,130,246,0.2)]">
                <Globe size={24} className="text-blue-400" />
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Web Operator</h3>
              <p className="text-sm text-white/40 leading-relaxed">Scours the internet, extracts pristine data via Jina AI, and synthesizes intelligence instantly.</p>
            </div>

            {/* Card 2 */}
            <div className="group p-8 rounded-3xl bg-black/40 backdrop-blur-xl border border-white/5 hover:border-white/20 transition-all duration-500 flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-500 shadow-[0_0_30px_rgba(168,85,247,0)] group-hover:shadow-[0_0_30px_rgba(168,85,247,0.2)]">
                <Code size={24} className="text-purple-400" />
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Code Monkey</h3>
              <p className="text-sm text-white/40 leading-relaxed">Generates full-stack applications, writes files, Dockerizes environments, and commits to GitHub.</p>
            </div>

            {/* Card 3 */}
            <div className="group p-8 rounded-3xl bg-black/40 backdrop-blur-xl border border-white/5 hover:border-white/20 transition-all duration-500 flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-500 shadow-[0_0_30px_rgba(99,102,241,0)] group-hover:shadow-[0_0_30px_rgba(99,102,241,0.2)]">
                <Cpu size={24} className="text-indigo-400" />
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Omni Core</h3>
              <p className="text-sm text-white/40 leading-relaxed">The mastermind supervisor that orchestrates the swarm and renders live dashboard metrics.</p>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}
