import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User, Layers, Palette, Bell, Shield, Briefcase, Code, Info,
  Plus, RefreshCw, Activity, Trash2, Edit, Save, X, Settings2,
  Bot, Github, Chrome, Code2, Link, Server, Database, Cloud
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import IntegrationManager from './IntegrationManager';

// ----------------------------------------------------
// UI Components
// ----------------------------------------------------
const Toggle = ({ active, onClick }) => (
  <div
    onClick={onClick}
    className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer flex items-center shrink-0 ${active ? 'bg-blue-500' : 'bg-white/20'}`}
  >
    <motion.div
      layout
      className="w-4 h-4 rounded-full bg-white shadow-sm shrink-0"
      animate={{ x: active ? 20 : 0 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
    />
  </div>
);

// ----------------------------------------------------
// Sections
// ----------------------------------------------------
const ProfileSection = () => {
  const { currentUser, logout } = useAuth();

  return (
    <div className="space-y-6">
      <h3 className="text-xl font-semibold mb-6 border-b border-white/10 pb-2">Account Profile</h3>
      <div className="bg-white/5 border border-white/10 rounded-2xl p-8 flex items-start gap-8 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3 pointer-events-none" />

        <div className="w-24 h-24 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 p-1 shrink-0">
          <div className="w-full h-full bg-[#13131a] rounded-full flex items-center justify-center overflow-hidden">
            {currentUser?.photoURL ? (
              <img src={currentUser.photoURL} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <User size={40} className="text-white/50" />
            )}
          </div>
        </div>

        <div className="flex-1 z-10">
          <h2 className="text-2xl font-bold tracking-tight mb-1">{currentUser?.displayName || "Aura User"}</h2>
          <p className="text-white/50 text-sm mb-4">{currentUser?.email || "No email linked"}</p>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-medium mb-6">
            <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
            Firebase Authentication Active
          </div>

          <div className="flex gap-3">
            <button onClick={logout} className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-sm font-medium rounded-lg transition-colors ml-auto border border-red-500/20">
              Logout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const NotificationsSection = ({ settings, updateSetting }) => {
  const { notify = true, sounds = false, digest = 'daily' } = settings.notifications || {};
  
  return (
    <div className="space-y-6">
      <h3 className="text-xl font-semibold mb-6 border-b border-white/10 pb-2">Notifications</h3>
      <div className="bg-white/5 border border-white/10 rounded-2xl p-6 shadow-xl space-y-6">
        
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-base font-medium text-white">Desktop Notifications</h4>
            <p className="text-sm text-white/50">Show pop-ups for critical AI events and task completions.</p>
          </div>
          <Toggle active={notify} onClick={() => updateSetting('notifications', { notify: !notify })} />
        </div>
        
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-base font-medium text-white">Sound Alerts</h4>
            <p className="text-sm text-white/50">Play a subtle chime when tasks finish.</p>
          </div>
          <Toggle active={sounds} onClick={() => updateSetting('notifications', { sounds: !sounds })} />
        </div>

        <div className="pt-4 border-t border-white/10">
          <h4 className="text-base font-medium text-white mb-2">Email Digest</h4>
          <p className="text-sm text-white/50 mb-4">Receive a summary of Aura's autonomous activities.</p>
          <select 
            value={digest} 
            onChange={(e) => updateSetting('notifications', { digest: e.target.value })}
            className="w-full sm:w-64 bg-black/40 border border-white/10 text-white text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:border-blue-500/50 transition-colors appearance-none"
          >
            <option value="daily">Daily Summary</option>
            <option value="weekly">Weekly Report</option>
            <option value="never">Never</option>
          </select>
        </div>
      </div>
    </div>
  );
};

const PrivacySection = ({ settings, updateSetting }) => {
  const { telemetry = false } = settings.privacy || {};
  
  return (
    <div className="space-y-6">
      <h3 className="text-xl font-semibold mb-6 border-b border-white/10 pb-2">Privacy & Security</h3>
      
      <div className="bg-white/5 border border-white/10 rounded-2xl p-6 shadow-xl space-y-6">
        <div className="flex items-center gap-4 p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
          <Shield className="w-8 h-8 text-blue-400 shrink-0" />
          <div>
            <h4 className="text-sm font-semibold text-blue-400">End-to-End Encryption Active</h4>
            <p className="text-xs text-blue-400/70">Your local memory store and API keys are securely encrypted at rest.</p>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-base font-medium text-white">Anonymous Telemetry</h4>
            <p className="text-sm text-white/50">Help improve AuraOS by sending crash reports.</p>
          </div>
          <Toggle active={telemetry} onClick={() => updateSetting('privacy', { telemetry: !telemetry })} />
        </div>
        
        <div className="pt-4 border-t border-white/10">
          <h4 className="text-base font-medium text-white mb-4">Two-Factor Authentication</h4>
          <button className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-sm font-medium rounded-xl transition-colors border border-white/10">
            Setup 2FA
          </button>
        </div>
      </div>
    </div>
  );
};

const WorkspaceSection = ({ settings, updateSetting }) => {
  const { name = 'Aura Personal Workspace' } = settings.workspace || {};
  
  return (
    <div className="space-y-6">
      <h3 className="text-xl font-semibold mb-6 border-b border-white/10 pb-2">Workspace Settings</h3>
      
      <div className="bg-white/5 border border-white/10 rounded-2xl p-6 shadow-xl space-y-6">
        <div>
          <h4 className="text-base font-medium text-white mb-2">Workspace Name</h4>
          <input 
            type="text" 
            value={name}
            onChange={(e) => updateSetting('workspace', { name: e.target.value })}
            className="w-full max-w-md bg-black/40 border border-white/10 text-white text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:border-blue-500/50 transition-colors"
          />
        </div>

        <div className="pt-4 border-t border-white/10">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-base font-medium text-white">Team Members</h4>
            <button className="flex items-center gap-2 px-3 py-1.5 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 text-xs font-medium rounded-lg transition-colors border border-blue-500/30">
              <Plus size={14} /> Invite
            </button>
          </div>
          
          <div className="space-y-2">
            <div className="flex items-center justify-between p-3 rounded-xl bg-black/20 border border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-xs font-bold">VW</div>
                <div>
                  <div className="text-sm font-medium text-white">Vaibhav Waghela</div>
                  <div className="text-xs text-white/50">Owner</div>
                </div>
              </div>
            </div>
            
            <div className="flex items-center justify-between p-3 rounded-xl bg-black/20 border border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-cyan-600 flex items-center justify-center text-xs font-bold">AI</div>
                <div>
                  <div className="text-sm font-medium text-white">Aura Agent</div>
                  <div className="text-xs text-white/50">Autonomous Assistant</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const DeveloperSection = ({ settings, updateSetting }) => {
  const { webhook = '' } = settings.developer || {};

  return (
    <div className="space-y-6">
      <h3 className="text-xl font-semibold mb-6 border-b border-white/10 pb-2">Developer</h3>
      
      <div className="bg-white/5 border border-white/10 rounded-2xl p-6 shadow-xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-base font-medium text-white">API Keys</h4>
            <p className="text-sm text-white/50">Manage keys for external access to your Aura instance.</p>
          </div>
          <button className="flex items-center gap-2 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-medium rounded-lg transition-colors border border-white/10">
            <Plus size={14} /> New Key
          </button>
        </div>
        
        <div className="p-4 rounded-xl bg-black/40 border border-white/10 font-mono text-xs text-white/70 flex items-center justify-between group">
          <span>sk_aura_live_9a8b7c6d5e4f3...</span>
          <button className="opacity-0 group-hover:opacity-100 text-blue-400 hover:text-blue-300 transition-opacity">Copy</button>
        </div>

        <div className="pt-4 border-t border-white/10">
          <h4 className="text-base font-medium text-white mb-2">Webhook URL</h4>
          <p className="text-sm text-white/50 mb-4">Send event payloads when autonomous tasks complete.</p>
          <input 
            type="text" 
            value={webhook}
            onChange={(e) => updateSetting('developer', { webhook: e.target.value })}
            placeholder="https://your-domain.com/webhook" 
            className="w-full bg-black/40 border border-white/10 text-white text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:border-blue-500/50 transition-colors"
          />
        </div>
      </div>
    </div>
  );
};

const AboutSection = () => {
  return (
    <div className="space-y-6">
      <h3 className="text-xl font-semibold mb-6 border-b border-white/10 pb-2">About AuraOS</h3>
      
      <div className="bg-white/5 border border-white/10 rounded-2xl p-8 flex flex-col items-center justify-center text-center shadow-xl relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-2xl flex items-center justify-center mb-6 shadow-2xl shadow-blue-500/20 z-10">
          <Bot size={40} className="text-white" />
        </div>
        
        <h2 className="text-3xl font-bold text-white mb-2 z-10">AuraOS</h2>
        <p className="text-blue-400 font-medium mb-6 z-10">Version 2.1.0-beta</p>
        
        <p className="text-white/60 text-sm max-w-md mx-auto mb-8 z-10">
          A powerful, autonomous AI operating system designed to manage your integrations, execute complex tasks, and act as your ultimate developer companion.
        </p>
        
        <div className="flex items-center gap-4 z-10">
          <button className="px-5 py-2 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 text-sm font-medium rounded-xl transition-colors border border-blue-500/30 flex items-center gap-2">
            <RefreshCw size={16} /> Check for Updates
          </button>
          <button className="px-5 py-2 bg-white/5 hover:bg-white/10 text-white text-sm font-medium rounded-xl transition-colors border border-white/10 flex items-center gap-2">
            <Github size={16} /> View Source
          </button>
        </div>
      </div>
    </div>
  );
};

// ----------------------------------------------------
// Main Component
// ----------------------------------------------------
export default function SettingsView() {
  const [activeTab, setActiveTab] = useState('account');
  const [settings, setSettings] = useState({});

  useEffect(() => {
    fetch("http://localhost:8000/api/settings")
      .then(res => res.json())
      .then(data => setSettings(data))
      .catch(err => console.error("Failed to load settings:", err));
  }, []);

  const updateSetting = async (section, partialUpdate) => {
    // Optimistic UI update
    const updatedSettings = {
      ...settings,
      [section]: {
        ...(settings[section] || {}),
        ...partialUpdate
      }
    };
    setSettings(updatedSettings);

    try {
      await fetch("http://localhost:8000/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [section]: partialUpdate })
      });
    } catch (err) {
      console.error("Failed to save settings:", err);
    }
  };

  const tabs = [
    { id: 'account', label: 'Account', icon: User },
    { id: 'integrations', label: 'Integration Manager', icon: Layers },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'privacy', label: 'Privacy & Security', icon: Shield },
    { id: 'workspace', label: 'Workspace', icon: Briefcase },
    { id: 'developer', label: 'Developer', icon: Code },
    { id: 'about', label: 'About', icon: Info },
  ];

  return (
    <div className="flex h-full w-full bg-[#0a0a0f]/90 backdrop-blur-3xl text-white rounded-2xl border border-white/10 shadow-2xl overflow-hidden">

      {/* Left Sidebar Menu */}
      <div className="w-64 border-r border-white/10 bg-black/40 p-4 flex flex-col">
        <h2 className="text-xs font-bold text-white/30 uppercase tracking-widest mb-4 px-3 mt-2">Settings</h2>
        <nav className="flex-1 space-y-1">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${activeTab === tab.id
                  ? 'bg-blue-500/10 text-blue-400'
                  : 'text-white/60 hover:bg-white/5 hover:text-white'
                }`}
            >
              <tab.icon size={18} className={activeTab === tab.id ? "text-blue-400" : "text-white/40"} />
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Right Content Area */}
      <div className="flex-1 relative bg-gradient-to-br from-white/[0.02] to-transparent p-8 overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="h-full"
          >
            {activeTab === 'account' && <ProfileSection />}
            {activeTab === 'integrations' && <IntegrationManager />}
            {activeTab === 'notifications' && <NotificationsSection settings={settings} updateSetting={updateSetting} />}
            {activeTab === 'privacy' && <PrivacySection settings={settings} updateSetting={updateSetting} />}
            {activeTab === 'workspace' && <WorkspaceSection settings={settings} updateSetting={updateSetting} />}
            {activeTab === 'developer' && <DeveloperSection settings={settings} updateSetting={updateSetting} />}
            {activeTab === 'about' && <AboutSection />}
          </motion.div>
        </AnimatePresence>
      </div>

    </div>
  );
}
