import { Link, useRouterState } from '@tanstack/react-router';
import { Activity, BookOpen, ExternalLink, FolderOpen, Layers, ListTree, Network, PanelLeft, Share2, Users, Wallet } from 'lucide-react';
import AvatarNavLink from '@/components/avatar/AvatarNavLink';
import { activeCase, cases } from '@/components/workspace/tree-data';

const xProfile = 'https://x.com/SOLTRACEHQ';
const tabs = [
  { label: 'Workspace', to: '/', match: path => path === '/' || path.startsWith('/case-file') || path === '/wlfi' },
  { label: 'Investigate', to: '/trace', match: path => path.startsWith('/trace') || path.startsWith('/shared') },
  { label: 'Knowledge', to: '/knowledge', match: path => path.startsWith('/knowledge') },
];

function Group({ label, children }) {
  return <div className="ws-group">
    <div className="ws-group-items">{children}</div>
    <span className="ws-group-label">{label}</span>
  </div>;
}

function Cmd({ to, hash, href, icon: Icon, children, large, primary, active }) {
  const className = `ws-cmd${primary ? ' ws-cmd-primary' : large ? ' ws-cmd-lg' : ''}`;
  if (href) return <a href={href} target="_blank" rel="noreferrer" className={className}><Icon size={large || primary ? 20 : 14} aria-hidden="true" /><span>{children}</span></a>;
  return <Link to={to} hash={hash} className={className} aria-current={active ? 'page' : undefined}>
    <Icon size={large || primary ? 20 : 14} aria-hidden="true" /><span>{children}</span>
  </Link>;
}

export default function CommandRibbon({ onToggleTree }) {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const hash = useRouterState({ select: state => state.location.hash?.replace(/^#/, '') });
  const current = activeCase(pathname);
  const view = current
    ? current.chapters.slice(0, 4).map(([chapter, label]) => ({ to: current.to, hash: chapter, label, icon: Network, active: hash === chapter }))
    : pathname.startsWith('/knowledge')
      ? [{ to: '/knowledge', label: 'Overview', icon: BookOpen, active: pathname === '/knowledge' }]
      : [
        { to: '/', hash: 'case-file', label: 'Case file index', icon: Layers, active: pathname === '/' && (!hash || hash === 'case-file') },
        { to: '/', hash: 'roadmap', label: 'Roadmap', icon: ListTree, active: pathname === '/' && hash === 'roadmap' },
      ];

  return <>
    <div className="ws-menubar">
      <button type="button" className="ws-tree-toggle" aria-label="Show investigation tree" onClick={onToggleTree}>
        <PanelLeft size={15} aria-hidden="true" />
      </button>
      <Link to="/" className="ws-brand" aria-label="SolTrace workspace"><Activity aria-hidden="true" /><span>SolTrace</span></Link>
      <nav className="ws-tabs" aria-label="Workspace sections">
        {tabs.map(tab => <Link key={tab.label} to={tab.to} className="ws-tab" aria-current={tab.match(pathname) ? 'page' : undefined}>{tab.label}</Link>)}
      </nav>
      <div className="ws-menubar-end">
        <span className="ws-chip">SOLANA MAINNET</span>
        <a href={xProfile} target="_blank" rel="noreferrer" className="ws-icon-btn" aria-label="SolTrace on X"><ExternalLink size={14} aria-hidden="true" /></a>
        <AvatarNavLink current={pathname === '/avatar'} />
      </div>
    </div>

    <div className="ws-ribbon" role="toolbar" aria-label="Investigation commands">
      <Group label="Investigate">
        <Cmd to="/trace" icon={Wallet} primary active={pathname === '/trace'}>Trace wallet</Cmd>
        <div className="flex flex-col gap-0.5">
          <Cmd to="/trace" hash="investigation-history" icon={Layers} active={pathname === '/trace' && hash === 'investigation-history'}>Saved</Cmd>
          <Cmd to="/shared-investigations" icon={Share2} active={pathname === '/shared-investigations'}>Shared</Cmd>
        </div>
      </Group>
      <Group label="Case files">
        {cases.map(item => <Cmd key={item.id} to={item.to} icon={FolderOpen} active={pathname === item.to}>
          {item.id} {item.name.split(' ')[0]}
        </Cmd>)}
      </Group>
      <Group label={current ? `Case ${current.id} / views` : 'View'}>
        {view.map(item => <Cmd key={`${item.to}${item.hash ?? ''}`} to={item.to} hash={item.hash} icon={item.icon} active={item.active}>{item.label}</Cmd>)}
      </Group>
      <Group label="Reference">
        <Cmd to="/knowledge" icon={BookOpen} active={pathname.startsWith('/knowledge')}>Knowledge</Cmd>
        <Cmd href={xProfile} icon={ExternalLink}>@SOLTRACEHQ</Cmd>
      </Group>
      <Group label="People">
        <Cmd to="/shared-investigations" icon={Users} active={pathname === '/shared-investigations'}>Investigators</Cmd>
      </Group>
    </div>
  </>;
}