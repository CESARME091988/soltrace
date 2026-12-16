import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Maximize2, Minimize2, Network, Pause, Play, Square } from 'lucide-react';
import useAvailableHeight from '@/hooks/useAvailableHeight';
import { moduleById, moduleForSection } from '@/components/trace/workspace/modules';
import WorkspaceSidebar from '@/components/trace/workspace/WorkspaceSidebar';
import KpiStrip from '@/components/trace/workspace/KpiStrip';
import TraceIntelligencePanel from '@/components/trace/workspace/TraceIntelligencePanel';
import TraceReport from '@/components/trace/TraceReport';
import ShareReport from '@/components/share/ShareReport';
import Address from '@/components/Address';
import { sameContext } from '@/lib/workspace-state';
import '@/components/trace/workspace/workspace.css';

// The investigation workstation: one viewport, a module rail, the analytical
// centre and TRACE beside it. The document view is the same report instance, so
// switching between them keeps every selection and every loaded figure.
export default function InvestigationWorkspace({
  view, name, metrics, capture, checkpoint, busy, wait, canResume,
  reportProps, initialDocument = false,
  onPause, onResume, onStop, onReturnToVisualization, onStartAnother,
}) {
  const shell = useRef(null);
  useAvailableHeight(shell);
  const [moduleId, setModuleId] = useState('network');
  const [showDocument, setShowDocument] = useState(initialDocument);
  const [collapsed, setCollapsed] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [context, setContext] = useState(null);
  const [selection, setSelection] = useState(null);
  const [priced, setPriced] = useState(null);
  const [live, setLive] = useState(null);

  // The report republishes on every render; only a real evidence change is
  // stored, so listening can never re-trigger it.
  const publishContext = useCallback(next => setContext(previous => (sameContext(previous, next) ? previous : next)), []);
  const publishSelection = useCallback(next => setSelection(previous => (sameContext(previous, next) ? previous : next)), []);
  const publishPriced = useCallback(next => setPriced(previous => (sameContext(previous, next) ? previous : next)), []);
  const publishLive = useCallback(next => setLive(previous => (sameContext(previous, next) ? previous : next)), []);

  // TRACE asks for a report section; the workspace opens the module that holds
  // it instead of scrolling to a section that is not mounted.
  useEffect(() => {
    const onOpen = event => {
      const target = moduleForSection(event.detail?.section);
      if (!target) return;
      setShowDocument(false);
      setModuleId(target.id);
    };
    window.addEventListener('soltrace:open-module', onOpen);
    return () => window.removeEventListener('soltrace:open-module', onOpen);
  }, []);

  const module = moduleById(moduleId);
  // Bridge figures from the report carry the enrichment it resolved; the run's
  // own metrics stand in until the report has published them.
  const shown = context?.bridges
    ? { ...metrics, bridgeTransfers: context.bridges.detected, bridgeResolved: context.bridges.resolved, bridgeUnresolved: context.bridges.unresolved }
    : metrics;
  const canResumeCapture = !busy && (view.remaining > 0) && !view.stopped;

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
        <span className="ws-bar-pill" data-state={capture.state}>{capture.label}</span>
        <span className="ws-bar-checkpoint" data-state={checkpoint.state}>{checkpoint.text}</span>
      </div>
      <div className="ws-bar-actions">
        {onPause && busy && <button type="button" onClick={onPause}><Pause size={14} aria-hidden="true"/><span>Pause</span></button>}
        {onResume && canResumeCapture && <button type="button" className="action" disabled={wait || !canResume} onClick={onResume}><Play size={14} aria-hidden="true"/><span>{wait ? 'Waiting…' : 'Resume'}</span></button>}
        {onStop && (busy || canResumeCapture) && <button type="button" onClick={onStop}><Square size={13} aria-hidden="true"/><span>Stop</span></button>}
        <button type="button" onClick={onReturnToVisualization} title="Return to the live visualization"><Network size={15} aria-hidden="true"/><span>Visualization</span></button>
        <ShareReport key={view.root} view={view} tier={reportProps.tier} investigationId={reportProps.investigationId} busy={busy}/>
        <button type="button" onClick={() => open('reports')} title="Export this investigation"><Download size={15} aria-hidden="true"/><span>Export</span></button>
        <button type="button" onClick={toggleFullscreen} title="Fullscreen workspace"><Maximize2 size={15} aria-hidden="true"/><span>Fullscreen</span></button>
        <button type="button" onClick={() => setShowDocument(value => !value)} aria-pressed={showDocument}>{showDocument ? 'Return to network' : 'Full report'}</button>
      </div>
    </header>

    <KpiStrip metrics={shown} priced={priced}/>

    <div className="ws-main">
      <WorkspaceSidebar active={moduleId} onSelect={open} collapsed={collapsed} onToggle={() => setCollapsed(value => !value)} onStartAnother={onStartAnother}/>
      <div className={`ws-center${showDocument ? ' ws-center--doc' : ''}`}>
        <TraceReport
          {...reportProps}
          modules={showDocument ? null : module.sections}
          onGuideContext={publishContext}
          onSelection={publishSelection}
          onPriced={publishPriced}
          onLive={publishLive}
        />
      </div>
      {panelOpen
        ? <TraceIntelligencePanel metrics={shown} selected={selection} context={context} live={live} moduleId={moduleId} onModule={open} onCollapse={() => setPanelOpen(false)}/>
        : <button type="button" className="ws-panel-open" onClick={() => setPanelOpen(true)} aria-label="Open TRACE panel"><Minimize2 size={15} aria-hidden="true"/></button>}
    </div>
  </section>;
}