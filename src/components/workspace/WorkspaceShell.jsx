import { useEffect, useRef, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import CommandRibbon from '@/components/workspace/CommandRibbon';
import InvestigationTree from '@/components/workspace/InvestigationTree';
import ViewportBar from '@/components/workspace/ViewportBar';
import WorkspaceStatusBar from '@/components/workspace/WorkspaceStatusBar';
import '@/components/workspace/workspace.css';

export default function WorkspaceShell({ children }) {
  const pathname = useRouterState({ select: state => state.location.pathname });
  const hash = useRouterState({ select: state => state.location.hash });
  const [treeOpen, setTreeOpen] = useState(false);
  const viewport = useRef(null);

  useEffect(() => { setTreeOpen(false); }, [pathname]);

  useEffect(() => {
    const id = hash?.replace(/^#/, '');
    if (id) {
      const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
      return () => cancelAnimationFrame(frame);
    }
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [pathname, hash]);

  return <div className="ws">
    <CommandRibbon onToggleTree={() => setTreeOpen(open => !open)} />
    <div className="ws-body">
      <InvestigationTree open={treeOpen} onClose={() => setTreeOpen(false)} />
      {treeOpen && <button type="button" className="ws-scrim" aria-label="Close investigation tree" onClick={() => setTreeOpen(false)} />}
      <section className="ws-main">
        <ViewportBar />
        <div className="ws-viewport" id="ws-viewport" ref={viewport}>{children}</div>
      </section>
    </div>
    <WorkspaceStatusBar />
  </div>;
}