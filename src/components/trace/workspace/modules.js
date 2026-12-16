import {
  ArrowLeftRight, Clock, Coins, FileText, FolderOpen, LayoutDashboard,
  Share2, ShieldAlert, TrendingUp, Waypoints,
} from 'lucide-react';

// The workspace modules. Each one renders the report sections it already owns,
// so nothing analytical is reimplemented here.
export const MODULES = [
  { id: 'overview', label: 'Overview', sections: ['summary'], Icon: LayoutDashboard },
  { id: 'network', label: 'Network', sections: ['counterparties'], Icon: Share2 },
  { id: 'money', label: 'Money Flow', sections: ['value', 'priced'], Icon: TrendingUp },
  { id: 'transactions', label: 'Transactions', sections: ['transfers'], Icon: ArrowLeftRight },
  { id: 'timeline', label: 'Timeline', sections: ['timeline', 'history'], Icon: Clock },
  { id: 'assets', label: 'Assets', sections: ['holdings'], Icon: Coins },
  { id: 'crosschain', label: 'Cross-chain', sections: ['bridges'], Icon: Waypoints },
  { id: 'signals', label: 'Signals', sections: ['signals'], Icon: ShieldAlert },
  { id: 'case', label: 'Case Files', sections: ['case'], Icon: FolderOpen },
  { id: 'reports', label: 'Reports', sections: ['report'], Icon: FileText },
];

export const moduleById = id => MODULES.find(item => item.id === id) ?? MODULES[0];

// Which module holds a report section. TRACE asks for a section by name; the
// workspace turns that into the module that is actually mounted.
export const moduleForSection = section => MODULES.find(item => item.sections.includes(section)) ?? null;