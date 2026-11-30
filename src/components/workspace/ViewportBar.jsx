import { Link, useRouterState } from '@tanstack/react-router';
import { ChevronRight, Crosshair } from 'lucide-react';
import { pageCrumbs } from '@/components/workspace/tree-data';

export default function ViewportBar() {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const crumbs = pageCrumbs(pathname);
  return <div className="ws-viewbar">
    <div className="ws-crumbs">
      <Crosshair size={12} aria-hidden="true" />
      {crumbs.map((crumb, index) => <span key={`${crumb.label}-${index}`} className="flex items-center gap-1.5 min-w-0">
        {index > 0 && <ChevronRight className="sep" size={11} aria-hidden="true" />}
        {crumb.to ? <Link to={crumb.to}>{crumb.label}</Link> : <strong>{crumb.label}</strong>}
      </span>)}
    </div>
    <div className="ws-viewbar-tools">
      <span className="ws-chip">FREE ACCESS</span>
      <Link to="/trace" className="ws-btn ws-btn-primary">Trace wallet</Link>
    </div>
  </div>;
}