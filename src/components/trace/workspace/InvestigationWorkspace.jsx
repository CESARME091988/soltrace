import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Maximize2, Network, Pause, Play, Ruler, Square } from 'lucide-react';
import { moduleById, moduleForSection } from '@/components/trace/workspace/modules';
import WorkspaceSidebar from '@/components/trace/workspace/WorkspaceSidebar';
import KpiStrip from '@/components/trace/workspace/KpiStrip';
import TraceIntelligencePanel from '@/components/trace/workspace/TraceIntelligencePanel';
import TraceReport from '@/components/trace/TraceReport';
import ShareReport from '@/components/share/ShareReport';
import InvestigationNav from '@/components/trace/InvestigationNav';
import LayoutDiagnostics from '@/components/trace/workspace/LayoutDiagnostics';
import Address from '@/components/Address';
import { sameContext } from '@/lib/workspace-state';
import { traceDepthLabel } from '@/lib/trace-model';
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
  reportProps, initialDocument = false, focusModule = null, documentRequest = 0, readOnly = false,
  onPause, onResume, onStop, onReturnToVisualization, onStartAnother,
}) {
  const [moduleId, setModuleId] = useState('network');
  const [showDocument, setShowDocument] = useState(initialDocument);
  const [collapsed, setCollapsed] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [diagnostics, setDiagnostics] = useState(false);
  const [context, setContext] = useState(null);
  const [selection, setSelection] = useState(null);
  // Live narration only feeds the collapsed peek row; the panel itself reads the
  // evidence it is given.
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

  // A published run asks for the printable report from its environment, which
  // may already have this workspace mounted.
  useEffect(() => {
    if (documentRequest > 0) setShowDocument(true);
  }, [documentRequest]);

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
  // own metrics stand in until the report has published them. Depth is read from
  // the investigation itself, so the details never invent one.
  const shown = {
    ...metrics,
    depthLabel: view?.depth ? traceDepthLabel(view.depth) : null,
    ...(context?.bridges
      ? { bridgeTransfers: context.bridges.detected, bridgeResolved: context.bridges.resolved, bridgeUnresolved: context.bridges.unresolved }
      : {}),
  };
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
        <h2 className="ws-bar-name" title={name || 'Wallet investigation'}>{name || 'Wallet investigation'}</h2>
        <span className="ws-bar-wallet"><Address address={view.root} chain="Solana"/></span>
        <span className="ws-bar-network">Solana</span>
      </div>

      <div className="ws-bar-state">
        <span className="ws-bar-pill" data-state={capture.state}>{capture.label}</span>
        {onPause && busy && <button type="button" className="ws-bar-ctl" onClick={onPause} aria-label="Pause capture" title="Pause capture"><Pause size={13} aria-hidden="true"/></button>}
        {onResume && canResumeCapture && <button type="button" className="ws-bar-ctl" disabled={wait || !canResume} onClick={onResume} aria-label="Resume capture" title="Resume capture"><Play size={13} aria-hidden="true"/></button>}
        {onStop && (busy || canResumeCapture) && <button type="button" className="ws-bar-ctl" onClick={onStop} aria-label="Stop capture" title="Stop capture"><Square size={12} aria-hidden="true"/></button>}
        <span className="ws-bar-checkpoint" data-state={checkpoint.state} title={checkpoint.text}>{checkpoint.text}</span>
      </div>

      <div className="ws-bar-actions">
        <button type="button" onClick={onReturnToVisualization} title="Return to the live visualization"><Network size={15} aria-hidden="true"/><span>Visualization</span></button>
        {!readOnly && <ShareReport key={view.root} view={view} tier={reportProps.tier} investigationId={reportProps.investigationId} busy={busy}/>}
        <button type="button" onClick={() => open('reports')} title="Export this investigation"><Download size={15} aria-hidden="true"/><span>Export</span></button>
        <button type="button" aria-pressed={showDocument} onClick={() => setShowDocument(value => !value)} title="The printable full report"><span>{showDocument ? 'Return to network' : 'Full report'}</span></button>
        <button type="button" onClick={toggleFullscreen} title="Fullscreen workspace" aria-label="Fullscreen workspace"><Maximize2 size={15} aria-hidden="true"/></button>
        <details className="ws-bar-more">
          <summary aria-label="More investigation actions">More</summary>
          <div className="ws-bar-more-list">
            <InvestigationNav className="ws-bar-more-nav"/>
            {import.meta.env.DEV && <button type="button" onClick={() => setDiagnostics(value => !value)} aria-pressed={diagnostics}>
              <Ruler size={13} aria-hidden="true"/><span>Layout diagnostics</span>
            </button>}
          </div>
        </details>
      </div>
    </header>

    <KpiStrip metrics={shown} priced={priced} checkpoint={checkpoint}/>

    <div className="ws-main">
      <WorkspaceSidebar active={moduleId} onSelect={open} collapsed={collapsed} onToggle={() => setCollapsed(value => !value)} onStartAnother={onStartAnother}/>
      <div className="ws-center" data-module={showDocument ? 'document' : moduleId}>
        <TraceReport
          {...reportProps}
          modules={showDocument ? null : module.sections}
          onGuideContext={publishContext}
          onSelection={publishSelection}
          onPriced={onPriced}
          onLive={publishLive}
        />
      </div>
      <TraceIntelligencePanel metrics={shown} selected={selection} context={context} moduleId={moduleId}
        peek={peek} expanded={panelOpen} onModule={open} onCollapse={() => setPanelOpen(false)} onExpand={() => setPanelOpen(true)}/>
    </div>

    {diagnostics && <LayoutDiagnostics onClose={() => setDiagnostics(false)}/>}
  </section>;
}