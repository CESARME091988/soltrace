export const cases = [
  {
    id: '001',
    name: 'Binance breach',
    to: '/case-file/binance',
    meta: '29 Oct 2026',
    chapters: [
      ['timeline', 'Timeline'],
      ['network', 'Chains'],
      ['wallet', 'Solana transfer network'],
      ['status', 'Recovery status'],
      ['investigate', 'Inspect a wallet'],
    ],
  },
  {
    id: '002',
    name: 'WLFI on Solana',
    to: '/wlfi',
    meta: '1 Sep 2025',
    chapters: [
      ['object', 'Solana mint'],
      ['markets', 'Markets'],
      ['timeline', 'Timeline'],
      ['status', 'Open trace'],
    ],
  },
];

export const knowledgeChapters = [
  ['', 'Bitcoin'],
  ['ethereum', 'Ethereum'],
  ['solana', 'Solana'],
  ['stablecoins', 'Stablecoins'],
  ['networks', 'Cross-chain'],
];

export const workspaceLinks = [
  { to: '/trace', label: 'Wallet tracer', icon: 'wallet' },
  { to: '/shared-investigations', label: 'Shared with me', icon: 'users' },
  { to: '/avatar', label: 'Investigator avatar', icon: 'user' },
];

const titles = {
  '/': 'Workspace',
  '/case-file/binance': 'Case file 001 · Binance breach',
  '/wlfi': 'Case file 002 · WLFI on Solana',
  '/trace': 'Wallet tracer',
  '/knowledge': 'Knowledge',
  '/avatar': 'Investigator avatar',
  '/shared-investigations': 'Shared investigations',
  '/payments': 'Access',
  '/roadmap': 'SolTrace Coin roadmap',
  '/showcase': 'Showcase',
};

export function activeCase(pathname) {
  return cases.find(item => item.to === pathname) ?? null;
}

export function pageTitle(pathname) {
  if (titles[pathname]) return titles[pathname];
  if (pathname.startsWith('/knowledge/')) return `Knowledge · ${pathname.split('/').pop()}`;
  if (pathname.startsWith('/shared/')) return 'Shared report';
  if (pathname.startsWith('/trace/')) return 'Saved investigation';
  if (pathname.startsWith('/shared-investigations/')) return 'Shared investigation';
  return 'Workspace';
}

export function pageCrumbs(pathname) {
  const title = pageTitle(pathname);
  if (pathname === '/' || pathname === '/knowledge') return [{ label: title }];
  if (pathname.startsWith('/case-file') || pathname === '/wlfi') return [{ label: 'Case files', to: '/' }, { label: title }];
  if (pathname.startsWith('/knowledge')) return [{ label: 'Knowledge', to: '/knowledge' }, { label: title }];
  if (pathname.startsWith('/trace') || pathname.startsWith('/shared')) return [{ label: 'Investigate', to: '/trace' }, { label: title }];
  return [{ label: 'Workspace', to: '/' }, { label: title }];
}