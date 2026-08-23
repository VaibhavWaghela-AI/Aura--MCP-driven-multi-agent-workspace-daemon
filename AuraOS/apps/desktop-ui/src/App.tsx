import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Terminal, Cpu, Network, GitBranch, Play, RefreshCw, X, Maximize2, Minimize2, 
  Layers, Volume2, VolumeX, Eye, EyeOff, Search, Compass, BookOpen, AlertTriangle, 
  CheckCircle, Flame, Server, ShieldAlert, Radio, Send, Plus, ArrowUpRight, Code
} from 'lucide-react';

// Interfaces for our interactive tiling engine
interface OSWindow {
  id: string; // e.g. web.scanner
  category: 'sys' | 'web' | 'git';
  title: string;
}

interface GitCommit {
  hash: string;
  author: string;
  msg: string;
  branch: string;
  time: string;
}

// Binary Space Partitioning Tree Node structure
interface BSPNode {
  type: 'split' | 'leaf';
  id?: string; // only defined if leaf
  splitType?: 'vertical' | 'horizontal'; // only defined if split
  left?: BSPNode;
  right?: BSPNode;
}

// Client-side synthesizer utilizing Web Audio API oscillators for click reactions
class MainframeSynth {
  private ctx: AudioContext | null = null;
  public enabled: boolean = true;

  private initCtx() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  }

  public playClick(pitch: number = 600, duration: number = 0.05) {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(120, this.ctx.currentTime + duration);
      gain.gain.setValueAtTime(0.05, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch (e) {}
  }

  public playWarning() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const playTone = (freq: number, start: number, len: number) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.08, start);
        gain.gain.linearRampToValueAtTime(0.001, start + len);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + len);
      };
      playTone(280, t, 0.2);
      playTone(240, t + 0.15, 0.3);
    } catch (e) {}
  }

  public playSuccess() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const playTone = (freq: number, start: number, len: number) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.06, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + len);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + len);
      };
      playTone(660, t, 0.08);
      playTone(990, t + 0.05, 0.12);
    } catch (e) {}
  }
}

const synth = new MainframeSynth();

// ASCII Glowing Fly-up Particles
interface LiveParticle {
  id: number;
  char: string;
  left: number;
  bottom: number;
  opacity: number;
  speedY: number;
  size: number;
}

export default function App() {
  // Inventory of auxiliary tiles
  const TILES_REGISTRY: Record<string, OSWindow> = {
    'sys.monitor': { id: 'sys.monitor', category: 'sys', title: 'Mainframe Diagnostics' },
    'web.scanner': { id: 'web.scanner', category: 'web', title: 'Tactical Netscanner' },
    'web.cyberdoc': { id: 'web.cyberdoc', category: 'web', title: 'Claw System Framework Docs' },
    'git.nexus': { id: 'git.nexus', category: 'git', title: 'Repo Mainframe Commits' }
  };

  // State model: active tiling windows array
  const [activeWindows, setActiveWindows] = useState<OSWindow[]>([
    TILES_REGISTRY['sys.monitor'],
    TILES_REGISTRY['web.scanner'],
    TILES_REGISTRY['git.nexus']
  ]);

  // Master maximized overlay
  const [maximizedId, setMaximizedId] = useState<string | null>(null);

  // Keyboard rofi state
  const [rofiOpen, setRofiOpen] = useState<boolean>(false);
  const [rofiQuery, setRofiQuery] = useState<string>('');
  const [rofiLogs, setRofiLogs] = useState<string[]>([
    'AuraOS BSP Tiling controller active...',
    'Double Shift or Ctrl+Space invokes the command overlays.'
  ]);

  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [scanlinesOn, setScanlinesOn] = useState<boolean>(true);
  const [themeColor, setThemeColor] = useState<'green' | 'cyan'>('green');

  // Voice wave toggle
  const [voiceActive, setVoiceActive] = useState<boolean>(true);

  // Clock variables
  const [localTime, setLocalTime] = useState<string>(new Date().toLocaleTimeString());
  const [utcTime, setUtcTime] = useState<string>(new Date().toUTCString().slice(17, 25));

  // --- TRAFFIC INBOUND METRICS & TELEMETRIES (Representing agents router state) ---
  // A. sys.monitor: cpu/temp telemetry
  const [gpuLoad, setGpuLoad] = useState<number>(34);
  const [cpuTemp, setCpuTemp] = useState<number>(44);
  const [ramUsed, setRamUsed] = useState<string>('5.12 GB');
  const [overclockOn, setOverclockOn] = useState<boolean>(false);
  const [sysLogs, setSysLogs] = useState<string[]>([
    '[SYS_LOAD] Sandbox environment active (Container PORT: 3000)',
    '[DIAG_CORE] Node calibrated to stable high-density clock levels'
  ]);

  // B. web.scanner: sequential logging of browser actions
  const [scanTarget, setScanTarget] = useState<string>('https://internal.cybernet.grid');
  const [scannerLogs, setScannerLogs] = useState<string[]>([
    '[INIT] Tactical Web Operator active and awaiting instructions.',
    '[INFO] Socket listening on port 3000'
  ]);
  const [scanningInProgress, setScanningInProgress] = useState<boolean>(false);

  // C. web.cyberdoc: claw system config mapping
  const [activeConfigKey, setActiveConfigKey] = useState<'hyprland' | 'netplan' | 'claw'>('hyprland');
  const DOCS_DB = {
    hyprland: {
      path: '/etc/hypr/hyprland.conf',
      code: `// Hyprland dynamic tiling bsp rules
gaps_in = 6
gaps_out = 12
border_size = 1
col.active_border = rgba(00ff88ee) 45deg
col.inactive_border = rgba(04160daa)
layout = dwindle # BSP Binary Partition`
    },
    netplan: {
      path: '/etc/netplan/01-netcfg.yaml',
      code: `network:
  version: 2
  ethernets:
    eth0:
      dhcp4: true
      nameservers:
        addresses: [8.8.8.8, 1.1.1.1]
      gateway4: 10.0.0.1`
    },
    claw: {
      path: '/sys/firmware/openclaw.json',
      code: `{
  "coreVersion": "5.9",
  "temperature": "DYNAMIC_ADAPTIVE",
  "synapticPort": 3000,
  "firewall": "ACTIVE_SECURE"
}`
    }
  };

  // D. git.nexus: JSON data output arrays representation
  const [commitHistory, setCommitHistory] = useState<GitCommit[]>([
    { hash: 'e9b21a8', author: 'root@openclaw', msg: 'Re-tile layouts to BSP alternation slices', branch: 'production', time: '11 min ago' },
    { hash: 'faa0b41', author: 'assistant@claw', msg: 'Stream micro soundwave components levels', branch: 'production', time: '30 min ago' },
    { hash: '8a1cc53', author: 'root@openclaw', msg: 'Intercept server-sent packet events stream', branch: 'sandbox', time: '2 hrs ago' }
  ]);
  const [manualCommitTxt, setManualCommitTxt] = useState<string>('');

  // E. sys.assistant (MAIN CONVERSATION SCREEN - Master Bottom Deck)
  const [assistantLogs, setAssistantLogs] = useState<string>('');
  const [assistantInput, setAssistantInput] = useState<string>('');
  const [isAssistantWaiting, setIsAssistantWaiting] = useState<boolean>(false);
  const [convoHistory, setConvoHistory] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([
    { role: 'assistant', content: `[SYS_CONNECTED] Decryptor core active. Inject terminal directives directly at the console path. I can auto-split workspaces, trigger netscan sweeps, or test Git branches.` }
  ]);

  // Typewriter parameters
  const [streamedText, setStreamedText] = useState<string>('');
  const [streamIndex, setStreamIndex] = useState<number>(-1);

  // Particles
  const [particles, setParticles] = useState<LiveParticle[]>([]);
  const particleIdCount = useRef<number>(0);

  // --- CORE TICK TIMERS ---
  useEffect(() => {
    // 1-sec clock
    const clock = setInterval(() => {
      setLocalTime(new Date().toLocaleTimeString());
      setUtcTime(new Date().toUTCString().slice(17, 25));
    }, 1000);

    // Fluctuate CPU graph statistics dynamically
    const metricsTick = setInterval(() => {
      setGpuLoad(prev => {
        const delta = Math.floor(Math.random() * 20 - 10);
        const base = overclockOn ? 85 : 30;
        return Math.max(5, Math.min(100, base + delta));
      });

      setCpuTemp(prev => {
        const deltaTemp = Math.floor(Math.random() * 4 - 2);
        const targetTemp = overclockOn ? 88 : 41;
        return Math.max(30, Math.min(108, targetTemp + deltaTemp));
      });
    }, 1500);

    // Passive glowing ASCII particles generator
    const particleTick = setInterval(() => {
      spawnPassiveParticles();
    }, 2000);

    return () => {
      clearInterval(clock);
      clearInterval(metricsTick);
      clearInterval(particleTick);
    };
  }, [overclockOn]);

  // CPU Alert synth sound loops
  useEffect(() => {
    let warnInterval: any = null;
    if (overclockOn) {
      warnInterval = setInterval(() => {
        synth.playWarning();
        setSysLogs(prev => [
          ...prev.slice(-10),
          `[CRITICAL_SHUTDOWN_WARN] Thread cores heating: ${cpuTemp}°C. Action override active.`
        ]);
      }, 3500);
    }
    return () => {
      if (warnInterval) clearInterval(warnInterval);
    };
  }, [overclockOn, cpuTemp]);

  // Particles animator
  useEffect(() => {
    const animId = requestAnimationFrame(function animateParticles() {
      setParticles(prev => 
        prev
          .map(p => ({
            ...p,
            bottom: p.bottom + p.speedY,
            opacity: p.opacity - 0.015
          }))
          .filter(p => p.opacity > 0)
      );
      requestAnimationFrame(animateParticles);
    });
    return () => cancelAnimationFrame(animId);
  }, []);

  // Sync scroll on chat
  const chatEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [convoHistory, streamIndex]);

  // Typewriter ticker for streaming response safely
  useEffect(() => {
    if (streamIndex < streamedText.length) {
      const tout = setTimeout(() => {
        setConvoHistory(prev => {
          const updated = [...prev];
          if (updated[updated.length - 1].role === 'assistant') {
            updated[updated.length - 1].content = streamedText.slice(0, streamIndex + 1);
          }
          return updated;
        });
        setStreamIndex(idx => idx + 1);
        if (soundOn && streamIndex % 3 === 0) {
          synth.playClick(650, 0.015);
        }
      }, 10);
      return () => clearTimeout(tout);
    }
  }, [streamIndex, streamedText]);

  // Spawns small green data columns rising from voice input board
  const spawnTriggeredParticles = () => {
    const chars = ['$', '0', '1', '[', ']', 'x', 'a', 'b', '#', '@', '_'];
    const newParticles: LiveParticle[] = Array(15).fill(0).map(() => {
      particleIdCount.current++;
      return {
        id: particleIdCount.current,
        char: chars[Math.floor(Math.random() * chars.length)],
        left: Math.random() * 80 + 10, // percentage from left
        bottom: 120, // starts near input board
        opacity: 0.95,
        speedY: Math.random() * 3 + 2.5,
        size: Math.random() * 5 + 10
      };
    });
    setParticles(prev => [...prev, ...newParticles]);
  };

  const spawnPassiveParticles = () => {
    const count = Math.floor(Math.random() * 3 + 1);
    const chars = ['0', '1', '[', ']', 'X', 'Y', '#'];
    const list: LiveParticle[] = [];
    for (let i = 0; i < count; i++) {
      particleIdCount.current++;
      list.push({
        id: particleIdCount.current,
        char: chars[Math.floor(Math.random() * chars.length)],
        left: Math.random() * 90 + 5,
        bottom: 110,
        opacity: 0.6,
        speedY: Math.random() * 1.5 + 1,
        size: Math.random() * 4 + 8
      });
    }
    setParticles(prev => [...prev, ...list]);
  };

  // --- PROGRAMMATIC BSP TREE CONSTRUCTOR ---
  // Create an alternating vertical/horizontal partition tree from active auxiliary list
  const activeTopTools = useMemo(() => {
    // Return all active auxiliary windows
    return activeWindows.map(w => w.id);
  }, [activeWindows]);

  const bspTreeRoot = useMemo(() => {
    return buildBSPTree(activeTopTools, 0);
  }, [activeTopTools]);

  function buildBSPTree(tools: string[], depth: number): BSPNode | null {
    if (tools.length === 0) return null;
    if (tools.length === 1) {
      return { type: 'leaf', id: tools[0] };
    }

    const mid = Math.floor(tools.length / 2);
    const leftList = tools.slice(0, mid);
    const rightList = tools.slice(mid);
    
    // Choose alternating split direction based on recursion depth
    // Depth 0: Vertical partition (Left / Right)
    // Depth 1: Horizontal partition (Top / Bottom)
    // Depth 2: Vertical partition...
    const splitType = depth % 2 === 0 ? 'vertical' : 'horizontal';

    return {
      type: 'split',
      splitType,
      left: buildBSPTree(leftList, depth + 1)!,
      right: buildBSPTree(rightList, depth + 1)!
    };
  }

  // --- ACTIONS ---
  const closeWindowNode = (id: string) => {
    synth.playClick(320, 0.08);
    setActiveWindows(prev => prev.filter(w => w.id !== id));
    if (maximizedId === id) setMaximizedId(null);
    setSysLogs(prev => [...prev, `[BSP_LAYOUT] Detached active tile window: ${id}`]);
    setRofiLogs(prev => [...prev, `Detached window: ${id}`]);
  };

  const addWindowNode = (id: string) => {
    if (activeWindows.some(w => w.id === id)) {
      synth.playWarning();
      setRofiLogs(prev => [...prev, `Error: Subsystem '${id}' is already tiled.`]);
      return;
    }
    const targetInfo = TILES_REGISTRY[id];
    if (targetInfo) {
      synth.playSuccess();
      spawnTriggeredParticles();
      setActiveWindows(prev => [...prev, targetInfo]);
      setSysLogs(prev => [...prev, `[BSP_LAYOUT] Splitting viewport for insertion of node: ${id}`]);
      setRofiLogs(prev => [...prev, `Spliced '${id}' to the active tree partition.`]);
    }
  };

  const executeManualNetScanner = () => {
    if (scanningInProgress) return;
    setScanningInProgress(true);
    synth.playSuccess();
    setScannerLogs(prev => [...prev, `[EXEC] Initiating web browser crawler agent trace against ${scanTarget}...`]);

    const logsArray = [
      `[0.2s] Hostname lookup to physical gateway resolving...`,
      `[0.7s] Launching server-side chrome headless wrapper secure.`,
      `[1.3s] Navigating context target to DOM elements. Cookie payloads: SECURE.`,
      `[1.9s] Selector clicked: "#console-uplink-decrypt" bypassed. Scraping...`,
      `[2.5s] Extract complete. Captured 14 telemetry variables successfully.`,
      `[3.0s] WEB_OPERATOR system state RESTORED.`
    ];

    let count = 0;
    const interval = setInterval(() => {
      if (count < logsArray.length) {
        setScannerLogs(prev => [...prev, logsArray[count]]);
        synth.playClick(750, 0.02);
        count++;
      } else {
        clearInterval(interval);
        setScanningInProgress(false);
        synth.playSuccess();
      }
    }, 700);
  };

  const handleManualCommitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCommitTxt.trim()) return;
    synth.playSuccess();
    const shortHash = Math.random().toString(16).substr(2, 7);
    const item: GitCommit = {
      hash: shortHash,
      author: 'operator@auraos',
      msg: manualCommitTxt.trim(),
      branch: 'sandbox',
      time: 'Just now'
    };
    setCommitHistory(prev => [item, ...prev]);
    setManualCommitTxt('');
    setSysLogs(prev => [...prev, `[GIT_NEXUS] Dispatched commit payload to repository: ${shortHash}`]);
  };

  // --- ASSISTANT TERMINAL DIALOG EXEC ---
  const triggerAssistantSynapse = async () => {
    if (!assistantInput.trim() || isAssistantWaiting) return;
    const userQuery = assistantInput.trim();
    setAssistantInput('');
    synth.playClick(600, 0.05);
    spawnTriggeredParticles();

    const nextHistory = [...convoHistory, { role: 'user' as const, content: userQuery }];
    setConvoHistory(nextHistory);
    setIsAssistantWaiting(true);

    // Simulated network latency
    setTimeout(() => {
      setConvoHistory(prev => [...prev, { role: 'assistant', content: '...' }]);
      
      const normalizedQuery = userQuery.toLowerCase();
      let textResponse = '';

      if (normalizedQuery.includes('help') || normalizedQuery.includes('command')) {
        textResponse = `[SYSTEM_MANUAL] OpenClaw Interactive Telemetry Terminal is operating in local frontend developer view.\n\n` +
          `• BSP_WINDOW_TILING: Screen is partitioned recursively. Close cells using the [×] button, or add them using the [Search ROFI] layout generator.\n` +
          `• LOCAL_ROFI_LAUNCHER: Super+Space or the header button opens the CLI launcher. Use standard shortcuts: '/help' for options.\n` +
          `• SOUND_SYNTH: Synthesizer generates low frequency square/sine/sawtooth waves at click, success, and high-temp warnings.\n` +
          `• BACKEND_DECOUPLING: This UI contains zero backend services. You can couple this interface to your custom LangGraph backend by mapping input directly.`;
      } else if (normalizedQuery.includes('overclock') || normalizedQuery.includes('temp') || normalizedQuery.includes('thermal') || normalizedQuery.includes('heat')) {
        textResponse = `[THERMAL_COGNITION] Mainframe cooling grids currently resolving thermals of ${cpuTemp}°C.\n\n` +
          `• OVERCLOCK_MATRIX: Toggle Core Overclock on the 'Mainframe Diagnostics' window grid. Modulates clock metrics frequency up to +400%.\n` +
          `• SAFEGUARD: If temperature spikes over 80°C, OpenClaw system automatically triggers warning synth alert sweeps.`;
      } else if (normalizedQuery.includes('scan') || normalizedQuery.includes('trace') || normalizedQuery.includes('ping') || normalizedQuery.includes('target')) {
        textResponse = `[NET_SCANNER_DIAGNOSTIC] Tactical grid tracing configured target: ${scanTarget}.\n\n` +
          `• SCAN_STEP_1: Performs physical gateway handshake.\n` +
          `• SCAN_STEP_2: Compiles virtualized sandboxed DOM structures and scrapes response arrays.\n` +
          `• ACTION: Click 'Initiate Probe Vector' in the Netscanner panel to simulate real-time socket tracking.`;
      } else if (normalizedQuery.includes('theme') || normalizedQuery.includes('color') || normalizedQuery.includes('style') || normalizedQuery.includes('cyan') || normalizedQuery.includes('green')) {
        textResponse = `[PHOSPHOR_DECRYPT] Display interface color palette currently configured to: [ ${themeColor.toUpperCase()} ].\n\n` +
          `• ACCENT_CLASS: Controls global borders, interactive glowing particle streams, and widget margins.\n` +
          `• SWITCH: Toggle phosphor palettes in the top header bar to switch instantly between Emerald-green and Retro-cyan styled frames.`;
      } else if (normalizedQuery.includes('git') || normalizedQuery.includes('commit') || normalizedQuery.includes('branch')) {
        textResponse = `[METRIC_REPOSITORY] Active commit graph shows latest branches.\n\n` +
          `• TOTAL_STREAMS: Tracking ${commitHistory.length} git actions.\n` +
          `• NEW_PAYLOADS: Enter and submit custom commit payload text inside the Git Commits window to dispatch locally to UI state grids.`;
      } else if (normalizedQuery.includes('layout') || normalizedQuery.includes('split') || normalizedQuery.includes('bsp')) {
        textResponse = `[BINARY_SPACE_PARTITION] Current active workspaces size: ${activeWindows.length} tiled views.\n\n` +
          `• THE_NODE_TREE: Coordinates represent alternating horizontal/vertical splits.\n` +
          `• WINDOWS_REGISTERED: ${activeWindows.map(w => w.title).join(', ')}.\n` +
          `• RESPONSIVE: When you resize views or add new nodes, the tree is automatically recalculated.`;
      } else if (normalizedQuery.includes('hello') || normalizedQuery.includes('hi') || normalizedQuery.includes('claw') || normalizedQuery.includes('openclaw')) {
        textResponse = `[SYNAPTIC_CONNECTED] Greetings, operator. I am OpenClaw v5.9, your tactical front-end interface dashboard agent.\n\n` +
          `AuraOS is operating in 100% secure, zero-overhead offline mode. Ready to receive high-fidelity system instructions or coupling interfaces to your LangGraph backend nodes.`;
      } else {
        const randomSentences = [
          `[DECRYPT_CORES_SECURE] Decryptor pipeline received incoming query vector: "${userQuery}".\n\nCommand returned with status code 0 (Uptime absolute). OpenClaw has simulated syntactic alignment against user intent parameters.`,
          `[PACKET_INTERCEPT_SUCCESS] Grid trace resolved query: "${userQuery}".\n\nSystem telemetry: Uptime stable, thermal metrics calibrated. Connect a real LangGraph server endpoint to route dynamic cognitive intelligence.`,
          `[GRID_CELL_PARTITION] Matrix synchronized query context successfully.\n\nNo server-side database requested. Storing telemetry streams locally under react-state objects. Diagnostics output: OK.`
        ];
        textResponse = randomSentences[Math.floor(Math.random() * randomSentences.length)];
      }

      setStreamedText(textResponse);
      setStreamIndex(0);
      setIsAssistantWaiting(false);
    }, 450);
  };

  // --- ROFI POPUP TERMINAL CONTROLLER ---
  const handleRofiConsoleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rofiQuery.trim()) return;

    const query = rofiQuery.trim().toLowerCase();
    setRofiQuery('');
    synth.playClick(500, 0.04);
    setRofiLogs(prev => [...prev, `> ${rofiQuery}`]);

    if (query.startsWith('/open ')) {
      const parts = query.replace('/open ', '').trim();
      if (TILES_REGISTRY[parts]) {
        addWindowNode(parts);
      } else {
        synth.playWarning();
        setRofiLogs(prev => [...prev, `Error: Tile ID '${parts}' not found.`]);
      }
    } else if (query.startsWith('/close ')) {
      const parts = query.replace('/close ', '').trim();
      if (activeWindows.some(w => w.id === parts)) {
        closeWindowNode(parts);
      } else {
        synth.playWarning();
        setRofiLogs(prev => [...prev, `Error: Tile ID '${parts}' is not active.`]);
      }
    } else if (query === '/clear') {
      setRofiLogs(['Launcher Trace Cleared. Awaiting commands...']);
    } else if (query === '/help') {
      setRofiLogs(prev => [
        ...prev,
        '--- AuraOS HYPR-BSP TELEMETRY SHORTCUTS ---',
        '/open [sys.monitor|web.scanner|web.cyberdoc|git.nexus]',
        '/close [sys.monitor|web.scanner|web.cyberdoc|git.nexus]',
        '/clear   - Flush this CLI diagnostic log console',
        '/help    - Render this help menu details'
      ]);
    } else {
      synth.playWarning();
      setRofiLogs(prev => [...prev, `Command '${query}' is invalid. Type /help.`]);
    }
  };

  // --- RENDER PASS ---
  // Color specifications (Tactical green vs Neon Cyan)
  const colorsStyle = {
    green: {
      text: 'text-[#00dd66]',
      textDim: 'text-[#00dd66]/60',
      textAccent: 'text-[#00dd66]',
      bgGridHeader: 'bg-[#010a04]/90',
      bgWindow: 'bg-[#04160d]/90',
      border: 'border-[#00441b]',
      borderFocus: 'border-[#00441b]',
      glow: 'glow-green',
      glowBorder: 'glow-border-green',
      bgPulse: 'bg-[#00dd66]',
      badgeBg: 'bg-[#00dd66]/10'
    },
    cyan: {
      text: 'text-[#00b8cc]',
      textDim: 'text-[#00b8cc]/60',
      textAccent: 'text-[#00b8cc]',
      bgGridHeader: 'bg-[#07242e]',
      bgWindow: 'bg-[#051a24]/90',
      border: 'border-[#00b8cc]/30',
      borderFocus: 'border-[#00b8cc]',
      glow: 'glow-cyan',
      glowBorder: 'glow-border-cyan',
      bgPulse: 'bg-[#00b8cc]',
      badgeBg: 'bg-[#00b8cc]/10'
    }
  };

  const cs = colorsStyle[themeColor];

  // Helper renderer: CRT Overlay
  const screenScanlineClass = scanlinesOn ? 'crt-overlay app-screen bg-[#010a04]/90 bg-grid' : 'bg-[#010a04]/90 bg-grid';

  return (
    <div className={`w-full h-screen relative font-mono text-xs tracking-tight select-none overflow-hidden ${screenScanlineClass} text-emerald-200 flex flex-col`}>
      {scanlinesOn && <div className="scanline-moving" />}

      {/* RISING ASCII DATA PARTICLES EMITTER */}
      <div className="absolute inset-x-0 bottom-64 top-0 pointer-events-none overflow-hidden z-10 transition-opacity">
        {particles.map(p => (
          <div
            key={p.id}
            className={`absolute ${cs.text} ${cs.glow} font-mono font-bold leading-none pointer-events-none transition-all duration-75`}
            style={{
              left: `${p.left}%`,
              bottom: `${p.bottom}px`,
              opacity: p.opacity,
              fontSize: `${p.size}px`
            }}
          >
            {p.char}
          </div>
        ))}
      </div>

      {/* 1. TOP TELEMETRY WAYBAR NAVIGATION CONTROL */}
      <header className={`w-full border-b ${cs.border} bg-[#010a04]/90 p-2 px-3 flex flex-wrap gap-4 items-center justify-between z-40 shrink-0`}>
        <div className="flex items-center gap-3">
          <Terminal className={`w-4 h-4 ${cs.text} animate-pulse`} />
          <span className={`font-bold tracking-widest uppercase ${cs.text} ${cs.glow}`}>
            AURA_OS v5.9 [Hypr-BSP Workspace]
          </span>
          <div className="hidden sm:flex border-l border-emerald-950 pl-3 gap-2 text-[10px]">
            <span className="text-[#00dd66]/30">STABILITY:</span>
            <span className={`${cs.text} animate-pulse`}>SECURE PROXIED [3000]</span>
          </div>
        </div>

        {/* Diagnostic speed dial tickers */}
        <div className="hidden lg:flex items-center gap-5 text-[10px]">
          <div className="flex items-center gap-1.5">
            <span className="text-emerald-700">CPU_TEMP:</span>
            <span className={`${cpuTemp >= 80 ? 'text-red-500 font-bold animate-pulse' : cs.text}`}>
              {cpuTemp}°C
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-emerald-700">GPU_LOAD:</span>
            <span className={`${cs.text}`}>{gpuLoad}%</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-emerald-700">RAM:</span>
            <span className="text-emerald-400">{ramUsed}</span>
          </div>
        </div>

        {/* Toggle switches and selectors */}
        <div className="flex items-center gap-2">
          <button
            id="bar-scanline-toggle"
            onClick={() => { synth.playClick(720, 0.05); setScanlinesOn(prev => !prev); }}
            className={`p-1 px-1.5 rounded border ${cs.border} cursor-pointer hover:bg-[#00dd66]/10 text-[10px] ${scanlinesOn ? cs.text : 'text-emerald-900'}`}
            title="Scanlines overlay toggle"
          >
            {scanlinesOn ? 'CRT: ON' : 'CRT: OFF'}
          </button>

          <button
            id="bar-sound-toggle"
            onClick={() => { const state = !soundOn; setSoundOn(state); synth.enabled = state; synth.playClick(); }}
            className={`p-1 px-1.5 rounded border ${cs.border} cursor-pointer hover:bg-[#00dd66]/10 text-[10px] ${soundOn ? cs.text : 'text-emerald-900'}`}
            title="Aura Synth beeper toggler"
          >
            {soundOn ? 'SOUND: ON' : 'SOUND: OFF'}
          </button>

          <button
            id="bar-theme-toggle"
            onClick={() => { setThemeColor(prev => prev === 'green' ? 'cyan' : 'green'); synth.playSuccess(); }}
            className={`p-1 px-1.5 rounded border ${cs.border} cursor-pointer hover:bg-[#00dd66]/10 text-[10px] ${cs.text}`}
            title="Phosphor colors selector"
          >
            [ {themeColor.toUpperCase()} ]
          </button>

          {/* Rofi selector query button */}
          <button
            id="bar-rofi-toggle"
            onClick={() => { synth.playSuccess(); setRofiOpen(true); }}
            className={`bg-[#010a04]/90 border ${cs.border} px-2 py-0.5 rounded text-[10px] cursor-pointer hover:bg-[#00dd66]/20 flex items-center gap-1 ${cs.text} ${cs.glow}`}
            title="Launcher system rofi"
          >
            <Search className="w-3 h-3" />
            <span>ROFI [Super+Spc]</span>
          </button>
        </div>
      </header>

      {/* INTERMEDIATE RAW TELEMETRY RAIL */}
      <div className={`w-full bg-[#010a04]/90 border-b border-[#00441b] px-3 py-1 flex justify-between text-[9px] text-emerald-600/75 shrink-0`}>
        <div className="flex items-center gap-3 font-mono">
          <span>COGNITIVE FLOW: STREAMING</span>
          <span>•</span>
          <span>BSP COORDINATES: ACTIVE AT ENTIRE TREE</span>
          <span>•</span>
          <span>WEBAUDIO: SYNCED</span>
        </div>
        <div className="flex items-center gap-3">
          <span>LOC: <span className={`${cs.text}`}>{localTime}</span></span>
          <span>UTC: <span className="text-cyan-400">{utcTime}</span></span>
        </div>
      </div>

      {/* ROFI DIALOG CONSOLE OVERLAY */}
      <AnimatePresence>
        {rofiOpen && (
          <div className="fixed inset-0 bg-[#010a04]/90 backdrop-blur-md flex items-center justify-center z-50 p-4">
            <motion.div
              id="rofi-modal"
              initial={{ scale: 0.94, opacity: 0, y: -20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: -20 }}
              transition={{ type: 'spring', stiffness: 320, damping: 22 }}
              className={`w-full max-w-xl bg-[#04160d] border-2 ${cs.borderFocus} ${cs.glowBorder} p-4 rounded overflow-hidden relative shadow-[0_0_15px_rgba(0,255,136,0.3)]`}
            >
              <div className="flex justify-between items-center mb-3 border-b border-[#00441b] pb-2">
                <div className="flex items-center gap-1.5">
                  <Terminal className={`w-4 h-4 ${cs.text} animate-pulse`} />
                  <span className={`font-bold uppercase tracking-wider ${cs.text} ${cs.glow}`}>
                    AuraOS BSP Core Command Panel
                  </span>
                </div>
                <button
                  id="rofi-close"
                  onClick={() => { synth.playClick(); setRofiOpen(false); }}
                  className={`${cs.text} hover:opacity-80 cursor-pointer text-sm`}
                >
                  [×]
                </button>
              </div>

              {/* Logger console feedback */}
              <div className="bg-[#010a04]/90 border border-[#00441b] p-2 h-40 overflow-y-auto mb-3 font-mono text-[10px] text-emerald-400">
                {rofiLogs.map((item, idx) => (
                  <div key={idx} className="mb-1 leading-relaxed whitespace-pre-wrap">
                    {item}
                  </div>
                ))}
              </div>

              {/* Rofi input form */}
              <form onSubmit={handleRofiConsoleSubmit} className="flex gap-2">
                <input
                  id="rofi-input-box"
                  type="text"
                  value={rofiQuery}
                  onChange={(e) => setRofiQuery(e.target.value)}
                  placeholder="Commands: /open sys.monitor, /close git.nexus, /help..."
                  className="flex-1 bg-[#010a04]/90 border border-[#00441b] rounded p-2 text-[#00dd66] outline-none text-xs font-mono focus:border-[#00441b] transition-all placeholder:text-[#00dd66]/20"
                  autoFocus
                />
                <button
                  id="rofi-submit-btn"
                  type="submit"
                  className="bg-[#010a04]/90 border border-[#00441b] hover:bg-[#00dd66]/20 px-4 text-[#00dd66] font-bold text-[10px] rounded cursor-pointer uppercase"
                >
                  EXEC
                </button>
              </form>

              {/* Fast allocation buttons */}
              <div className="mt-4 border-t border-[#00441b] pt-3">
                <span className="text-[10px] text-emerald-700 tracking-wider">SECURE HOT-ALLOCATIONS:</span>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {Object.keys(TILES_REGISTRY).map((id) => {
                    const isActive = activeWindows.some(w => w.id === id);
                    return (
                      <button
                        id={`rofi-btn-${id}`}
                        key={id}
                        onClick={() => isActive ? closeWindowNode(id) : addWindowNode(id)}
                        className={`p-1 px-2.5 text-[9px] rounded cursor-pointer border transition-all ${
                          isActive 
                            ? 'bg-[#010a04]/90 border-[#00441b] text-[#00dd66]'
                            : 'bg-[#010a04]/90 border-emerald-950 text-emerald-800 hover:border-emerald-600 hover:text-emerald-400'
                        }`}
                      >
                        {isActive ? 'CLOSE' : 'OPEN'} {id}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MAIN SCREEN GRID SECTION */}
      <div className="flex-1 w-full flex flex-col p-3 overflow-hidden gap-3 min-h-0">
        
        {/* TOP SECTION: BSP WINDOW TILING WORKSPACE TREE */}
        <div className="flex-1 min-h-[50%] flex gap-3 relative min-w-0">
          <AnimatePresence mode="popLayout">
            {maximizedId && activeWindows.some(w => w.id === maximizedId) ? (
              <motion.div
                key="maximized-view-frame"
                initial={{ scale: 0.98, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.98, opacity: 0 }}
                className="w-full h-full relative"
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              >
                {renderIndividualWindow(activeWindows.find(w => w.id === maximizedId)!, true)}
              </motion.div>
            ) : activeTopTools.length === 0 ? (
              <motion.div
                key="empty-workspace-state"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="w-full h-full border border-dashed border-[#00441b] flex flex-col justify-center items-center rounded bg-[#020c05]/10 p-6 text-center"
              >
                <div className="max-w-md">
                  <Cpu className={`w-8 h-8 ${cs.text} opacity-30 animate-pulse mb-3 mx-auto`} />
                  <p className={`font-mono text-xs uppercase ${cs.textDim} leading-relaxed`}>
                    Auxiliary BSP Window slots cleared. Decryptor Core currently utilizes full-viewport matrix. Use command-panel to parse tools interfaces.
                  </p>
                  <div className="mt-4 flex gap-2 justify-center">
                    <button
                      id="empty-load-monitor"
                      onClick={() => addWindowNode('sys.monitor')}
                      className="bg-[#010a04]/90 border border-[#00441b] text-[#00dd66] px-2.5 py-1 text-[10px] rounded hover:bg-[#00dd66]/15 cursor-pointer uppercase"
                    >
                      [ + Monitor ]
                    </button>
                    <button
                      id="empty-load-scanner"
                      onClick={() => addWindowNode('web.scanner')}
                      className="bg-[#010a04]/90 border border-cyan-800 text-cyan-400 px-2.5 py-1 text-[10px] rounded hover:bg-cyan-950/45 cursor-pointer uppercase"
                    >
                      [ + Netscanner ]
                    </button>
                    <button
                      id="empty-load-nexus"
                      onClick={() => addWindowNode('git.nexus')}
                      className="bg-[#010a04]/90 border border-emerald-900 text-emerald-500 px-2.5 py-1 text-[10px] rounded hover:bg-[#00dd66]/10 cursor-pointer uppercase"
                    >
                      [ + Repo commits ]
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <div className="w-full h-full flex min-w-0">
                {bspTreeRoot && (
                  <div className="w-full h-full min-w-0">
                    <RenderBSPRecursiveNode node={bspTreeRoot} depth={0} />
                  </div>
                )}
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* BOTTOM SECTION: MASTER DEC CONVERSATION DECK (PERMANENT BOTTOM FOCUS) */}
        <div className="w-full h-[240px] md:h-[260px] flex flex-col shrink-0">
          <div className={`w-full h-full flex flex-col ${cs.bgWindow} relative rounded border border-[#00441b] shadow-[0_0_12px_rgba(0,255,136,0.18)] overflow-hidden`}>
            
            {/* Header control strip bar */}
            <div className={`${cs.bgGridHeader} px-3 py-1.5 border-b border-[#00441b] flex justify-between items-center select-none shrink-0`}>
              <div className="flex items-center gap-1.5">
                <Radio className={`w-3.5 h-3.5 ${cs.text} animate-pulse`} />
                <span className={`font-bold text-[10px] uppercase tracking-wider ${cs.text} ${cs.glow}`}>
                  OpenClaw Decryptor Core [PERSISTENT MASTER COMM-DECK]
                </span>
                <span className="text-[8px] bg-emerald-950 text-emerald-400 px-1.5 py-0.2 rounded font-mono">NODE_PRIMARY</span>
              </div>

              {/* Sound visualizer engage button */}
              <div className="flex items-center gap-2">
                <button
                  id="chat-clear-history"
                  onClick={() => { synth.playClick(); setConvoHistory([{ role: 'assistant', content: '[SYS_RESTORE] Conversation cleared.' }]); }}
                  className="text-[9px] text-[#00dd66]/50 hover:text-[#00dd66] cursor-pointer pl-2"
                >
                  [ RESET CONSOLE ]
                </button>
                <button
                  id="voice-toggle-btn"
                  onClick={() => { synth.playClick(880); setVoiceActive(!voiceActive); }}
                  className={`text-[9.5px] font-bold px-2 py-0.5 rounded cursor-pointer border ${
                    voiceActive 
                      ? `${cs.text} bg-[#010a04]/90 ${cs.border}` 
                      : 'text-emerald-800 border-transparent bg-transparent hover:text-emerald-600'
                  }`}
                >
                  {voiceActive ? 'VOICE: PULSING' : 'VOICE: STABLE'}
                </button>
              </div>
            </div>

            {/* Deck interactive layout: soundwave on left + scrolls on right */}
            <div className="flex-1 flex min-h-0 bg-[#010a04]/90 relative">
              
              {/* STYLIZED SOUNDWAVE PULSING VISUALIZER */}
              <div className="w-32 md:w-36 border-r border-[#00441b] bg-[#010a04]/90 flex flex-col items-center justify-center p-2 relative select-none shrink-0">
                <span className="text-[8px] text-emerald-800 uppercase tracking-widest text-center block mb-2 font-mono">
                  Synaptic Spectrum
                </span>

                {/* Animated spectrum visualizer lines */}
                <div className="flex items-center justify-center gap-1.5 h-16 w-full">
                  {[12, 45, 18, 55, 32, 60, 24, 38, 15, 48].map((val, bidx) => (
                    <motion.div
                      key={bidx}
                      className={`w-1 rounded ${cs.bgPulse}`}
                      animate={voiceActive ? {
                        height: [
                          `${val}%`,
                          `${Math.min(100, val * 1.8)}%`,
                          `${Math.max(10, val * 0.4)}%`,
                          `${val}%`
                        ]
                      } : {
                        height: '15%'
                      }}
                      transition={{
                        duration: 0.9 + bidx * 0.08,
                        repeat: Infinity,
                        ease: 'easeInOut'
                      }}
                      style={{ height: `${val}%`, minHeight: '3px' }}
                    />
                  ))}
                </div>

                <span className={`text-[8.5px] ${voiceActive ? cs.text + ' animate-pulse' : 'text-emerald-900'} mt-2.5 font-bold tracking-widest`}>
                  {voiceActive ? '● FREQUENCY' : '◦ IDLE'}
                </span>

                {/* Micro metrics lines */}
                <span className="text-[7.5px] text-emerald-800 mt-1 font-mono">
                  SNDWAVE_HZ: {voiceActive ? '60.40_CAL' : 'OFFLINE'}
                </span>
              </div>

              {/* CONVERSATION STREAM LOG TIMELINE */}
              <div className="flex-1 flex flex-col p-2.5 min-w-0">
                <div className="flex-1 bg-[#010a04]/90 border border-[#00441b] rounded p-2 overflow-y-auto min-h-0 text-[#00dd66] text-[10.5px] space-y-2 mb-2">
                  {convoHistory.map((item, index) => {
                    const isUser = item.role === 'user';
                    return (
                      <div key={index} className={`p-1.5 rounded ${isUser ? 'bg-[#031d0d] border-l-2 border-[#00441b] pl-2' : 'bg-[#020d06]/50'}`}>
                        <div className="flex justify-between text-[8px] text-[#00dd66]/30 uppercase mb-0.5 select-none md:text-[9px]">
                          <span>{isUser ? 'operator@auraos_terminal:~/bsp' : 'openclaw_synth_reply'}</span>
                          <span>SYNAPSE: OK</span>
                        </div>
                        <div className="whitespace-pre-wrap leading-relaxed font-mono">
                          {item.content}
                          {!isUser && isAssistantWaiting && index === convoHistory.length - 1 && (
                            <span className="terminal-cursor ml-1" />
                          )}
                          {!isUser && index === convoHistory.length - 1 && streamIndex < streamedText.length && (
                            <span className={`terminal-cursor ml-1`} />
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>

                {/* Direct operator controller console bar */}
                <div className="flex gap-2 items-center bg-[#010a04]/90 border border-[#00441b] rounded p-1 p-x-2.5 shrink-0">
                  <span className={`text-emerald-700 font-bold pl-1 shrink-0 ${cs.glow}`}>operator@openclaw:~$</span>
                  <input
                    id="master-console-input"
                    type="text"
                    value={assistantInput}
                    onChange={(e) => setAssistantInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') triggerAssistantSynapse(); }}
                    placeholder="Provide decrypted tactical command parameters or instruction protocols..."
                    className={`flex-1 bg-transparent border-none text-[#00dd66] outline-none text-xs font-mono py-0.5 placeholder:text-[#00dd66]/20 focus:ring-0`}
                  />
                  <button
                    id="master-console-submit"
                    onClick={triggerAssistantSynapse}
                    disabled={isAssistantWaiting || !assistantInput.trim()}
                    className="bg-[#010a04]/90 border border-[#00441b] hover:bg-[#00dd66]/20 text-[#00dd66] px-3.5 py-0.8 text-[10px] font-bold uppercase rounded cursor-pointer disabled:opacity-30 flex items-center gap-1 shrink-0 transition-opacity"
                  >
                    <Send className="w-3 h-3" />
                    <span>SYNAPSE</span>
                  </button>
                </div>
              </div>

            </div>

          </div>
        </div>

      </div>

      {/* FOOTER BAR */}
      <footer className="w-full border-t border-emerald-950 bg-[#010a04]/90 p-1 px-3 text-[10px] text-[#00dd66]/40 flex justify-between tracking-wide z-10 shrink-0 select-none">
        <div className="flex items-center gap-3">
          <span>TILING_ENGINE: BSP (HYPRLAND ALTERNATION)</span>
          <span>•</span>
          <span>COMM_DECK: DEC_OPEN_ONLINE</span>
          <span>•</span>
          <span>SECURESOCKET: BIND_3000</span>
        </div>
        <div className="flex items-center gap-2">
          <span>AURAOS FRAMEWORK CORE STATUS: ACTIVE_SECURE</span>
          <span className="w-2 h-2 rounded-full bg-[#00dd66] animate-pulse" />
        </div>
      </footer>
    </div>
  );

  // --- RECURSIVE BSP RENDERER ---
  function RenderBSPRecursiveNode({ node, depth }: { node: BSPNode; depth: number }) {
    if (node.type === 'leaf') {
      const tileId = node.id!;
      const winData = TILES_REGISTRY[tileId];
      if (!winData) return null;

      return (
        <motion.div
          layout
          layoutId={`tile-${tileId}`}
          className="w-full h-full relative"
          transition={{ type: 'spring', stiffness: 320, damping: 18 }}
        >
          {renderIndividualWindow(winData, false)}
        </motion.div>
      );
    }

    const isVertical = node.splitType === 'vertical';

    return (
      <motion.div
        layout
        className={`w-full h-full flex gap-3 ${isVertical ? 'flex-row' : 'flex-col'} min-w-0 min-h-0`}
        transition={{ type: 'spring', stiffness: 320, damping: 18 }}
      >
        <div className="flex-1 min-w-0 min-h-0 relative">
          <RenderBSPRecursiveNode node={node.left!} depth={depth + 1} />
        </div>
        <div className="flex-1 min-w-0 min-h-0 relative">
          <RenderBSPRecursiveNode node={node.right!} depth={depth + 1} />
        </div>
      </motion.div>
    );
  }

  // --- COMPULSORY OSWINDOW MODULE WRAPPERS ---
  function renderIndividualWindow(win: OSWindow, isMax: boolean) {
    return (
      <div className={`w-full h-full flex flex-col ${cs.bgWindow} relative rounded border ${
        isMax ? cs.borderFocus + ' shadow-[0_0_12px_rgba(0,255,136,0.25)]' : cs.border
      } overflow-hidden`}>
        
        {/* Window operational top header */}
        <div className={`${cs.bgGridHeader} px-2.5 py-1 border-b border-[#00441b] flex justify-between items-center select-none shrink-0`}>
          <div className="flex items-center gap-1.5">
            {win.category === 'sys' && <Cpu className="w-3.5 h-3.5 text-emerald-400" />}
            {win.category === 'web' && <Network className="w-3.5 h-3.5 text-cyan-400" />}
            {win.category === 'git' && <GitBranch className="w-3.5 h-3.5 text-emerald-500" />}
            <span className={`font-mono font-bold text-[10px] uppercase tracking-wider truncate ${cs.text} ${cs.glow}`}>
              {win.title} <span className="text-[8.5px] text-[#00dd66]/20">({win.id})</span>
            </span>
          </div>

          {/* Micro Window Controls right side */}
          <div className="flex items-center gap-2 font-mono text-[9px]">
            <button
              id={`win-max-toggle-${win.id}`}
              onClick={() => { synth.playClick(620, 0.05); setMaximizedId(isMax ? null : win.id); }}
              className="hover:text-[#00dd66] text-emerald-800/80 px-1 cursor-pointer font-bold"
              title="Maximize Toggle"
            >
              [ ▢ ]
            </button>
            <button
              id={`win-close-btn-${win.id}`}
              onClick={() => closeWindowNode(win.id)}
              className="hover:text-red-500 text-red-950/80 px-1 cursor-pointer font-bold"
              title="Terminate process"
            >
              [ × ]
            </button>
          </div>
        </div>

        {/* Dynamic Inner Window Telemetries Router */}
        <div className="flex-1 p-2.5 overflow-y-auto bg-[#010a04]/90 flex flex-col font-mono min-h-0 select-text">
          {renderTileContent(win.id)}
        </div>
      </div>
    );
  }

  // Choose component content to display based on routing targets
  function renderTileContent(tileId: string) {
    switch (tileId) {
      case 'sys.monitor':
        return renderMonitorContent();
      case 'web.scanner':
        return renderScannerContent();
      case 'web.cyberdoc':
        return renderCyberdocContent();
      case 'git.nexus':
        return renderGitNexusContent();
      default:
        return <div className="text-emerald-800">Operational state disconnected.</div>;
    }
  }

  // --- A. MAIN_FRAME DIAGNOSTICS MODULE (Top Left Window) ---
  function renderMonitorContent() {
    return (
      <div className="flex-1 flex flex-col justify-between gap-2 h-full">
        {/* Dynamic graphics tracker */}
        <div className="border border-[#00441b] bg-[#010a04]/90 p-1.5 rounded relative overflow-hidden shrink-0">
          <div className="flex justify-between items-center text-[8px] text-[#00dd66]/30 mb-1">
            <span>CORE THERMAL FLUID SPECTRUM RANGE</span>
            <span className={`${cs.text} font-bold`}>{overclockOn ? 'CRIT OVERRUN' : 'COOLANT NOMINAL'}</span>
          </div>

          <div className="h-12 flex items-end gap-1 pt-1.5 border-b border-[#00441b] relative">
            {/* Simple geometric lines representing heat range cycles */}
            {Array(18).fill(0).map((_, idx) => {
              const multiplier = overclockOn ? 1.9 : 0.8;
              const pseudoLoad = Math.max(10, Math.min(100, Math.floor((Math.sin(idx * 0.6) * 35 + 50) * multiplier)));
              const isCrit = pseudoLoad > 80;
              return (
                <div key={idx} className="flex-1 flex flex-col justify-end h-full">
                  <div 
                    className={`w-full rounded-t transition-all duration-300 ${isCrit ? 'bg-red-500 shadow-[0_0_4px_rgba(239,68,68,0.4)]' : 'bg-emerald-500/70 hover:bg-[#00dd66]'}`}
                    style={{ height: `${pseudoLoad}%` }}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Diagnostics stats */}
        <div className="grid grid-cols-2 gap-1.5 text-[9.5px]">
          <div className="bg-[#031109] border border-[#00441b] p-1 rounded">
            <span className="text-emerald-700 block text-[8px]">CORE THERMAL:</span>
            <span className={`font-bold ${cpuTemp >= 80 ? 'text-red-500 font-bold animate-pulse' : cs.text}`}>
              {cpuTemp}°C
            </span>
          </div>
          <div className="bg-[#031109] border border-[#00441b] p-1 rounded">
            <span className="text-emerald-700 block text-[8px]">AMB workload:</span>
            <span className="text-emerald-400">{gpuLoad}% STACK</span>
          </div>
          <div className="bg-[#031109] border border-[#00441b] p-1 rounded">
            <span className="text-emerald-700 block text-[8px]">DIAG_THREAD:</span>
            <span className="text-[#00dd66]/70">64-BITS FULL</span>
          </div>
          <div className="bg-[#031109] border border-[#00441b] p-1 rounded">
            <span className="text-emerald-700 block text-[8px]">SOCKET_PROX:</span>
            <span className="text-cyan-400 font-bold">PORT 3000</span>
          </div>
        </div>

        {/* Stress overclock compiler toggling */}
        <div className="pt-1 shrink-0">
          <button
            id="overclock-trigger"
            onClick={() => {
              synth.playWarning();
              setOverclockOn(!overclockOn);
              setSysLogs(prev => [
                ...prev.slice(-10),
                overclockOn 
                  ? '[REVERT] Restoring base coolant ratios to node mainframes.' 
                  : '[ALERT] EXPLOITING OVERLAID CLOCK SPEED COG GIGA_STRESS SHIFTING ACTIVATED'
              ]);
            }}
            className={`w-full p-1.5 border font-bold uppercase tracking-wider text-[9px] rounded cursor-pointer transition-all flex items-center justify-center gap-1 ${
              overclockOn 
                ? 'bg-red-950/80 border-red-500 text-red-500 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.3)]'
                : 'bg-[#010a04]/90 border-[#00441b] text-[#00dd66] hover:bg-[#00dd66]/20'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>{overclockOn ? 'STOP OVERCLOCK_OVERLOAD' : 'INITIATE SYS OVERCLOCK'}</span>
          </button>
        </div>
      </div>
    );
  }

  // --- B. TACTICAL NETWORK SCANNER MODULE (Center Column Window) ---
  function renderScannerContent() {
    return (
      <div className="flex-1 flex flex-col justify-between gap-1.5 h-full">
        <div className="bg-[#010a04]/90 border border-[#00441b] rounded p-1.5 flex flex-col gap-1 z-10 text-[9px] shrink-0">
          <div className="flex gap-1">
            <span className="text-emerald-700 font-bold shrink-0 self-center">ROUTE:</span>
            <input
              id="scanner-target-field"
              type="text"
              value={scanTarget}
              onChange={(e) => setScanTarget(e.target.value)}
              className="flex-1 bg-[#010a04]/90 border border-[#00441b] rounded p-0.5 px-1.5 text-[#00dd66] outline-none font-mono text-[9px]"
            />
          </div>
        </div>

        {/* Browser sequential action logs */}
        <div className="flex-1 bg-[#010a04]/90 border border-[#00441b] rounded p-1.5 overflow-y-auto font-mono text-[9px] text-[#00dd66]/90 max-h-[140px] space-y-1">
          {scannerLogs.map((log, index) => (
            <div key={index} className="leading-snug border-b border-emerald-950/25 pb-0.5">
              {log}
            </div>
          ))}
        </div>

        {/* Trigger check sweep */}
        <button
          id="scanner-action"
          onClick={executeManualNetScanner}
          disabled={scanningInProgress}
          className={`w-full p-1.5 border font-bold uppercase tracking-wider text-[9px] rounded cursor-pointer transition-all flex items-center justify-center gap-1 shrink-0 ${
            scanningInProgress 
              ? 'bg-emerald-950 text-[#00dd66] border-[#00441b] animate-pulse'
              : 'bg-cyan-950/80 border-cyan-800 text-cyan-400 hover:bg-cyan-900/50'
          }`}
        >
          <Network className="w-3.5 h-3.5" />
          <span>{scanningInProgress ? 'SCANNING COORDINATES...' : 'LAUNCH BROWSER PROMETHEUS SWEEP'}</span>
        </button>
      </div>
    );
  }

  // --- C. CLAW SYSTEM FRAMEWORK DOCS MODULE ---
  function renderCyberdocContent() {
    return (
      <div className="flex-1 flex flex-col justify-between gap-2 h-full">
        {/* Document tab selection triggers */}
        <div className="flex gap-1 border-b border-emerald-950 pb-1 shrink-0">
          {['hyprland', 'netplan', 'claw'].map((key) => (
            <button
              id={`tab-framework-${key}`}
              key={key}
              onClick={() => { synth.playClick(); setActiveConfigKey(key as any); }}
              className={`p-1 px-2 text-[8px] cursor-pointer rounded transition-all uppercase ${
                activeConfigKey === key 
                  ? `${cs.text} bg-[#010a04]/90 border ${cs.border}`
                  : 'text-emerald-800 hover:text-emerald-500'
              }`}
            >
              {key}
            </button>
          ))}
        </div>

        {/* Info path representation */}
        <div className="flex-1 flex flex-col justify-between mt-1 min-h-0">
          <div className="bg-[#010a04]/90 border border-emerald-950/60 p-1 px-2 rounded mb-1 text-[8.5px] text-[#00dd66]/40 flex justify-between uppercase shrink-0">
            <span>ACTIVE PATH: {DOCS_DB[activeConfigKey].path}</span>
            <span className={`${cs.text}`}>SYNTAX: YAML_CONF</span>
          </div>

          <div className="flex-1 bg-[#010a04]/90 border border-[#00441b] rounded p-2 overflow-y-auto text-[10px] text-emerald-400 max-h-[140px] relative font-mono select-text">
            <span className="absolute right-2 top-2"><Code className="w-3 h-3 text-[#00dd66]/20" /></span>
            <pre className="whitespace-pre p-0 m-0 leading-normal text-[#00dd66] font-mono text-[9px] md:text-[10px]">
              {DOCS_DB[activeConfigKey].code}
            </pre>
          </div>
        </div>
      </div>
    );
  }

  // --- D. REPO MAINFRAME COMMITS MODULE (Right Column Window) ---
  function renderGitNexusContent() {
    return (
      <div className="flex-1 flex flex-col justify-between gap-2 h-full">
        
        {/* Borderless matrix layout commit logger tables */}
        <div className="flex-1 border border-[#00441b] rounded bg-[#010a04]/90 overflow-y-auto max-h-[130px] min-h-[90px]">
          <table className="w-full text-left font-mono border-collapse text-[9px] leading-relaxed">
            <thead>
              <tr className="bg-[#010a04]/90 border-b border-[#00441b] text-[#00dd66]/65 uppercase font-bold text-[8.5px]">
                <th className="p-1 px-2 select-none">hash</th>
                <th className="p-1">branch</th>
                <th className="p-1">commit protocol message</th>
                <th className="p-1 text-right select-none pr-2">time</th>
              </tr>
            </thead>
            <tbody>
              {commitHistory.map((item, idx) => (
                <tr key={idx} className="border-b border-emerald-950 hover:bg-[#00dd66]/5 transition-colors">
                  <td className="p-1 px-2 font-mono text-cyan-400 font-bold select-all">{item.hash}</td>
                  <td className="p-1">
                    <span className="text-[#00dd66]/30 font-bold">[</span>
                    <span className="text-emerald-500 font-bold text-[8.5px]">{item.branch}</span>
                    <span className="text-[#00dd66]/30 font-bold">]</span>
                  </td>
                  <td className="p-1 text-[#00dd66]/90 max-w-[140px] truncate">{item.msg}</td>
                  <td className="p-1 text-right text-emerald-800 text-[8.5px] pr-2 select-none">{item.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Append dummy manual simulated commit payload */}
        <form onSubmit={handleManualCommitSubmit} className="flex gap-1 pt-1 shrink-0">
          <input
            id="commit-manual-text"
            type="text"
            value={manualCommitTxt}
            onChange={(e) => setManualCommitTxt(e.target.value)}
            placeholder="Push dummy git payload msg..."
            className="flex-1 bg-[#010a04]/90 border border-[#00441b] rounded p-1 text-[#00dd66] outline-none text-[9.5px] font-mono focus:border-[#00441b]"
          />
          <button
            id="commit-submit"
            type="submit"
            className="bg-[#010a04]/90 border border-[#00441b] hover:bg-[#00dd66]/20 px-2 text-[#00dd66] font-bold text-[9px] rounded uppercase cursor-pointer shrink-0"
          >
            PUSH MSG
          </button>
        </form>

      </div>
    );
  }
}
