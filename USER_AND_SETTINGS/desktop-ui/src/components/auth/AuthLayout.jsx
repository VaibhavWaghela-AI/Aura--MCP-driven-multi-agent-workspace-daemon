import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, Lock, ArrowRight, Github, Chrome, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import BackgroundScene from '../BackgroundScene';

export default function AuthLayout() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  
  const { login, signup, loginWithGoogle, loginWithGithub } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await signup(email, password);
      }
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  const handleGoogle = async () => {
    try {
      setError('');
      await loginWithGoogle();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleGithub = async () => {
    try {
      setError('');
      await loginWithGithub();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="h-screen w-screen bg-[#050508] flex items-center justify-center relative overflow-hidden font-sans text-white select-none">
      {/* Background 3D Scene */}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-60">
        <BackgroundScene activeTabId="terminal" />
      </div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="z-10 w-full max-w-md bg-black/40 backdrop-blur-xl border border-white/10 p-8 rounded-[24px] shadow-2xl relative overflow-hidden"
      >
        {/* Top Glow */}
        <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent" />

        {/* Tabs */}
        <div className="flex justify-center gap-8 mb-8 border-b border-white/10">
          <button 
            onClick={() => { setIsLogin(true); setError(''); }}
            className={`pb-3 text-sm font-medium transition-colors relative ${isLogin ? 'text-white' : 'text-white/40 hover:text-white/70'}`}
          >
            Sign In
            {isLogin && (
              <motion.div layoutId="authTab" className="absolute bottom-0 left-0 right-0 h-[2px] bg-white rounded-t-full shadow-[0_0_10px_rgba(255,255,255,0.5)]" />
            )}
          </button>
          <button 
            onClick={() => { setIsLogin(false); setError(''); }}
            className={`pb-3 text-sm font-medium transition-colors relative ${!isLogin ? 'text-white' : 'text-white/40 hover:text-white/70'}`}
          >
            Sign Up
            {!isLogin && (
              <motion.div layoutId="authTab" className="absolute bottom-0 left-0 right-0 h-[2px] bg-white rounded-t-full shadow-[0_0_10px_rgba(255,255,255,0.5)]" />
            )}
          </button>
        </div>

        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold tracking-tight mb-2">
            {isLogin ? 'Welcome Back' : 'Create Account'}
          </h2>
          <p className="text-white/40 text-sm">
            {isLogin ? 'Sign in to continue with Aura OS' : 'Join Aura OS to get started'}
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 mb-6">
          <div className="relative">
            <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
            <input 
              type="email" 
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-white/[0.03] border border-white/10 rounded-xl pl-11 pr-4 py-3 text-sm text-white focus:outline-none focus:border-white/30 focus:bg-white/[0.05] transition-all placeholder:text-white/30"
              required
            />
          </div>
          <div className="relative">
            <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
            <input 
              type={showPassword ? 'text' : 'password'} 
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-white/[0.03] border border-white/10 rounded-xl pl-11 pr-11 py-3 text-sm text-white focus:outline-none focus:border-white/30 focus:bg-white/[0.05] transition-all placeholder:text-white/30"
              required
            />
            <button 
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60 transition-colors"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {isLogin && (
            <div className="flex items-center justify-between text-xs pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-white/50 hover:text-white/70 transition-colors">
                <input type="checkbox" className="rounded bg-white/10 border-transparent focus:ring-0 text-white/80" />
                Remember me
              </label>
              <button type="button" className="text-white/50 hover:text-white transition-colors">
                Forgot Password?
              </button>
            </div>
          )}

          <button 
            type="submit" 
            disabled={loading}
            className="w-full py-3 bg-white/10 hover:bg-white/15 text-white rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-2 mt-6 border border-white/10"
          >
            {isLogin ? 'Sign In' : 'Sign Up'}
            <ArrowRight size={16} className="text-white/60" />
          </button>
        </form>

        <div className="flex items-center gap-4 mb-6">
          <div className="flex-1 h-px bg-white/10" />
          <span className="text-white/30 text-xs font-medium tracking-widest uppercase">OR</span>
          <div className="flex-1 h-px bg-white/10" />
        </div>

        <div className="space-y-3">
          <button 
            type="button"
            onClick={handleGoogle}
            className="w-full py-2.5 bg-white/[0.02] hover:bg-white/[0.05] text-white/80 hover:text-white rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-3 border border-white/5 hover:border-white/10"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            Sign in with Google
          </button>
          <button 
            type="button"
            onClick={handleGithub}
            className="w-full py-2.5 bg-white/[0.02] hover:bg-white/[0.05] text-white/80 hover:text-white rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-3 border border-white/5 hover:border-white/10"
          >
            <Github size={16} className="text-white/80" />
            Sign in with GitHub
          </button>
        </div>

        <div className="mt-8 text-center text-xs text-white/40">
          {isLogin ? "Don't have an account? " : "Already have an account? "}
          <button 
            onClick={() => { setIsLogin(!isLogin); setError(''); }}
            className="text-white hover:underline transition-all"
          >
            {isLogin ? 'Sign Up' : 'Sign In'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
