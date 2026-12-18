import { useState } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { BookOpen, ChevronRight, Clock, FolderOpen, UserRound, Users, Wallet, X } from 'lucide-react';
import { cases, knowledgeChapters, workspaceLinks } from '@/components/workspace/tree-data';

const icons = { wallet: Wallet, users: Users, user: UserRound };

export default function InvestigationTree({ open, onClose }) {
  const pathname = useRouterState({ select: state => state.location.pathname.replace(/\/$/,'') || '/' });
  const hash = useRouterState({ select: state => state.location.hash?.replace(/^#/, '') });
  const [closed, setClosed] = useState(() => Object.fromEntries(cases.map(({ id }) => [id, true])));
  const toggle = id => setClosed(value => ({ ...value, [id]: !value[id] }));

  return <aside className="ws-tree" data-open={open} aria-label="Investigation tree">
    <div className="ws-tree-head">
      <span>Investigation tree</span>
      <button type="button" className="ws-icon-btn" aria-label="Hide investigation tree" onClick={onClose}>
        <X size={14} aria-hidden="true" />
      </button>
    </div>
    <div className="ws-tree-scroll">
      <h2><FolderOpen size={12} aria-hidden="true" /> Case files</h2>
      {cases.map(item => {
        const expanded = !closed[item.id];
        const active = pathname === item.to;
        return <div key={item.id}>
          <div className="ws-node-row">
            <button type="button" className="ws-disclose" data-open={expanded} aria-expanded={expanded} aria-label={`${expanded ? 'Collapse' : 'Expand'} case ${item.id}`} onClick={() => toggle(item.id)}>
              <ChevronRight size={12} aria-hidden="true" />
            </button>
            <Link to={item.to} className="ws-node" aria-current={active && !hash ? 'page' : undefined}>
              <FolderOpen size={13} aria-hidden="true" />
              <span className="ws-id">{item.id}</span>
              <span className="ws-node-label">{item.name}</span>
            </Link>
          </div>
          {expanded && <ul className="ws-children">
            {item.chapters.map(([chapterHash, label]) => <li key={chapterHash}>
              <Link to={item.to} hash={chapterHash} className="ws-child" aria-current={active && hash === chapterHash ? 'page' : undefined}>{label}</Link>
            </li>)}
          </ul>}
        </div>;
      })}

      <h2><BookOpen size={12} aria-hidden="true" /> Knowledge</h2>
      {knowledgeChapters.map(([chapter, label]) => <Link
        key={chapter || 'overview'}
        to={chapter ? `/knowledge/${chapter}` : '/knowledge'}
        className="ws-child"
        aria-current={(chapter ? pathname === `/knowledge/${chapter}` : pathname === '/knowledge') ? 'page' : undefined}
      >{label}</Link>)}

      <h2><Clock size={12} aria-hidden="true" /> Workspace</h2>
      {workspaceLinks.map(({ to, label, icon }) => {
        const Icon = icons[icon] ?? FolderOpen;
        return <Link key={to} to={to} className="ws-node" aria-current={pathname === to ? 'page' : undefined}>
          <Icon size={13} aria-hidden="true" />
          <span className="ws-node-label">{label}</span>
        </Link>;
      })}
      <Link className="ws-child" to="/" aria-current={pathname === '/' && !hash ? 'page' : undefined}>Workspace</Link>
      <Link className="ws-child" to="/roadmap" aria-current={pathname === '/roadmap' ? 'page' : undefined}>Roadmap</Link>
      <Link className="ws-child" to="/blog/follow-the-money" aria-current={pathname === '/blog/follow-the-money' ? 'page' : undefined}>Follow the Money</Link>
      <Link className="ws-child" to="/payments" aria-current={pathname === '/payments' ? 'page' : undefined}>Access</Link>
      <Link to="/trace" hash="investigation-history" className="ws-child" aria-current={pathname === '/trace' && hash === 'investigation-history' ? 'page' : undefined}>Saved investigations</Link>
    </div>
    <div className="ws-tree-foot">
      Solana mainnet<br />Case files · tracer · knowledge
    </div>
  </aside>;
}