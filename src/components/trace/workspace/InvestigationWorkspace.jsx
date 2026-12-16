import { useCallback, useRef, useState } from 'react';
import { Download, Maximize2, Minimize2 } from 'lucide-react';
import useAvailableHeight from '@/hooks/useAvailableHeight';
import { moduleById } from '@/components/trace/workspace/modules';
import WorkspaceSidebar from '@/components/trace/workspace/WorkspaceSidebar';
import KpiStrip from '@/components/trace/workspace/KpiStrip';
import TraceIntelligencePanel from '@/components/trace/workspace/TraceIntelligencePanel';
import TraceReport from '@/components/trace/TraceReport';
import ShareReport from '@/components/share/ShareReport';
import Address from '@/components/Address';
import '@/components/trace/workspace/workspace.css';

// The investigation workstation: one viewport, a module rail, the analytical
// centre and TRACE beside it. The document view is the same report instance, so
// switching between them keeps every selection and every loaded figure.
export default function InvestigationWorkspace({ view, name, metrics, presentation, busy, reportProps, initialDocument = false, onStartAnother }) {
  const shell = useRef(null);
  useAvailableHeight(shell);
  const [moduleId, setModuleId] = useState('network');
  const [showDocument, setShowDocument] = useState(initialDocument);
  const [collapsed, setCollapsed] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [context, setContext] = useState(null);
  const [selection, setSelection] = useState(null);
  const [priced, setPriced] = useState(null);

  // The report republishes its guide context and selection on every render; only
  // a real change is stored, so listening can never re-trigger it.
  const publishContext = useCallback(next => setContext(previous => (
    previous && next && previous.wallet === next.wallet && previous.pages === next.pages && previous.transactions === next.transactions
      ? previous : next
  )), []);
  const publishSelection = useCallback(next => setSelection(previous => (
    previous?.address === next?.address && previous?.in === next?.in && previous?.out === next?.out && previous?.label === next?.label
      ? previous : next
  )), []);
  const publishPriced = useCallback(next => setPriced(previous => (
    previous?.totalUsd === next?.totalUsd && previous?.pricedCount === next?.pricedCount && previous?.unpricedCount === next?.unpricedCount
      ? previous : next
  )), []);

  const module = moduleById(moduleId);
  const saved = view.pages ? `${view.pages} ${view.pages === 1 ? 'page' : 'pages'} saved` : 'No checkpoint yet';

  function open(target) {
    if (target === 'document') { setShowDocument(true); return; }
    setShowDocument(false);
    setModuleId(target);
  }

  function toggleFullscreen() {
    if (window.document.fullscreenElement) window.document.exitFullscreen?.();
    else shell.current?.requestFullscreen?.();
  }

  return <section className="ws" ref={shell} data-panel={panelOpen || undefined} aria-label="Investigation workspace">
    <header className="ws-bar">
      <div className="ws-bar-id">
        <p className="ws-bar-eyebrow">Investigation</p>
        <h2 className="ws-bar-name">{name || 'Wallet investigation'}</h2>
        <p className="ws-bar-wallet"><Address address={view.root} chain="Solana"/></p>
      </div>
      <div className="ws-bar-state">
        <span className="ws-bar-network">Solana</span>
        <span className="ws-bar-pill" data-state={busy ? 'live' : 'settled'}>{busy ? 'Capturing' : presentation === 'PAUSED' ? 'Paused' : 'Capture complete'}</span>
        <span className="ws-bar-checkpoint">{saved}</span>
      </div>
      <div className="ws-bar-actions">
        <ShareReport key={view.root} view={view} tier={reportProps.tier} investigationId={reportProps.investigationId} busy={busy}/>
        <button type="button" onClick={() => open('reports')} title="Export this investigation"><Download size={15} aria-hidden="true"/><span>Export</span></button>
        <button type="button" onClick={toggleFullscreen} title="Fullscreen workspace"><Maximize2 size={15} aria-hidden="true"/><span>Fullscreen</span></button>
        <button type="button" onClick={() => setShowDocument(value => !value)} aria-pressed={showDocument}>{showDocument ? 'Return to network' : 'Full report'}</button>
      </div>
    </header>

    <KpiStrip metrics={metrics} priced={priced ? { summary: priced } : null}/>

    <div className="ws-main">
      <WorkspaceSidebar active={moduleId} onSelect={open} collapsed={collapsed} onToggle={() => setCollapsed(value => !value)} onStartAnother={onStartAnother}/>
      <div className={`ws-center${showDocument ? ' ws-center--doc' : ''}`}>
        <TraceReport
          {...reportProps}
          modules={showDocument ? null : module.sections}
          onGuideContext={publishContext}
          onSelection={publishSelection}
          onPriced={publishPriced}
        />
      </div>
      {panelOpen
        ? <TraceIntelligencePanel metrics={metrics} selected={selection} context={context} live={null} onModule={open} onCollapse={() => setPanelOpen(false)}/>
        : <button type="button" className="ws-panel-open" onClick={() => setPanelOpen(true)} aria-label="Open TRACE panel"><Minimize2 size={15} aria-hidden="true"/></button>}
    </div>
  </section>;
}