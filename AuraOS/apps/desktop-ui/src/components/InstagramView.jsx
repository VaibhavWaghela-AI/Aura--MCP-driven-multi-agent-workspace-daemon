import React from "react";
import { motion } from "framer-motion";
import { Instagram, Heart, MessageCircle, Send, Bookmark, MoreHorizontal } from "lucide-react";

export default function InstagramView() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 h-full bg-[#050508] relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-gradient-to-tr from-[#f09433] via-[#e6683c] to-[#bc1888] opacity-10 rounded-full blur-[120px] pointer-events-none" />
      
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-[420px] h-[85vh] aura-glass-hi rounded-[40px] border border-white/10 flex flex-col overflow-hidden backdrop-blur-3xl bg-black/60 shadow-2xl relative"
      >
        {/* Top Header */}
        <div className="h-14 border-b border-white/5 flex items-center justify-between px-5 shrink-0">
          <h2 className="text-white font-serif italic text-xl tracking-tight">Instagram</h2>
          <div className="flex gap-4 text-white/90">
            <Heart size={22} className="hover:text-[#e1306c] cursor-pointer transition-colors" />
            <MessageCircle size={22} className="cursor-pointer" />
          </div>
        </div>

        {/* Stories */}
        <div className="h-24 border-b border-white/5 flex items-center gap-4 px-4 overflow-x-auto shrink-0 aura-scroll">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex flex-col items-center gap-1 shrink-0 cursor-pointer">
              <div className="w-16 h-16 rounded-full p-[2px] bg-gradient-to-tr from-[#f09433] via-[#e6683c] to-[#bc1888]">
                <div className="w-full h-full rounded-full bg-black border-2 border-black flex items-center justify-center overflow-hidden">
                  <div className="w-full h-full bg-white/10" />
                </div>
              </div>
              <span className="text-[10px] text-white/70">omni_user_{i}</span>
            </div>
          ))}
        </div>

        {/* Feed */}
        <div className="flex-1 overflow-y-auto aura-scroll pb-20">
          {/* Post */}
          <div className="flex flex-col">
            <div className="h-14 flex items-center justify-between px-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#bc1888] to-[#f09433] p-[2px]">
                  <div className="w-full h-full rounded-full bg-[#111] border border-black" />
                </div>
                <span className="text-sm font-semibold text-white/90">omni_core</span>
              </div>
              <MoreHorizontal size={18} className="text-white/50 cursor-pointer" />
            </div>
            
            <div className="w-full aspect-square bg-gradient-to-br from-[#1a1a24] to-black border-y border-white/5 flex items-center justify-center relative overflow-hidden group">
               <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-white/10 via-transparent to-transparent opacity-50 mix-blend-overlay" />
               <Instagram size={80} className="text-white/20 group-hover:scale-110 transition-transform duration-700" />
            </div>

            <div className="p-4 flex flex-col gap-3">
              <div className="flex justify-between items-center text-white/90">
                <div className="flex gap-4">
                  <Heart size={24} className="hover:text-[#e1306c] cursor-pointer transition-colors" />
                  <MessageCircle size={24} className="cursor-pointer" />
                  <Send size={24} className="cursor-pointer" />
                </div>
                <Bookmark size={24} className="cursor-pointer" />
              </div>
              
              <div className="text-sm text-white/90">
                <span className="font-semibold mr-2">1,024 likes</span>
              </div>
              
              <div className="text-sm text-white/80 leading-relaxed">
                <span className="font-semibold text-white/90 mr-2">omni_core</span>
                Just integrated new visual pathways into the OS. The neural net is looking aesthetic today. ✨🔮 #OmniOS #Cybernetics #Aesthetic
              </div>
              
              <div className="text-[11px] text-white/40 uppercase tracking-wide">
                2 hours ago
              </div>
            </div>
          </div>
        </div>

      </motion.div>
    </div>
  );
}
