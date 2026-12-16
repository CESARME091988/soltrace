import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronUp, Download, Maximize2, Network, Pause, Play, Square } from 'lucide-react';
import { moduleById, moduleForSection } from '@/components/trace/workspace/modules';
import WorkspaceSidebar from '@/components/trace/workspace/WorkspaceSidebar';
import KpiStrip from '@/components/trace/workspace/KpiStrip';
import TraceIntelligencePanel from '@/components/trace/workspace/TraceIntelligencePanel';
import TraceReport from '@/components/trace/TraceReport';
import ShareReport from '@/components/share/ShareReport';
import InvestigationNav from '@/components/trace/InvestigationNav';
import Address from '@/components/Address';
import { sameContext } from '@/lib/workspace-state';
import '@/components/trace/workspace/workspace.css';

// The investigation workstation: one viewport, a module rail, the analytical
// centre and TRACE beside it. The document view is the same report instance, so
// switching between them keeps every selection and every loaded figure.
//
// The workspace is never unmounted. It is mounted beside the environment inside
// the run's stage, so returning to the visualization and coming back changes
// nothing here.
export default function InvestigationWorkspace({
  view, name, metrics, capture, checkpoint, busy, wait, canResume, priced, onPriced,
  reportProps, initialDocument = false, focusModule = null,
  onPause, onResume, onStop, onReturnToVisualization, onStartAnother,
}) {
  const [moduleId, setModuleId] = useState('network');
  const [showDocument, setShowDocument] = useState(initialDocument);
  const [collapsed, setCollapsed] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [context, setContext] = useState(null);
  const [selection, setSelection] = useState(null);
  const [live, setLive] = useState(null);
  const shell = useRef(null);

  // The report republishes on every render; only a real evidence change is
  // stored, so listening can never re-trigger it.
  const publishContext = useCallback(next => setContext(previous => (sameContext(previous, next) ? previous : next)), []);
  const publishSelection = useCallback(next => setSelection(previous => (sameContext(previous, next) ? previous : next)), []);
  const publishLive = useCallback(next => setLive(previous => (sameContext(previous, next) ? previous : next)), []);

  // Below the wide layout TRACE starts collapsed, so the network is visible the
  // moment the investigation opens and no drawer has to be closed first.
  useEffect(() => {
    if (window.matchMedia('(max-width: 1240px)').matches) setPanelOpen(false);
  }, []);

  // A contextual action on the completed environment names the module it wants.
  // It arrives as a prop because the workspace may mount on the same click.
  useEffect(() => {
    if (!focusModule) return;
    setShowDocument(false);
    setModuleId(moduleById(focusModule).id);
  }, [focusModule]);

  // TRACE asks for a report section; the workspace opens the module that holds
  // it instead of scrolling to a section that is not mounted. The completed
  // environment asks for a module by name.
  useEffect(() => {
    const onOpen = event => {
      const target = event.detail?.module ? moduleById(event.detail.module) : moduleForSection(event.detail?.section);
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
  // The one line the collapsed TRACE bar keeps in view.
  const peek = live?.stats ?? `${metrics.pages} ${metrics.pages === 1 ? 'page' : 'pages'} · ${metrics.counterparties} ${metrics.counterparties === 1 ? 'counterparty' : 'counterparties'}`;

  function open(target) {
    if (target === 'document') { setShowDocument(true); return; }
    setShowDocument(false);
    setModuleId(target);
  }

  function toggleFullscreen() {
    if (window.document.fullscreenElement) window.document.exitFullscreen?.();
    else shell.current?.requestFullscreen?.();
  }

  return <section className="ws-inv" ref={shell} data-panel={panelOpen || undefined} aria-label="Investigation workspace">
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
        <details className="ws-bar-more">
          <summary aria-label="More investigation links">More</summary>
          <InvestigationNav className="ws-bar-more-list"/>
        </details>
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
          onPriced={onPriced}
          onLive={publishLive}
        />
      </div>
      <TraceIntelligencePanel metrics={shown} selected={selection} context={context} live={live} moduleId={moduleId}
        peek={peek} expanded={panelOpen} onModule={open} onCollapse={() => setPanelOpen(false)} onExpand={() => setPanelOpen(true)}/>
      {!panelOpen && <button type="button" className="ws-panel-open" onClick={() => setPanelOpen(true)} aria-label="Open TRACE intelligence" title="Open TRACE intelligence">
        <ChevronUp size={15} aria-hidden="true"/><span>TRACE</span>
      </button>}
    </div>
  </section>;
}