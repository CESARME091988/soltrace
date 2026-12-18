import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import EnterGrid from '@/components/trace/EnterGrid';
import ActiveInvestigation from '@/components/trace/ActiveInvestigation';
import InvestigationWorkspace from '@/components/trace/workspace/InvestigationWorkspace';
import { INTRO, introFor } from '@/lib/grid-lifecycle';
import { captureStatus, checkpointFor, initialStage, presentationFor, sameContext } from '@/lib/workspace-state';
import { traceMetrics } from '@/lib/trace-metrics';
import { buildNetworkGraph } from '@/lib/network-graph';
import { bridgeHops } from '@/lib/bridge-hops';
import { poisoning, withoutRows } from '@/lib/trace-insights';
import useAvailableHeight from '@/hooks/useAvailableHeight';
import useLabelBook from '@/hooks/useLabelBook';
import '@/components/trace/stage.css';

// The run owns two independent lifecycles: capture (the data) and presentation
// (where the reader is). Capture finishing never moves the reader out of the
// environment; only an explicit action does.
//
// Both presentations stay mounted inside one measured stage. Switching between
// the environment, the workspace and the full report only changes which layer
// takes input, so the report, its selections, its drafts and the entity's own
// animation are never rebuilt.
export default function TraceRun({ trace, tier, allowance, canResume, saved = false, fresh = false, investigationId, name, onTrace }) {
  const { view, busy, wait, pause, resume, stop } = trace;
  const navigate = useNavigate();
  // A new run starts in the capture environment even though its saved route also
  // reports saved=true; only a reopened investigation opens in the workspace.
  const [stage, setStage] = useState(() => initialStage({ fresh, saved }));
  // The workspace mounts the first time the reader opens it and is never
  // unmounted afterwards, so a run that stays in the environment starts no
  // report request it does not need.
  const [workspaceMounted, setWorkspaceMounted] = useState(stage !== 'capture');
  // A module the completed environment asked for, before the workspace existed.
  const [focusModule, setFocusModule] = useState(null);
  // Which introduction this run gets. A saved route is not the same thing as a
  // reopened investigation: only a run that has read no pages yet is new.
  const [intro] = useState(() => introFor({ fresh, pages: view?.pages ?? 0, busy }));
  const [gridMounted, setGridMounted] = useState(false);
  const [gridDone, setGridDone] = useState(intro !== INTRO.CINEMATIC);
  const [reconnect, setReconnect] = useState(intro === INTRO.RECONNECT);
  // Pricing is published by the report once, and read by both presentations, so
  // the environment and the strip can never disagree about it.
  const [priced, setPriced] = useState(null);
  // How many bridge destinations the report's lookup resolved. The results page
  // states the same count the case file does, never a zero of its own.
  const [destinations, setDestinations] = useState(null);
  const wasBusy = useRef(busy);
  const ref = useRef(null);
  const stageRef = useRef(null);
  useAvailableHeight(stageRef);
  // Recognised entity names for the environment's network. The panel and the
  // workspace resolve the same book, so a wallet reads the same everywhere.
  const { labelFor } = useLabelBook();

  const publishPriced = useCallback(next => setPriced(previous => (sameContext(previous, next) ? previous : next)), []);
  const publishDestinations = useCallback(next => setDestinations(previous => (sameContext(previous, next) ? previous : next)), []);

  // Once the workspace has been opened it stays mounted for the life of the run.
  useEffect(() => { if (stage !== 'capture') setWorkspaceMounted(true); }, [stage]);

  // A fresh run always gets its introduction. The sequence runs on its own clock,
  // so retrieval finishing first neither shortens it nor blocks the results.
  useEffect(() => { if (intro === INTRO.CINEMATIC) setGridMounted(true); }, [intro]);

  // A run that starts reading again after a pause reconnects quietly; nothing is
  // replayed and no page already read is dropped.
  useEffect(() => {
    const started = busy && !wasBusy.current;
    wasBusy.current = busy;
    if (!started || intro === INTRO.CINEMATIC || !(view?.pages > 0)) return undefined;
    setReconnect(true);
    const timer = setTimeout(() => setReconnect(false), 2200);
    return () => clearTimeout(timer);
  }, [busy, intro, view]);

  // Bridge transfers on the same cleaned scope the report uses: poisoning dust
  // never becomes a hop, and the count is detected evidence, not a placeholder.
  const bridgeRecords = useMemo(() => {
    if (!view) return [];
    const hidden = poisoning(view).hidden;
    return bridgeHops(withoutRows(view, hidden), { hidden });
  }, [view]);

  // One metric contract: the strip, TRACE and the Overview all read the same
  // cleaned scope the report uses, so a direct counterparty is never 27 in one
  // place and 25 in another. The excluded lookalike rows are counted, not
  // silently dropped.
  const metrics = useMemo(() => {
    const poisoned = poisoning(view);
    const clean = poisoned.hidden?.size ? withoutRows(view, poisoned.hidden) : view;
    return { ...traceMetrics(clean, { bridged: bridgeRecords }), transactions: new Set((view?.rows ?? []).map(row => row.sig).filter(Boolean)).size, excluded: poisoned.attempts.length };
  }, [view, bridgeRecords]);

  // The resolved destination count comes from the report's own enriched hops,
  // because only that lookup knows which exits carry a destination.
  const liveMetrics = useMemo(() => (destinations
    ? { ...metrics, bridgeTransfers: destinations.detected, bridgeResolved: destinations.resolved }
    : metrics), [metrics, destinations]);

  // The cinematic and the network share one normalized graph, built from the same
  // cleaned scope the figures use, so no two surfaces can disagree about which
  // counterparties exist.
  const network = useMemo(() => buildNetworkGraph({ root: view?.root, peers: metrics.peers, analyzed: metrics.transactions }), [view?.root, metrics]);

  if (!view) return null;

  const presentation = presentationFor({ stage, pages: view.pages ?? 0, busy, stopped: view.stopped, remaining: view.remaining ?? 0 });
  const exploring = presentation === 'EXPLORING' || presentation === 'DOCUMENT';
  // Mounted the first time it is opened, then kept: a later switch back to the
  // environment must not discard it.
  const workspaceReady = workspaceMounted || stage !== 'capture' || (!busy && view.pages > 0 && !view.remaining);
  const showGrid = gridMounted && !gridDone;
  // Capture facts and persistence are reported independently of the module open.
  const stored = trace.saved ?? {};
  const capture = captureStatus({ busy, wait, stopped: !!view.stopped, remaining: view.remaining ?? 0, pages: view.pages ?? 0 });
  const checkpoint = checkpointFor({
    retrieved: view.pages ?? 0,
    saved: stored.confirmed ?? 0,
    pending: stored.pending ?? null,
    failed: stored.state === 'failed',
  });
  const reportProps = {
    reportRef: ref,
    view,
    name,
    investigationId,
    busy,
    wait,
    canResume,
    pdfAllowed: tier === 'full',
    tier,
    onResume: resume,
    onTrace,
  };
  const startAnother = () => navigate({ to: '/trace' });
  // A contextual action on the completed environment opens the workspace on the
  // module that holds its evidence. It is passed as a prop rather than an event,
  // because the workspace may mount on the same click.
  const openModule = moduleId => {
    setFocusModule(moduleId);
    setStage('workspace');
  };

  return <>
    {reconnect && <p className="tr-reconnect" role="status">Reconnected to the saved run at page {view.pages}. Every page already read is still here.</p>}
    <div className="trace-stage" ref={stageRef}>
      <div className="trace-stage-layer" data-stage="capture" data-active={!exploring} aria-hidden={exploring || undefined}>
        <ActiveInvestigation view={view} name={name} tier={tier} allowance={allowance} busy={busy} wait={wait} canResume={canResume} metrics={liveMetrics}
          priced={priced} capture={capture} checkpoint={checkpoint} labelFor={labelFor}
          onPause={pause} onResume={resume} onStop={stop} onModule={openModule}
          onExplore={() => setStage('workspace')} onFullReport={() => setStage('document')} onStartAnother={startAnother}/>
      </div>
      <div className="trace-stage-layer" data-stage="workspace" data-active={exploring} aria-hidden={!exploring || undefined}>
        {workspaceReady && <InvestigationWorkspace view={view} name={name} metrics={metrics} capture={capture} checkpoint={checkpoint}
          busy={busy} wait={wait} canResume={canResume} priced={priced} onPriced={publishPriced} onDestinations={publishDestinations}
          reportProps={reportProps} initialDocument={presentation === 'DOCUMENT'} focusModule={focusModule}
          onPause={pause} onResume={resume} onStop={stop} onReturnToVisualization={() => setStage('capture')} onStartAnother={startAnother}/>}
      </div>
    </div>
    {showGrid && <div className="trace-grid-fixed">
      <EnterGrid wallet={view.root} graph={network}
        complete={!!view && !busy && !view.stopped && !(view.remaining > 0) && (view.pages ?? 0) > 0}
        onFinish={() => { setGridDone(true); setGridMounted(false); }}
        onOpenResults={() => { setGridDone(true); setGridMounted(false); setStage('workspace'); }}/>
    </div>}
  </>;
}