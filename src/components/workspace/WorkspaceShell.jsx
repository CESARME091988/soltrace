import { useEffect, useRef, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import CommandRibbon from '@/components/workspace/CommandRibbon';
import InvestigationTree from '@/components/workspace/InvestigationTree';
import ViewportBar from '@/components/workspace/ViewportBar';
import WorkspaceStatusBar from '@/components/workspace/WorkspaceStatusBar';
import {pageTitle,activeCase,knowledgeChapters} from '@/components/workspace/tree-data';
import useDocumentTools from '@/components/workspace/useDocumentTools';
import '@/components/workspace/workspace.css';
import '@/components/workspace/cad.css';
import '@/components/workspace/documents.css';
import '@/components/workspace/evidence.css';
import '@/components/workspace/graphics.css';
import '@/components/workspace/document.css';

export default function WorkspaceShell({ children }) {
  const pathname = useRouterState({ select: state => state.location.pathname.replace(/\/$/,'') || '/' });
  const hash = useRouterState({ select: state => state.location.hash });
  const [treeOpen, setTreeOpen] = useState(false);
  const viewport = useRef(null);

  const [collapsed,setCollapsed]=useState(false);
  const toggleTree=()=>window.matchMedia('(max-width:1180px)').matches?setTreeOpen(v=>!v):setCollapsed(v=>!v);
  const tools=useDocumentTools(viewport,pathname,toggleTree);
  const current=activeCase(pathname),topic=pathname.startsWith('/knowledge')&&knowledgeChapters.find(([key])=>key===(pathname.split('/')[2]||''));
  const title=current?.name||topic?.[1]||(pathname==='/'&&hash==='roadmap'?'Roadmap':pageTitle(pathname));
  const subtitle=current?`Case file ${current.id}`:topic?'Knowledge / Interactive model':pathname.startsWith('/trace')?'Solana mainnet':'Workspace';
  useEffect(() => { setTreeOpen(false); }, [pathname,hash]);

  useEffect(() => {
    const id = hash?.replace(/^#/, '');
    if (id && !activeCase(pathname)) {
      const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
      return () => cancelAnimationFrame(frame);
    }
    if (viewport.current) viewport.current.scrollTop = 0;
  }, [pathname, hash]);

  return <div className="ws cad" data-collapsed={collapsed}>
    <CommandRibbon tools={tools} />
    <div className="ws-body">
      <InvestigationTree open={treeOpen} onClose={toggleTree} />
      {treeOpen && <button type="button" className="ws-scrim" aria-label="Close investigation tree" onClick={() => setTreeOpen(false)} />}
      <section className="ws-main">
        <ViewportBar title={title} subtitle={subtitle} tools={tools} knowledge={pathname.startsWith('/knowledge')}/>
        <div className="ws-viewport" id="ws-viewport" ref={viewport} data-pan={tools.pan} onPointerDownCapture={tools.drag}><div className="cad-sheet" style={{zoom:tools.sheetZoom/100}}>{children}</div></div>
      </section>
    </div>
    <WorkspaceStatusBar title={title} tools={tools}/>
  </div>;
}