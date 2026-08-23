// ================================================
// AURA OS — Telegram Gateway Integration Mock Data
// ================================================

export const MOCK_GATEWAY_USER = {
  username: 'JainilChauhan',
  displayName: 'Jainil Chauhan',
  telegramId: '12345678',
  isVerified: true,
  lastActive: new Date(Date.now() - 1000 * 60 * 2).toISOString(),
  session: 'active',
};

export const MOCK_GATEWAY_HEALTH = {
  status: 'online',
  latency: 32,
  uptime: 99.97,
  botStatus: 'online',
  webhookActive: true,
  encryption: 'AES-256',
  gatewayVersion: 'v2.1.0',
  lastSync: new Date(Date.now() - 1000 * 30).toISOString(),
};

export const MOCK_TIMELINE_EVENTS = [
  {
    id: 'evt-1',
    type: 'INCOMING_COMMAND',
    title: 'Incoming Command',
    subtitle: 'Create repository "Aura-Test"',
    timestamp: '2 min ago',
    color: '#00e5ff',
    icon: 'ArrowDownLeft',
  },
  {
    id: 'evt-2',
    type: 'AUTHENTICATION',
    title: 'Verified Successfully',
    subtitle: 'Identity confirmed via Bot API',
    timestamp: '2 min ago',
    color: '#00e676',
    icon: 'ShieldCheck',
  },
  {
    id: 'evt-3',
    type: 'PROCESSING',
    title: 'Queued for Processing',
    subtitle: 'GitHub Agent assigned',
    timestamp: '2 min ago',
    color: '#b388ff',
    icon: 'Layers',
  },
  {
    id: 'evt-4',
    type: 'EXECUTION',
    title: 'Executing Operation',
    subtitle: 'Repository created via GitHub API',
    timestamp: '1 min ago',
    color: '#ffd166',
    icon: 'Zap',
  },
  {
    id: 'evt-5',
    type: 'NOTIFICATION',
    title: 'Notification Sent',
    subtitle: 'Result delivered to Telegram',
    timestamp: '1 min ago',
    color: '#00e5ff',
    icon: 'Send',
  },
  {
    id: 'evt-6',
    type: 'DELIVERED',
    title: 'Delivered',
    subtitle: 'User received confirmation',
    timestamp: '1 min ago',
    color: '#00e676',
    icon: 'CheckCircle',
  },
];

export const MOCK_NOTIFICATION_PREVIEW = {
  sender: 'Aura OS',
  time: '2m ago',
  title: 'Repository Created',
  body: '✅ Repository "Aura-Test" has been successfully created on GitHub with default branch main and README.md initialized.',
  status: 'delivered',
  link: 'https://github.com/JainilChauhan/Aura-Test',
};

export const MOCK_LIVE_ACTIVITY = {
  taskName: 'Repository Creation',
  taskDescription: 'Creating Aura-Test on GitHub via Telegram command',
  progress: 78,
  steps: [
    { label: 'Command received', status: 'done' },
    { label: 'Processing', status: 'done' },
    { label: 'Executing', status: 'active' },
    { label: 'Sending notification', status: 'pending' },
    { label: 'Delivered', status: 'pending' },
  ],
};

export const MOCK_NOTIFICATION_QUEUE = [
  {
    id: 'notif-1',
    title: 'README Generated',
    status: 'delivered',
    timestamp: '5 min ago',
  },
  {
    id: 'notif-2',
    title: 'Repository Created',
    status: 'delivered',
    timestamp: '2 min ago',
  },
  {
    id: 'notif-3',
    title: 'Workflow Complete',
    status: 'pending',
    timestamp: '30s ago',
  },
  {
    id: 'notif-4',
    title: 'Security Alert',
    status: 'delivered',
    timestamp: '45 min ago',
  },
];

export const SPINE_NODES = [
  { id: 'device-in', label: 'Your Device', sublabel: 'Connected', accent: '#06B6D4' },
  { id: 'telegram-bot', label: 'Telegram Bot', sublabel: 'Gateway Online', accent: '#06B6D4' },
  { id: 'aura-core', label: 'Aura Core', sublabel: 'AI Processing', accent: '#22C55E', isCore: true },
  { id: 'execution', label: 'Execution', sublabel: 'GitHub / Terminal', accent: '#8B5CF6' },
  { id: 'notification', label: 'Notification', sublabel: 'Outbound', accent: '#06B6D4' },
  { id: 'device-out', label: 'Your Device', sublabel: 'Delivered', accent: '#22C55E' },
];

export const QUICK_ACTIONS = [
  {
    icon: 'Bell',
    color: '#00e676',
    title: 'Notify me',
    sub: 'when build finishes',
  },
  {
    icon: 'FileText',
    color: '#00e5ff',
    title: 'Send report',
    sub: 'deployment status',
  },
  {
    icon: 'Terminal',
    color: '#b388ff',
    title: 'Send logs',
    sub: 'latest output',
  },
  {
    icon: 'RefreshCw',
    color: '#ffd166',
    title: 'Restart bot',
    sub: 'Telegram service',
  },
  {
    icon: 'Activity',
    color: '#00e676',
    title: 'Check status',
    sub: 'Telegram health',
  },
  {
    icon: 'ExternalLink',
    color: '#00e5ff',
    title: 'Open chat',
    sub: 'Telegram app',
  },
];
