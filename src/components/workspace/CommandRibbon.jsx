import { Link, useRouterState } from '@tanstack/react-router';
import { Activity, Box, Download, GitFork, PanelRight, RotateCcw, Scan, Share2 } from 'lucide-react';
import AddressSearch, { addressSearchId } from '@/components/workspace/AddressSearch';

const groups = [
  ['View', [['Fit view', Scan, 'Fit'], ['Reset', RotateCcw], ['3D', Box], ['Flow', GitFork], ['Evidence', PanelRight]]],
  ['Output', [['Share', Share2], ['Export', Download]]],
];
const tabs = [['Workspace','/'],['Investigate','/trace'],['Knowledge','/knowledge'],['Review','/shared-investigations']];

export default function CommandRibbon({tools}){
 const path=useRouterState({select:s=>s.location.pathname.replace(/\/$/,'')||'/'});
 return <>
  <div className="ws-menubar">
    <Link to="/" className="ws-brand"><Activity/>SolTrace</Link>
    {path !== '/trace' && <AddressSearch/>}
    <nav className="ws-tabs" aria-label="Workspace sections">{tabs.map(([name,to])=><Link key={name} to={to} className="ws-tab" aria-current={(to==='/'?path==='/':path.startsWith(to))?'page':undefined}>{name}</Link>)}</nav>
    <div className="ws-menubar-end"><span>Solana mainnet</span><span>Free access</span>{path !== '/trace' && <button type="submit" form={addressSearchId} className="ws-btn ws-btn-primary">Trace wallet</button>}</div>
  </div>
  <div className="ws-ribbon" role="toolbar" aria-label="Investigation commands">{groups.map(([group,items])=><div key={group} className="ws-group"><div className="ws-group-items">{items.map(([name,Icon,label])=><button key={name} type="button" className="ws-cmd" disabled={tools.caps[name]===false} onClick={()=>tools.run(name)} aria-pressed={tools.last===name} title={tools.caps[name]===false?`${label??name} is unavailable in this view`:(label??name)}><Icon size={18}/><span>{label??name}</span></button>)}</div><span className="ws-group-label">{group}</span></div>)}</div>
 </>;
}