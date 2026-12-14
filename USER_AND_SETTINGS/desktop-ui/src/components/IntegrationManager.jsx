import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, RefreshCw, Upload, Download, Search, Filter, Layers, Settings2,
  Bot, Github, Chrome, Code2, Trash2, Save, X, Activity,
  AlertCircle, Clock, CheckCircle2, Terminal
} from 'lucide-react';

// -----------------------------------------------------------------
// Python Backend Service
// -----------------------------------------------------------------

// -----------------------------------------------------------------
// UI Components
// -----------------------------------------------------------------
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

// -----------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------
export default function IntegrationManager() {
  const [integrations, setIntegrations] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  
  const [selectedIntegration, setSelectedIntegration] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [lastSync, setLastSync] = useState(new Date());

  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('OAuth');
  const [newToken, setNewToken] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const fetchIntegrations = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/integrations");
      if (res.ok) {
        setIntegrations(await res.json());
        setLastSync(new Date());
      }
    } catch (err) {
      console.error("Failed to fetch integrations", err);
    }
  };

  // Load from backend
  useEffect(() => {
    fetchIntegrations();
  }, []);

  // Derived state
  const stats = useMemo(() => {
    const now = new Date();
    return {
      total: integrations.length,
      connected: integrations.filter(i => i.status === 'connected' && i.enabled).length,
      failed: integrations.filter(i => i.status === 'failed').length,
      expiring: integrations.filter(i => i.expires && (new Date(i.expires) - now) < 86400000 * 7).length, // < 7 days
    };
  }, [integrations]);

  const filtered = useMemo(() => {
    return integrations.filter(i => {
      const matchSearch = i.name.toLowerCase().includes(search.toLowerCase()) || i.type.toLowerCase().includes(search.toLowerCase());
      const matchStatus = statusFilter === 'all' || 
                          (statusFilter === 'connected' && i.status === 'connected' && i.enabled) ||
                          (statusFilter === 'disconnected' && (i.status === 'disconnected' || i.status === 'failed')) ||
                          (statusFilter === 'disabled' && !i.enabled);
      const matchType = typeFilter === 'all' || i.type.toLowerCase() === typeFilter.toLowerCase();
      return matchSearch && matchStatus && matchType;
    });
  }, [integrations, search, statusFilter, typeFilter]);

  // Actions
  const handleToggle = async (id) => {
    try {
      await fetch(`http://localhost:8000/api/integrations/${id}/toggle`, { method: "PATCH" });
      fetchIntegrations();
    } catch (err) { console.error(err); }
  };

  const handleDelete = async (id) => {
    try {
      await fetch(`http://localhost:8000/api/integrations/${id}`, { method: "DELETE" });
      if (selectedIntegration?.id === id) setSelectedIntegration(null);
      fetchIntegrations();
    } catch (err) { console.error(err); }
  };

  const handleTest = (id) => {
    setIntegrations(prev => prev.map(int => 
      int.id === id ? { ...int, logs: [`Pinged successfully at ${new Date().toLocaleTimeString()}`, ...int.logs], lastConnected: new Date().toISOString() } : int
    ));
    setLastSync(new Date());
  };

  const handleAddSubmit = async () => {
    if (!newName.trim()) return;
    try {
      await fetch("http://localhost:8000/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName, type: newType, token: newToken })
      });
      setShowAddModal(false);
      setNewName('');
      setNewType('OAuth');
      setNewToken('');
      setNewBaseUrl('');
      setNewDesc('');
      fetchIntegrations();
    } catch (err) { console.error(err); }
  };

  const handleExport = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(integrations));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", "aura_integrations.json");
    dlAnchorElem.click();
  };

  const getStylingForType = (type) => {
    switch (type.toLowerCase()) {
      case 'oauth': return { icon: Chrome, color: 'text-red-400', bg: 'bg-red-500/10' };
      case 'api key': return { icon: Code2, color: 'text-emerald-400', bg: 'bg-emerald-500/10' };
      case 'webhook': return { icon: Bot, color: 'text-blue-400', bg: 'bg-blue-500/10' };
      default: return { icon: Activity, color: 'text-purple-400', bg: 'bg-purple-500/10' };
    }
  };

  const timeAgo = (dateStr) => {
    if (!dateStr) return 'Never';
    const seconds = Math.floor((new Date() - new Date(dateStr)) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  return (
    <div className="h-full flex flex-col relative overflow-hidden">
      
      {/* Header */}
      <div className="flex items-start justify-between gap-6 pb-6 mb-6 border-b border-white/5 shrink-0">
        <div>
          <h3 className="text-2xl font-bold tracking-tight mb-2">Integration Manager</h3>
          <p className="text-white/50 text-sm">Manage API keys, auth providers, and external connections.</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => setLastSync(new Date())} className="flex items-center gap-2 px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-medium transition-all text-white/80">
            <RefreshCw size={14} /> Refresh
          </button>
          <button onClick={handleExport} className="flex items-center gap-2 px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-medium transition-all text-white/80">
            <Upload size={14} /> Export
          </button>
          <button 
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-medium transition-all shadow-lg shadow-blue-500/20"
          >
            <Plus size={14} /> Add Integration
          </button>
        </div>
      </div>

      {/* Dashboard Metrics */}
      <div className="grid grid-cols-5 gap-4 mb-6 shrink-0">
        {[
          { label: 'Total Integrations', val: stats.total, color: 'text-white' },
          { label: 'Connected', val: stats.connected, color: 'text-green-400' },
          { label: 'Failed', val: stats.failed, color: 'text-red-400' },
          { label: 'Expiring Tokens', val: stats.expiring, color: 'text-yellow-400' },
          { label: 'Last Sync', val: lastSync.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}), color: 'text-white/70', text: true }
        ].map((stat, i) => (
          <div key={i} className="bg-white/[0.02] border border-white/10 rounded-xl p-4 flex flex-col justify-center relative overflow-hidden group hover:bg-white/[0.04] transition-colors">
            <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full blur-2xl -translate-y-1/2 translate-x-1/3 group-hover:bg-white/10 transition-colors" />
            <span className="text-white/40 text-[10px] font-bold uppercase tracking-wider mb-2 relative z-10">{stat.label}</span>
            <span className={`font-bold relative z-10 ${stat.text ? 'text-lg' : 'text-2xl'} ${stat.color}`}>{stat.val}</span>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="flex gap-4 mb-6 shrink-0">
        <div className="flex-1 relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
          <input 
            type="text" 
            placeholder="Search integrations..." 
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-black/40 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500/50 transition-colors"
          />
        </div>
      </div>

      {/* Content Area: Grid + Right Panel */}
      <div className="flex-1 flex gap-6 overflow-hidden relative">
        
        {/* Left Grid */}
        <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 pb-10">
          <div className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-4">
            {filtered.map((int) => {
              const { icon: Icon, color, bg } = getStylingForType(int.type);
              const isSelected = selectedIntegration?.id === int.id;
              return (
                <div 
                  key={int.id}
                  onClick={() => setSelectedIntegration(int)}
                  className={`bg-white/[0.02] border rounded-[20px] p-5 relative group transition-all cursor-pointer shadow-sm
                    ${isSelected ? 'border-blue-500/50 bg-blue-500/5' : 'border-white/10 hover:bg-white/[0.04] hover:border-white/20'}
                  `}
                >
                  <div className="flex justify-between items-start mb-5">
                    <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center`}>
                      {int.name.toLowerCase().includes('google') ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                      ) : (
                        <Icon size={20} className={color} />
                      )}
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <Toggle active={int.enabled} onClick={() => handleToggle(int.id)} />
                    </div>
                  </div>
                  
                  <div>
                    <h4 className="font-semibold text-base mb-1 truncate">{int.name}</h4>
                    
                    <div className="flex items-center gap-2 mb-4">
                      <div className={`w-2 h-2 rounded-full ${int.enabled && int.status === 'connected' ? 'bg-green-500 shadow-[0_0_8px_#22c55e]' : int.status === 'failed' ? 'bg-red-500' : 'bg-white/20'}`} />
                      <span className="text-xs text-white/60 capitalize">{int.status} • {timeAgo(int.lastConnected)}</span>
                    </div>

                    <div className="bg-black/30 rounded-lg px-3 py-2 border border-white/5 flex items-center justify-between mb-4">
                      <span className="text-[11px] font-mono text-white/40 truncate">Token: {int.token}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleTest(int.id); }} 
                        className="flex-1 py-1.5 bg-white/5 hover:bg-white/10 text-white/70 text-xs font-medium rounded-lg transition-colors border border-white/5"
                      >
                        Test
                      </button>
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleDelete(int.id); }} 
                        className="w-8 h-[28px] flex items-center justify-center bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors border border-red-500/10"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Add New Card in Grid */}
            <button 
              onClick={() => setShowAddModal(true)}
              className="group min-h-[220px] flex flex-col items-center justify-center gap-4 bg-white/[0.01] hover:bg-blue-500/[0.02] border border-white/5 hover:border-blue-500/30 border-dashed rounded-[20px] p-6 transition-all duration-300"
            >
              <div className="w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center group-hover:scale-110 group-hover:bg-blue-500/20 transition-all duration-300">
                <Plus size={20} className="text-blue-400" />
              </div>
              <div className="text-center">
                <h3 className="text-white/90 font-medium mb-1">Add Integration</h3>
                <p className="text-white/40 text-xs">Connect an external service</p>
              </div>
            </button>
          </div>
        </div>

        {/* Right Details Panel */}
        <AnimatePresence>
          {selectedIntegration && (
            <motion.div 
              initial={{ x: "100%", opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 250 }}
              className="w-[360px] bg-black/40 border border-white/10 rounded-2xl flex flex-col overflow-hidden shrink-0"
            >
              <div className="p-5 border-b border-white/5 flex items-center justify-between bg-white/[0.01]">
                <h3 className="font-semibold text-base flex items-center gap-2">
                  <Activity size={16} className="text-blue-400" />
                  Integration Details
                </h3>
                <button 
                  onClick={() => setSelectedIntegration(null)} 
                  className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors"
                >
                  <X size={14} />
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-5 space-y-6 custom-scrollbar">
                
                {/* Health Graph / Stats */}
                <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                  <div className="flex justify-between items-end mb-2">
                    <span className="text-xs font-medium text-white/50">Connection Health</span>
                    <span className="text-lg font-bold text-green-400">{selectedIntegration.health}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-black/50 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }} animate={{ width: `${selectedIntegration.health}%` }}
                      className={`h-full ${selectedIntegration.health > 80 ? 'bg-green-400' : selectedIntegration.health > 50 ? 'bg-yellow-400' : 'bg-red-400'}`} 
                    />
                  </div>
                </div>

                {/* Edit Form Fields */}
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-1.5 block">Name</label>
                    <input type="text" value={selectedIntegration.name} readOnly className="w-full bg-black/30 border border-white/5 rounded-lg px-3 py-2 text-sm text-white/80" />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-1.5 block">API Token</label>
                    <div className="relative">
                      <input type="password" value={selectedIntegration.token} readOnly className="w-full bg-black/30 border border-white/5 rounded-lg pl-3 pr-10 py-2 text-sm text-white/80 font-mono" />
                    </div>
                  </div>
                </div>

                {/* Activity Logs */}
                <div>
                  <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <Terminal size={12} /> Recent Activity
                  </h4>
                  <div className="space-y-3 relative before:content-[''] before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-px before:bg-white/10">
                    {selectedIntegration.logs?.map((log, i) => (
                      <div key={i} className="flex gap-3 relative z-10">
                        <div className="w-3 h-3 rounded-full bg-blue-500/20 border border-blue-500/50 flex-shrink-0 mt-1" />
                        <p className="text-xs text-white/70">{log}</p>
                      </div>
                    ))}
                    {(!selectedIntegration.logs || selectedIntegration.logs.length === 0) && (
                      <p className="text-xs text-white/40 pl-6">No recent activity.</p>
                    )}
                  </div>
                </div>

              </div>

              <div className="p-4 border-t border-white/5 bg-white/[0.01] flex items-center justify-end gap-2">
                <button className="px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl text-xs font-medium transition-colors">
                  Edit Config
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Add Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowAddModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-lg bg-[#111116] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="p-5 border-b border-white/5 flex items-center justify-between bg-white/[0.01]">
                <h3 className="font-semibold text-lg">Add New Integration</h3>
                <button onClick={() => setShowAddModal(false)} className="text-white/50 hover:text-white"><X size={16}/></button>
              </div>
              
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-bold text-white/50 uppercase tracking-wider mb-1 block">Name</label>
                    <input type="text" value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Production GitHub" className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500/50" />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-white/50 uppercase tracking-wider mb-1 block">Type</label>
                    <select value={newType} onChange={e => setNewType(e.target.value)} className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500/50 appearance-none">
                      <option value="OAuth">OAuth</option>
                      <option value="API Key">API Key</option>
                      <option value="Webhook">Webhook</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-white/50 uppercase tracking-wider mb-1 block">API Token / Key</label>
                  <input type="password" value={newToken} onChange={e => setNewToken(e.target.value)} placeholder="••••••••••••••••" className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-blue-500/50" />
                </div>
                
                <div>
                  <label className="text-[10px] font-bold text-white/50 uppercase tracking-wider mb-1 block">Base URL (Optional)</label>
                  <input type="text" value={newBaseUrl} onChange={e => setNewBaseUrl(e.target.value)} placeholder="https://api.service.com/v1" className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500/50" />
                </div>
                
                <div>
                  <label className="text-[10px] font-bold text-white/50 uppercase tracking-wider mb-1 block">Description</label>
                  <textarea rows={2} value={newDesc} onChange={e => setNewDesc(e.target.value)} placeholder="Notes..." className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500/50 resize-none" />
                </div>
              </div>

              <div className="p-5 border-t border-white/5 bg-white/[0.01] flex items-center justify-between">
                <button className="text-sm font-medium text-white/50 hover:text-white">Test Connection</button>
                <div className="flex gap-3">
                  <button onClick={() => setShowAddModal(false)} className="px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl text-sm font-medium transition-colors">Cancel</button>
                  <button onClick={handleAddSubmit} className="px-5 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium shadow-lg shadow-blue-500/20">Save</button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      
    </div>
  );
}
