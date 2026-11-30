import { useRouterState } from '@tanstack/react-router';
import { Database, Layers, ShieldCheck } from 'lucide-react';
import { pageTitle } from '@/components/workspace/tree-data';

export default function WorkspaceStatusBar() {
  const pathname = useRouterState({ select: state => state.location.pathname });
  return <div className="ws-status" aria-label="Workspace status">
    <span><Database aria-hidden="true" /> Solana mainnet</span>
    <span className="opt"><ShieldCheck aria-hidden="true" /> Free access</span>
    <span className="opt">{pageTitle(pathname)}</span>
    <span className="end"><Layers aria-hidden="true" /> <b className="ws-status-strong">SolTrace</b> workspace</span>
  </div>;
}