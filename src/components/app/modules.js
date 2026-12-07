import {
  Radar, FolderSearch, Fingerprint, Network, Globe2, BookOpen,
  MessagesSquare, Coins, UserRound, Milestone, ShieldCheck, Settings2, ShieldEllipsis,
  CandlestickChart,
} from 'lucide-react';

export const accents = {
  emerald: { from: '#1BF3C0', to: '#0E9F87', glow: 'rgba(20,232,181,0.55)', ink: '#04140F' },
  indigo: { from: '#8CA3FF', to: '#4358D8', glow: 'rgba(109,139,255,0.5)', ink: '#060B24' },
  amber: { from: '#F8C763', to: '#C98A12', glow: 'rgba(245,185,66,0.5)', ink: '#1A1204' },
  violet: { from: '#B27BFF', to: '#6B2BD6', glow: 'rgba(153,69,255,0.55)', ink: '#0E0418' },
  cyan: { from: '#6FD6FB', to: '#1387C4', glow: 'rgba(56,189,248,0.5)', ink: '#04121B' },
  teal: { from: '#4BE6D1', to: '#0F9E8C', glow: 'rgba(45,212,191,0.5)', ink: '#04140F' },
  magenta: { from: '#FA97C7', to: '#BE2E7C', glow: 'rgba(244,114,182,0.5)', ink: '#1A0512' },
  steel: { from: '#9CBCE2', to: '#45658F', glow: 'rgba(125,162,206,0.5)', ink: '#060C15' },
  gold: { from: '#F8C763', to: '#B07C0C', glow: 'rgba(245,185,66,0.45)', ink: '#1A1204' },
  slate: { from: '#B4C1D2', to: '#5A6B84', glow: 'rgba(148,163,184,0.4)', ink: '#0A0F17' },
};

/**
 * One source of truth for the application launcher, the module switcher,
 * contextual module navigation and the command palette.
 */
export const modules = [
  {
    id: 'investigate',
    name: 'Investigate',
    description: 'Start and manage a wallet investigation',
    to: '/trace',
    icon: Radar,
    accent: 'emerald',
    match: ['/trace'],
    nav: [
      { label: 'New investigation', to: '/trace' },
      { label: 'Saved investigations', to: '/investigations' },
      { label: 'Intelligence', to: '/intelligence' },
    ],
  },
  {
    id: 'investigations',
    name: 'My Investigations',
    description: 'Saved cases, links and publications',
    to: '/investigations',
    icon: FolderSearch,
    accent: 'indigo',
    auth: true,
    match: ['/investigations'],
    nav: [
      { label: 'Saved investigations', to: '/investigations' },
      { label: 'New investigation', to: '/trace' },
    ],
  },
  {
    id: 'case-files',
    name: 'Case Files',
    description: 'Annotated investigative dossiers',
    to: '/case-files',
    icon: Fingerprint,
    accent: 'amber',
    match: ['/case-files', '/case-file', '/wlfi'],
    nav: [
      { label: 'Case directory', to: '/case-files' },
      { label: 'Case 001 · Binance', to: '/case-file/binance' },
      { label: 'Case 002 · WLFI', to: '/wlfi' },
    ],
  },
  {
    id: 'intelligence',
    name: 'Intelligence',
    description: 'Analytics on a selected investigation',
    to: '/intelligence',
    icon: Network,
    accent: 'violet',
    auth: true,
    match: ['/intelligence'],
    nav: [
      { label: 'Overview', to: '/intelligence' },
      { label: 'Saved investigations', to: '/investigations' },
    ],
  },
  {
    id: 'discover',
    name: 'Discover',
    description: 'Published and shared investigations',
    to: '/shared-investigations',
    icon: Globe2,
    accent: 'cyan',
    auth: true,
    match: ['/shared-investigations', '/shared'],
    nav: [
      { label: 'Published investigations', to: '/shared-investigations' },
      { label: 'My investigations', to: '/investigations' },
    ],
  },
  {
    id: 'knowledge',
    name: 'Knowledge',
    description: 'Interactive blockchain fundamentals',
    to: '/knowledge',
    icon: BookOpen,
    accent: 'teal',
    match: ['/knowledge'],
    nav: [
      { label: 'Overview', to: '/knowledge' },
      { label: 'Bitcoin', to: '/knowledge' },
      { label: 'Ethereum', to: '/knowledge/ethereum' },
      { label: 'Solana', to: '/knowledge/solana' },
      { label: 'Stablecoins', to: '/knowledge/stablecoins' },
      { label: 'Cross-chain', to: '/knowledge/networks' },
    ],
  },
  {
    id: 'community',
    name: 'Community',
    description: 'Questions, feedback and announcements',
    to: '/community',
    icon: MessagesSquare,
    accent: 'magenta',
    match: ['/community'],
    nav: [],
  },
  {
    id: 'trading',
    name: 'SolTrace Trading View',
    description: 'Live market charts and exchange data',
    to: '/trading-view',
    icon: CandlestickChart,
    accent: 'gold',
    match: ['/trading-view'],
    nav: [
      { label: 'DEXTools', to: '/trading-view' },
    ],
  },
  {
    id: 'token',
    name: '$TRACE Token',
    description: 'Token overview, chart and links',
    to: '/token',
    icon: Coins,
    accent: 'emerald',
    match: ['/token'],
    nav: [
      { label: 'Overview', to: '/token' },
      { label: 'Live chart', to: '/token', hash: 'chart' },
      { label: 'Contract', to: '/token', hash: 'contract' },
      { label: 'Roadmap', to: '/roadmap' },
    ],
  },
  {
    id: 'profile',
    name: 'My Profile',
    description: 'Investigator identity and alias',
    to: '/avatar',
    icon: UserRound,
    accent: 'steel',
    auth: true,
    match: ['/avatar'],
    nav: [
      { label: 'Investigator identity', to: '/avatar' },
      { label: 'Settings', to: '/settings' },
    ],
  },
  {
    id: 'roadmap',
    name: 'Roadmap',
    description: 'What is live, next and planned',
    to: '/roadmap',
    icon: Milestone,
    accent: 'gold',
    match: ['/roadmap'],
    nav: [],
  },
  {
    id: 'access',
    name: 'Access',
    description: 'Free access and payment history',
    to: '/payments',
    icon: ShieldCheck,
    accent: 'teal',
    match: ['/payments'],
    nav: [],
  },
  {
    id: 'settings',
    name: 'Settings',
    description: 'Account and workspace preferences',
    to: '/settings',
    icon: Settings2,
    accent: 'slate',
    auth: true,
    match: ['/settings'],
    nav: [
      { label: 'Settings', to: '/settings' },
      { label: 'Profile', to: '/avatar' },
    ],
  },
  {
    id: 'administration',
    name: 'Administration',
    description: 'Staff showcase and tier testing',
    to: '/showcase',
    icon: ShieldEllipsis,
    accent: 'violet',
    auth: true,
    staff: true,
    match: ['/showcase'],
    nav: [],
  },
];

export function moduleForPath(pathname) {
  const path = pathname.replace(/\/$/, '') || '/';
  return modules.find(module => module.match.some(prefix => path === prefix || path.startsWith(`${prefix}/`))) ?? null;
}

export function visibleModules(user) {
  const staff = user?.role === 'admin' && user?.collaborator_role === 'editor';
  return modules.filter(module => !module.staff || staff);
}