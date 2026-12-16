import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import GridStage from '@/components/trace/GridStage';
import ActiveInvestigation from '@/components/trace/ActiveInvestigation';
import InvestigationWorkspace from '@/components/trace/workspace/InvestigationWorkspace';
import { INTRO, introFor } from '@/lib/grid-lifecycle';
import { captureStatus, checkpointFor, initialStage, presentationFor } from '@/lib/workspace-state';
import { traceMetrics } from '@/lib/trace-metrics';
import { bridgeHops } from '@/lib/bridge-hops';
import { poisoning, withoutRows } from '@/lib/trace-insights';

// The run owns two independent lifecycles: capture (the data) and presentation
// (where the reader is). Capture finishing never moves the reader out of the
// environment; only an explicit action does.
export default function TraceRun({ trace, tier, allowance, canResume, saved = false, fresh = false, investigationId, name, onTrace }) {
  const { view, busy, wait, pause, resume, stop } = trace;
  const navigate = useNavigate();
  // A new run starts in the capture environment even though its saved route also
  // reports saved=true; only a reopened investigation opens in the workspace.
  const [stage, setStage] = useState(() => initialStage({ fresh, saved }));
  // Which introduction this run gets. A saved route is not the same thing as a
  // reopened investigation: only a run that has read no pages yet is new.
  const [intro] = useState(() => introFor({ fresh, pages: view?.pages ?? 0, busy }));
  const [gridMounted, setGridMounted] = useState(false);
  const [gridDone, setGridDone] = useState(intro !== INTRO.CINEMATIC);
  const [reconnect, setReconnect] = useState(intro === INTRO.RECONNECT);
  const wasBusy = useRef(busy);
  const ref = useRef(null);

  // The cinematic mounts when the real run becomes active, never before it.
  useEffect(() => { if (intro === INTRO.CINEMATIC && busy) setGridMounted(true); }, [intro, busy]);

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

  // Counts and addresses for the transition, read from the pages already
  // retrieved. The geometry is decorative; these figures are not.
  const grid = useMemo(() => {
    const peers = new Set();
    let inbound = 0;
    let outbound = 0;
    for (const row of view?.rows ?? []) {
      for (const flow of row.transfers ?? []) {
        const other = flow.a === view.root ? flow.b : flow.a;
        if (other && other !== view.root) peers.add(other);
        if (flow.b === view.root) inbound += 1;
        else if (flow.a === view.root) outbound += 1;
      }
    }
    return { peers: [...peers], stats: { in: inbound, out: outbound, bridges: bridgeRecords.length } };
  }, [view, bridgeRecords]);

  const metrics = useMemo(() => traceMetrics(view, { bridged: bridgeRecords }), [view, bridgeRecords]);

  if (!view) return null;

  const presentation = presentationFor({ stage, pages: view.pages ?? 0, busy, stopped: view.stopped, remaining: view.remaining ?? 0 });
  const exploring = presentation === 'EXPLORING' || presentation === 'DOCUMENT';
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

  return <>
    {reconnect && <p className="tr-reconnect" role="status">Reconnected to the saved run at page {view.pages}. Every page already read is still here.</p>}
    {exploring
      ? <InvestigationWorkspace view={view} name={name} metrics={metrics} capture={capture} checkpoint={checkpoint}
        busy={busy} wait={wait} canResume={canResume} reportProps={reportProps} initialDocument={presentation === 'DOCUMENT'}
        onPause={pause} onResume={resume} onStop={stop} onReturnToVisualization={() => setStage('capture')} onStartAnother={startAnother}/>
      : <ActiveInvestigation view={view} name={name} tier={tier} allowance={allowance} busy={busy} wait={wait} canResume={canResume} metrics={metrics}
        capture={capture} checkpoint={checkpoint}
        onPause={pause} onResume={resume} onStop={stop}
        onExplore={() => setStage('workspace')} onFullReport={() => setStage('document')} onStartAnother={startAnother}/>}
    {showGrid && <div className="trace-grid-fixed">
      <GridStage wallet={view.root} peers={grid.peers} stats={grid.stats} running={busy} onFinish={() => { setGridDone(true); setGridMounted(false); }}/>
    </div>}
  </>;
}