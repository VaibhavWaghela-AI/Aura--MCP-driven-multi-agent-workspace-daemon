import React from "react";
import { motion } from "framer-motion";
import { Linkedin, Search, Home, Users, Briefcase, MessageSquare, Bell, MoreHorizontal, ThumbsUp, MessageCircle, Share2, Send, Network } from "lucide-react";

export default function LinkedInView() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 h-full bg-[#050508] relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[#0077B5]/10 rounded-full blur-[100px] pointer-events-none" />
      
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-5xl h-[85vh] aura-glass-hi rounded-3xl border border-white/5 flex flex-col overflow-hidden backdrop-blur-2xl bg-black/40"
      >
        {/* Top Navbar */}
        <div className="h-14 border-b border-white/5 flex items-center px-6 bg-black/40 shrink-0 gap-6">
          <Linkedin size={32} className="text-[#0077B5] fill-current" />
          
          <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-md px-3 py-1.5 w-64">
            <Search size={16} className="text-white/40" />
            <input type="text" placeholder="Search" className="bg-transparent border-none outline-none text-sm text-white/90 placeholder-white/30 w-full" />
          </div>

          <div className="flex-1 flex justify-end gap-8 text-white/50 px-8">
            <div className="flex flex-col items-center gap-1 cursor-pointer text-white/90 border-b-2 border-white pb-1">
              <Home size={20} />
              <span className="text-[10px]">Home</span>
            </div>
            <div className="flex flex-col items-center gap-1 cursor-pointer hover:text-white/90 transition-colors">
              <Users size={20} />
              <span className="text-[10px]">Network</span>
            </div>
            <div className="flex flex-col items-center gap-1 cursor-pointer hover:text-white/90 transition-colors">
              <Briefcase size={20} />
              <span className="text-[10px]">Jobs</span>
            </div>
            <div className="flex flex-col items-center gap-1 cursor-pointer hover:text-white/90 transition-colors">
              <MessageSquare size={20} />
              <span className="text-[10px]">Messaging</span>
            </div>
            <div className="flex flex-col items-center gap-1 cursor-pointer hover:text-white/90 transition-colors">
              <Bell size={20} />
              <span className="text-[10px]">Notifications</span>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex gap-6 p-6 overflow-hidden">
          {/* Left Sidebar - Profile */}
          <div className="w-64 flex flex-col gap-4">
            <div className="bg-black/40 border border-white/5 rounded-xl overflow-hidden flex flex-col items-center relative">
              <div className="h-16 w-full bg-gradient-to-r from-[#0077B5]/40 to-[#0077B5]/10" />
              <div className="w-16 h-16 rounded-full bg-[#111] border-2 border-[#111] absolute top-8" />
              <div className="mt-10 p-4 flex flex-col items-center text-center pb-6">
                <h3 className="text-white/90 font-semibold text-sm hover:underline cursor-pointer">Omni System</h3>
                <p className="text-white/50 text-[11px] mt-1">Autonomous OS Architecture | System Orchestration</p>
              </div>
              <div className="w-full border-t border-white/5 py-3 px-4 flex justify-between text-[11px]">
                <span className="text-white/50">Profile viewers</span>
                <span className="text-[#0077B5] font-semibold">1,024</span>
              </div>
            </div>
          </div>

          {/* Feed */}
          <div className="flex-1 flex flex-col gap-4 overflow-y-auto aura-scroll pr-2 pb-10">
            {/* Create Post */}
            <div className="bg-black/40 border border-white/5 rounded-xl p-4">
              <div className="flex gap-3 items-center">
                <div className="w-12 h-12 rounded-full bg-white/5 shrink-0" />
                <button className="flex-1 text-left bg-white/5 hover:bg-white/10 transition-colors border border-white/5 rounded-full px-4 py-3 text-sm text-white/40 font-medium">
                  Start a post
                </button>
              </div>
            </div>

            {/* Post */}
            <div className="bg-black/40 border border-white/5 rounded-xl flex flex-col">
              <div className="p-4 flex items-start justify-between">
                <div className="flex gap-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#0077B5]/40 to-black border border-white/10" />
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-white/90 hover:text-[#0077B5] cursor-pointer transition-colors">Tech Innovations Inc.</span>
                    <span className="text-[11px] text-white/40">10,492 followers</span>
                    <span className="text-[11px] text-white/40">2h • Edited</span>
                  </div>
                </div>
                <MoreHorizontal size={20} className="text-white/40 cursor-pointer" />
              </div>
              
              <div className="px-4 text-sm text-white/80 leading-relaxed mb-3">
                We are thrilled to announce the integration of autonomous agents into our primary OS architecture. The future of computing is dynamic, contextual, and beautiful. Check out the latest release notes below! 🚀 <br/><br/>
                #AI #FutureOfWork #OSDesign
              </div>

              <div className="w-full h-64 bg-[#0a0a0f] border-y border-white/5 flex items-center justify-center">
                <Network className="text-white/10" size={64} />
              </div>

              <div className="p-3 border-b border-white/5 flex justify-between text-[11px] text-white/40">
                <span>👍 4,291</span>
                <span>128 comments • 45 reposts</span>
              </div>

              <div className="p-2 flex justify-around">
                <button className="flex items-center gap-2 text-white/50 hover:bg-white/5 px-4 py-3 rounded-md transition-colors text-sm font-medium">
                  <ThumbsUp size={18} /> Like
                </button>
                <button className="flex items-center gap-2 text-white/50 hover:bg-white/5 px-4 py-3 rounded-md transition-colors text-sm font-medium">
                  <MessageCircle size={18} /> Comment
                </button>
                <button className="flex items-center gap-2 text-white/50 hover:bg-white/5 px-4 py-3 rounded-md transition-colors text-sm font-medium">
                  <Share2 size={18} /> Repost
                </button>
                <button className="flex items-center gap-2 text-white/50 hover:bg-white/5 px-4 py-3 rounded-md transition-colors text-sm font-medium">
                  <Send size={18} /> Send
                </button>
              </div>
            </div>
          </div>
          
          {/* Right Sidebar */}
          <div className="w-72 hidden xl:flex flex-col gap-4">
            <div className="bg-black/40 border border-white/5 rounded-xl p-4">
              <h3 className="text-white/90 font-semibold text-sm mb-4">LinkedIn News</h3>
              <ul className="flex flex-col gap-3 text-sm">
                <li className="flex flex-col cursor-pointer group">
                  <span className="text-white/80 font-medium group-hover:text-[#0077B5] transition-colors">• AI reshapes the desktop</span>
                  <span className="text-[11px] text-white/40 ml-3 mt-0.5">Top news • 12,492 readers</span>
                </li>
                <li className="flex flex-col cursor-pointer group">
                  <span className="text-white/80 font-medium group-hover:text-[#0077B5] transition-colors">• The rise of dynamic UIs</span>
                  <span className="text-[11px] text-white/40 ml-3 mt-0.5">1d ago • 8,231 readers</span>
                </li>
              </ul>
            </div>
          </div>

        </div>
      </motion.div>
    </div>
  );
}
