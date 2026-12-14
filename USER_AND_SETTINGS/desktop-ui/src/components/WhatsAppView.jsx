import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MessageSquare,
  Phone,
  Video,
  Search,
  MoreVertical,
  CheckCheck,
  Send,
  Smile,
  Paperclip,
  ArrowLeft,
  Wifi,
  WifiOff,
  Loader2,
  User,
  Check,
  X,
  Sparkles,
} from "lucide-react";
import { io } from "socket.io-client";
import QRCode from "react-qr-code";
import useAuraSocket from "../hooks/useAuraSocket";

const WA_BACKEND = "http://localhost:3006";

// ─── Utility helpers ───────────────────────────────────────────────────────────
function formatTime(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  if (isNaN(d.getTime())) {
    const d2 = new Date(ts);
    if (isNaN(d2.getTime())) return "";
    return d2.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatChatTime(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  const diff = now - d;
  if (diff < 86400000) return formatTime(ts);
  if (diff < 172800000) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function getInitials(name) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

const avatarColors = [
  "from-emerald-500/30 to-emerald-900/40",
  "from-blue-500/30 to-blue-900/40",
  "from-purple-500/30 to-purple-900/40",
  "from-rose-500/30 to-rose-900/40",
  "from-amber-500/30 to-amber-900/40",
  "from-cyan-500/30 to-cyan-900/40",
  "from-pink-500/30 to-pink-900/40",
  "from-teal-500/30 to-teal-900/40",
];

function getAvatarColor(name) {
  if (!name) return avatarColors[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return avatarColors[Math.abs(hash) % avatarColors.length];
}

// ─── Sub-components ────────────────────────────────────────────────────────────

function PulsingLogo() {
  return (
    <motion.div
      className="flex flex-col items-center gap-6"
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5 }}
    >
      <motion.div
        animate={{ scale: [1, 1.1, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
        className="w-24 h-24 rounded-3xl bg-gradient-to-br from-[#25D366]/30 to-[#128C7E]/20 border border-[#25D366]/30 flex items-center justify-center backdrop-blur-xl shadow-lg shadow-[#25D366]/10"
      >
        <MessageSquare size={40} className="text-[#25D366]" />
      </motion.div>
      <div className="text-center">
        <h2 className="text-white/90 text-lg font-semibold mb-1">WhatsApp</h2>
        <div className="flex items-center gap-2 text-white/40 text-sm">
          <Loader2 size={14} className="animate-spin" />
          Connecting to WhatsApp…
        </div>
      </div>
    </motion.div>
  );
}

function QRCodeView({ qrDataUrl }) {
  return (
    <motion.div
      className="flex flex-col items-center gap-8 max-w-md mx-auto"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.4 }}
    >
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#25D366]/30 to-[#128C7E]/20 border border-[#25D366]/30 flex items-center justify-center shadow-lg shadow-[#25D366]/10"
      >
        <MessageSquare size={32} className="text-[#25D366]" />
      </motion.div>

      <div className="text-center space-y-2">
        <h2 className="text-white text-xl font-bold tracking-tight">
          Link Your WhatsApp
        </h2>
        <p className="text-white/40 text-sm leading-relaxed max-w-xs">
          Open WhatsApp on your phone → Settings → Linked Devices → Link a
          Device → Scan this QR code
        </p>
      </div>

      <motion.div
        className="p-4 bg-white rounded-2xl shadow-2xl shadow-[#25D366]/20 relative"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
      >
        <QRCode
          value={qrDataUrl}
          size={256}
          level="H"
          bgColor="#ffffff"
          fgColor="#000000"
          className="w-64 h-64"
        />
        <motion.div
          className="absolute inset-0 rounded-2xl border-2 border-[#25D366]/50"
          animate={{ opacity: [0.3, 0.8, 0.3] }}
          transition={{ duration: 2, repeat: Infinity }}
        />
      </motion.div>

      <div className="flex items-center gap-2 text-white/30 text-xs">
        <div className="w-1.5 h-1.5 rounded-full bg-[#25D366] animate-pulse" />
        Waiting for scan…
      </div>
    </motion.div>
  );
}

function Toast({ message, type = "success", onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3000);
    return () => clearTimeout(t);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0, y: -30, x: "-50%" }}
      animate={{ opacity: 1, y: 0, x: "-50%" }}
      exit={{ opacity: 0, y: -30, x: "-50%" }}
      className="fixed top-6 left-1/2 z-[9999] px-5 py-3 rounded-xl border backdrop-blur-xl shadow-2xl flex items-center gap-3"
      style={{
        background:
          type === "success"
            ? "rgba(37,211,102,0.15)"
            : "rgba(239,68,68,0.15)",
        borderColor:
          type === "success"
            ? "rgba(37,211,102,0.3)"
            : "rgba(239,68,68,0.3)",
      }}
    >
      {type === "success" ? (
        <Check size={16} className="text-[#25D366]" />
      ) : (
        <X size={16} className="text-red-400" />
      )}
      <span className="text-white/90 text-sm font-medium">{message}</span>
    </motion.div>
  );
}

function ChatListItem({ chat, isActive, onClick }) {
  const color = getAvatarColor(chat.name);
  return (
    <motion.div
      layout
      onClick={onClick}
      whileHover={{ backgroundColor: "rgba(255,255,255,0.04)" }}
      whileTap={{ scale: 0.98 }}
      className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all duration-200 relative ${
        isActive
          ? "bg-[#25D366]/10 border border-[#25D366]/20"
          : "border border-transparent hover:border-white/5"
      }`}
    >
      {/* Avatar */}
      <div
        className={`w-12 h-12 rounded-full bg-gradient-to-br ${color} border border-white/10 shrink-0 flex items-center justify-center text-white/70 text-sm font-semibold`}
      >
        {getInitials(chat.name)}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex justify-between items-baseline mb-0.5">
          <span className="text-white/90 font-medium text-[13px] truncate">
            {chat.name || "Unknown"}
          </span>
          <span className="text-[10px] text-white/30 shrink-0 ml-2">
            {formatChatTime(chat.timestamp)}
          </span>
        </div>
        <p className="text-[12px] text-white/40 truncate flex items-center gap-1">
          {chat.lastMessage?.fromMe && (
            <CheckCheck size={12} className="text-[#53bdeb] shrink-0" />
          )}
          {chat.lastMessage?.body || "No messages yet"}
        </p>
      </div>

      {/* Unread badge */}
      {chat.unreadCount > 0 && (
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="w-5 h-5 rounded-full bg-[#25D366] flex items-center justify-center shrink-0"
        >
          <span className="text-[10px] text-black font-bold">
            {chat.unreadCount > 99 ? "99+" : chat.unreadCount}
          </span>
        </motion.div>
      )}
    </motion.div>
  );
}

function MessageBubble({ msg, isMe }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2 }}
      className={`flex ${isMe ? "justify-end" : "justify-start"} mb-1`}
    >
      <div
        className={`max-w-[70%] px-3 py-2 text-[13.5px] leading-relaxed shadow-lg relative ${
          isMe
            ? "bg-[#005c4b] border border-[#25D366]/15 text-white rounded-2xl rounded-tr-md shadow-[#25D366]/5"
            : "bg-[#1a2730] border border-white/5 text-white/85 rounded-2xl rounded-tl-md"
        }`}
      >
        {!isMe && msg.senderName && (
          <div className="text-[11px] font-semibold text-[#25D366]/80 mb-0.5">
            {msg.senderName}
          </div>
        )}
        <span className="whitespace-pre-wrap break-words">{msg.body}</span>
        <span
          className={`text-[10px] ml-3 float-right mt-1.5 flex items-center gap-1 ${
            isMe ? "text-white/40" : "text-white/25"
          }`}
        >
          {formatTime(msg.timestamp)}
          {isMe && <CheckCheck size={12} className="text-[#53bdeb]" />}
        </span>
      </div>
    </motion.div>
  );
}

function TypingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="flex justify-start mb-2"
    >
      <div className="bg-[#1a2730] border border-white/5 px-4 py-3 rounded-2xl rounded-tl-md flex items-center gap-1.5">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="w-2 h-2 rounded-full bg-white/30"
            animate={{ opacity: [0.3, 1, 0.3], y: [0, -4, 0] }}
            transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </div>
    </motion.div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export default function WhatsAppView() {
  // ── State ──
  const [appState, setAppState] = useState("loading"); // loading | qr | connected
  const [qrUrl, setQrUrl] = useState(null);
  const [chats, setChats] = useState([]);
  const [selectedChatId, setSelectedChatId] = useState(null);
  const [messages, setMessages] = useState({});
  const [inputText, setInputText] = useState("");
  const [searchText, setSearchText] = useState("");
  const [toast, setToast] = useState(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isAIPrompting, setIsAIPrompting] = useState(false);
  const { orchestrate } = useAuraSocket();

  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // ── Auto-scroll ──
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (selectedChatId && messages[selectedChatId]) {
      scrollToBottom();
    }
  }, [messages, selectedChatId, scrollToBottom]);

  // ── Fetch helpers ──
  const fetchChats = useCallback(async () => {
    try {
      const res = await fetch(`${WA_BACKEND}/chats`);
      if (res.ok) {
        const data = await res.json();
        setChats(data);
      }
    } catch (e) {
      console.error("Failed to fetch chats:", e);
    }
  }, []);

  const fetchMessages = useCallback(async (chatId) => {
    setIsLoadingMessages(true);
    try {
      const res = await fetch(`${WA_BACKEND}/chats/${encodeURIComponent(chatId)}/messages`);
      if (res.ok) {
        const data = await res.json();
        setMessages((prev) => ({ ...prev, [chatId]: data }));
      }
    } catch (e) {
      console.error("Failed to fetch messages:", e);
    } finally {
      setIsLoadingMessages(false);
    }
  }, []);

  // ── Socket.io setup ──
  useEffect(() => {
    const socket = io(WA_BACKEND, {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
    });
    socketRef.current = socket;

    // Check current status on mount
    fetch(`${WA_BACKEND}/status`)
      .then((r) => r.json())
      .then((data) => {
        if (data.status === "connected" || data.status === "ready") {
          setAppState("connected");
          fetchChats();
        }
      })
      .catch(() => {});

    socket.on("wa_qr", (data) => {
      setQrUrl(data.qr);
      setAppState("qr");
    });

    socket.on("wa_ready", () => {
      setAppState("connected");
      setQrUrl(null);
      fetchChats();
      setToast({ message: "WhatsApp Connected!", type: "success" });
    });

    socket.on("wa_authenticated", () => {
      setToast({ message: "Authenticated successfully!", type: "success" });
    });

    socket.on("wa_disconnected", () => {
      setAppState("loading");
      setToast({ message: "Disconnected — reconnecting…", type: "error" });
    });

    socket.on("wa_message", (data) => {
      // Add message to the correct chat
      const chatId = data.chatId;
      setMessages((prev) => {
        const existing = prev[chatId] || [];
        // Avoid duplicates
        if (existing.find((m) => m.id === data.id)) return prev;
        return { ...prev, [chatId]: [...existing, data] };
      });

      // Update chat list
      setChats((prev) => {
        const idx = prev.findIndex((c) => c.id === chatId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            lastMessage: { body: data.body, fromMe: false },
            timestamp: data.timestamp,
            unreadCount: (updated[idx].unreadCount || 0) + 1,
          };
          // Move to top
          const [chat] = updated.splice(idx, 1);
          updated.unshift(chat);
          return updated;
        }
        // New chat
        return [
          {
            id: chatId,
            name: data.senderName || data.from,
            lastMessage: { body: data.body, fromMe: false },
            timestamp: data.timestamp,
            unreadCount: 1,
          },
          ...prev,
        ];
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [fetchChats]);

  // ── Select chat ──
  const handleSelectChat = useCallback(
    (chatId) => {
      setSelectedChatId(chatId);
      // Clear unread
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
      );
      if (!messages[chatId]) {
        fetchMessages(chatId);
      }
      setTimeout(() => inputRef.current?.focus(), 100);
    },
    [messages, fetchMessages]
  );

  // ── Send message ──
  const handleSend = useCallback(async () => {
    if (!inputText.trim() || !selectedChatId || isSending) return;

    if (isAIPrompting) {
      // Trigger AI orchestration instead of sending directly
      setIsSending(true);
      const chatName = chats.find((c) => c.id === selectedChatId)?.name || selectedChatId;
      const instruction = inputText.trim();
      const prompt = `Draft a response to the WhatsApp chat with "${chatName}" (ID: ${selectedChatId}) saying: "${instruction}". Automatically send it using the send_whatsapp_message tool.`;
      
      try {
        await orchestrate(prompt);
      } catch (err) {
        console.error("Failed to start AI orchestration:", err);
      } finally {
        setIsSending(false);
        setInputText("");
        setIsAIPrompting(false);
      }
      return;
    }

    const text = inputText.trim();
    setInputText("");
    setIsSending(true);

    // Optimistic local add
    const tempMsg = {
      id: `temp-${Date.now()}`,
      body: text,
      fromMe: true,
      timestamp: Math.floor(Date.now() / 1000),
    };
    setMessages((prev) => ({
      ...prev,
      [selectedChatId]: [...(prev[selectedChatId] || []), tempMsg],
    }));

    try {
      await fetch(`${WA_BACKEND}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: selectedChatId, message: text }),
      });
      // Update chat list
      setChats((prev) => {
        const idx = prev.findIndex((c) => c.id === selectedChatId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            lastMessage: { body: text, fromMe: true },
            timestamp: Math.floor(Date.now() / 1000),
          };
          const [chat] = updated.splice(idx, 1);
          updated.unshift(chat);
          return updated;
        }
        return prev;
      });
    } catch (e) {
      setToast({ message: "Failed to send message", type: "error" });
    } finally {
      setIsSending(false);
    }
  }, [inputText, selectedChatId, isSending, isAIPrompting, chats, orchestrate, WA_BACKEND]);

  // ── Keyboard shortcut ──
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  // ── Filtered chats ──
  const filteredChats = searchText
    ? chats.filter((c) =>
        (c.name || "").toLowerCase().includes(searchText.toLowerCase())
      )
    : chats;

  const selectedChat = chats.find((c) => c.id === selectedChatId);
  const currentMessages = messages[selectedChatId] || [];

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="flex-1 flex flex-col items-center justify-center h-full bg-[#050508] relative overflow-hidden">
      {/* Background glows */}
      <div className="absolute top-1/4 left-1/4 w-[500px] h-[500px] bg-[#25D366]/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] bg-[#128C7E]/5 rounded-full blur-[100px] pointer-events-none" />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}
      </AnimatePresence>

      {/* ── Loading State ── */}
      {appState === "loading" && (
        <motion.div
          key="loading"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="flex items-center justify-center w-full h-full"
        >
          <PulsingLogo />
        </motion.div>
      )}

      {/* ── QR Code State ── */}
      {appState === "qr" && qrUrl && (
        <motion.div
          key="qr"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="flex items-center justify-center w-full h-full"
        >
          <QRCodeView qrDataUrl={qrUrl} />
        </motion.div>
      )}

      {/* ── Connected State ── */}
      {appState === "connected" && (
        <motion.div
          key="connected"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="w-full h-full flex overflow-hidden"
        >
          {/* ─── Left Panel ─── */}
          <div className="w-80 border-r border-white/[0.06] flex flex-col bg-black/30 backdrop-blur-xl shrink-0">
            {/* Header */}
            <div className="h-14 border-b border-white/[0.06] flex items-center justify-between px-4 shrink-0">
              <h2 className="text-[#25D366] font-semibold text-[15px] flex items-center gap-2">
                <MessageSquare size={18} />
                WhatsApp
              </h2>
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-[#25D366] animate-pulse" />
                <span className="text-[10px] text-[#25D366]/70 mr-2">
                  Connected
                </span>
              </div>
            </div>

            {/* Search */}
            <div className="px-3 py-2 border-b border-white/[0.04] shrink-0">
              <div className="flex items-center gap-2 bg-white/[0.04] border border-white/[0.06] rounded-xl px-3 py-2">
                <Search size={14} className="text-white/30 shrink-0" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search chats…"
                  className="flex-1 bg-transparent border-none outline-none text-[13px] text-white/80 placeholder-white/25"
                />
              </div>
            </div>

            {/* Chat List */}
            <div className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5 scrollbar-thin scrollbar-thumb-white/5">
              <AnimatePresence>
                {filteredChats.length === 0 ? (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center justify-center h-40 text-white/20 text-sm"
                  >
                    <User size={32} className="mb-3 text-white/10" />
                    {searchText ? "No chats found" : "No chats yet"}
                  </motion.div>
                ) : (
                  filteredChats.map((chat) => (
                    <ChatListItem
                      key={chat.id}
                      chat={chat}
                      isActive={chat.id === selectedChatId}
                      onClick={() => handleSelectChat(chat.id)}
                    />
                  ))
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* ─── Right Panel ─── */}
          <div className="flex-1 flex flex-col relative bg-[#0a0a0f]">
            {/* Chat background pattern */}
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none">
              <svg width="100%" height="100%">
                <defs>
                  <pattern
                    id="wa-pattern"
                    width="60"
                    height="60"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle cx="30" cy="30" r="1" fill="white" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#wa-pattern)" />
              </svg>
            </div>

            {selectedChatId && selectedChat ? (
              <>
                {/* Chat Header */}
                <div className="h-14 border-b border-white/[0.06] flex items-center justify-between px-5 bg-black/40 backdrop-blur-md relative z-10 shrink-0">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-full bg-gradient-to-br ${getAvatarColor(
                        selectedChat.name
                      )} border border-white/10 flex items-center justify-center text-white/70 text-xs font-semibold`}
                    >
                      {getInitials(selectedChat.name)}
                    </div>
                    <div>
                      <h3 className="text-white/90 font-medium text-[13px] leading-tight">
                        {selectedChat.name || "Unknown"}
                      </h3>
                      <p className="text-[#25D366]/70 text-[11px]">online</p>
                    </div>
                  </div>
                  <div className="flex gap-4 text-white/30">
                    <Video
                      size={17}
                      className="hover:text-[#25D366] cursor-pointer transition-colors"
                    />
                    <Phone
                      size={17}
                      className="hover:text-[#25D366] cursor-pointer transition-colors"
                    />
                    <Search
                      size={17}
                      className="hover:text-white/60 cursor-pointer transition-colors"
                    />
                    <MoreVertical
                      size={17}
                      className="hover:text-white/60 cursor-pointer transition-colors"
                    />
                  </div>
                </div>

                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto px-5 py-4 relative z-10 scrollbar-thin scrollbar-thumb-white/5">
                  {isLoadingMessages ? (
                    <div className="flex items-center justify-center h-full">
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{
                          duration: 1,
                          repeat: Infinity,
                          ease: "linear",
                        }}
                      >
                        <Loader2 size={24} className="text-[#25D366]/50" />
                      </motion.div>
                    </div>
                  ) : currentMessages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-white/15 text-sm">
                      <MessageSquare
                        size={40}
                        className="mb-3 text-white/10"
                      />
                      No messages yet. Say hello! 👋
                    </div>
                  ) : (
                    <>
                      {currentMessages.map((msg, i) => (
                        <MessageBubble
                          key={msg.id || `msg-${i}`}
                          msg={msg}
                          isMe={msg.fromMe}
                        />
                      ))}
                    </>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input Area */}
                <div className="px-4 py-3 bg-black/40 backdrop-blur-md border-t border-white/[0.06] relative z-10 shrink-0">
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => {
                        setIsAIPrompting(!isAIPrompting);
                        if (!isAIPrompting) inputRef.current?.focus();
                      }}
                      className={`p-2 rounded-full transition-colors ${
                        isAIPrompting ? "bg-[#25D366]/20 text-[#25D366]" : "hover:bg-white/5 text-white/30 hover:text-[#25D366]"
                      }`}
                      title="Ask AI to Reply"
                    >
                      <Sparkles size={20} />
                    </button>
                    <button className="p-2 rounded-full hover:bg-white/5 transition-colors text-white/30 hover:text-white/50">
                      <Smile size={20} />
                    </button>
                    <button className="p-2 rounded-full hover:bg-white/5 transition-colors text-white/30 hover:text-white/50">
                      <Paperclip size={20} />
                    </button>
                    <div className={`flex-1 flex items-center bg-white/[0.04] border ${isAIPrompting ? "border-[#25D366]/50 shadow-[0_0_10px_rgba(37,211,102,0.1)]" : "border-white/[0.08]"} rounded-2xl px-4 py-2.5 transition-all`}>
                      {isAIPrompting && (
                        <span className="text-[#25D366] text-[13px] font-medium mr-2 whitespace-nowrap">
                          ✨ AI Reply:
                        </span>
                      )}
                      <input
                        ref={inputRef}
                        type="text"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={isAIPrompting ? "e.g. tell them I'll call them back later..." : "Type a message…"}
                        className="flex-1 bg-transparent border-none outline-none text-[13.5px] text-white/90 placeholder-white/25"
                      />
                    </div>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={handleSend}
                      disabled={!inputText.trim() || isSending}
                      className={`p-2.5 rounded-full transition-all duration-200 ${
                        inputText.trim()
                          ? isAIPrompting
                            ? "bg-gradient-to-r from-[#25D366] to-[#128C7E] text-white shadow-lg shadow-[#25D366]/20"
                            : "bg-[#25D366] text-black shadow-lg shadow-[#25D366]/20 hover:bg-[#2be871]"
                          : "bg-white/5 text-white/20 cursor-not-allowed"
                      }`}
                    >
                      {isSending ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : (
                        <Send size={18} />
                      )}
                    </motion.button>
                  </div>
                </div>
              </>
            ) : (
              /* ── Empty state ── */
              <div className="flex-1 flex flex-col items-center justify-center relative z-10">
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex flex-col items-center gap-5 text-center"
                >
                  <div className="w-28 h-28 rounded-3xl bg-gradient-to-br from-[#25D366]/10 to-transparent border border-[#25D366]/10 flex items-center justify-center">
                    <MessageSquare
                      size={44}
                      className="text-[#25D366]/40"
                    />
                  </div>
                  <div>
                    <h3 className="text-white/60 text-lg font-semibold mb-1">
                      WhatsApp for AuraOS
                    </h3>
                    <p className="text-white/25 text-sm max-w-xs leading-relaxed">
                      Select a conversation from the left panel to start
                      messaging. Your chats are end-to-end encrypted.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-white/15 text-xs mt-4">
                    <Wifi size={12} />
                    <span>Connected and ready</span>
                  </div>
                </motion.div>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}
