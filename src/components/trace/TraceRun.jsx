import { useEffect, useMemo, useRef, useState } from 'react';
import TraceReport from '@/components/trace/TraceReport';
import GridStage from '@/components/trace/GridStage';
import ActiveInvestigation from '@/components/trace/ActiveInvestigation';
import { INTRO, introFor } from '@/lib/grid-lifecycle';

export default function TraceRun({ trace, tier, allowance, canResume, saved = false, fresh = false, investigationId, name, onTrace }) {
  const { view, busy, wait, pause, resume, stop } = trace;
  const [open, setOpen] = useState(saved);
  // Which introduction this run gets. A saved route is not the same thing as a
  // reopened investigation: only a run that has read no pages yet is new.
  const [intro] = useState(() => introFor({ fresh, pages: view?.pages ?? 0, busy }));
  const [gridMounted, setGridMounted] = useState(false);
  const [gridDone, setGridDone] = useState(intro !== INTRO.CINEMATIC);
  const [minimized, setMinimized] = useState(false);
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
    return { peers: [...peers], stats: { in: inbound, out: outbound, bridges: 0 } };
  }, [view]);

  // A run that has finished presents its report once; after that the reader's
  // own choice decides, so the button label and the visible state agree.
  const complete = !!view && !busy && !view.stopped && !(view.remaining > 0) && view.pages > 0;
  useEffect(() => { if (complete) setOpen(true); }, [complete]);

  if (!view) return null;

  function toggleReport() {
    if (!open) requestAnimationFrame(() => {
      ref.current?.focus({ preventScroll: true });
      ref.current?.scrollIntoView({ block: 'start' });
    });
    setOpen(!open);
  }

  const showGrid = gridMounted && !gridDone;
  const showReport = view.pages > 0 && open;

  return <>
    <ActiveInvestigation view={view} name={name} tier={tier} allowance={allowance} busy={busy} wait={wait} canResume={canResume}
      onPause={pause} onResume={resume} onStop={stop} reportOpen={open} onToggleReport={toggleReport}
      minimized={minimized} onMinimize={() => setMinimized(value => !value)}/>
    {reconnect && <p className="tr-reconnect" role="status">Reconnected to the saved run at page {view.pages}. Every page already read is still here.</p>}
    {(showGrid || showReport) && <div className={`trace-report-wrap${showGrid ? ' is-grid' : ''}`}>
      {showGrid && <GridStage wallet={view.root} peers={grid.peers} stats={grid.stats} running={busy} onFinish={() => { setGridDone(true); setGridMounted(false); }}/>}
      {showReport && <TraceReport reportRef={ref} view={view} name={name} investigationId={investigationId} busy={busy} wait={wait} canResume={canResume} pdfAllowed={tier === 'full'} tier={tier} onResume={resume} onTrace={onTrace}/>}
    </div>}
  </>;
}