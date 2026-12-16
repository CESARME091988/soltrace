import { useMemo, useRef, useState } from 'react';
import { traceDepthLabel, budgetLabel } from '@/lib/trace-model';
import TraceReport from '@/components/trace/TraceReport';
import GridStage from '@/components/trace/GridStage';

export default function TraceRun({ trace, tier, allowance, canResume, saved = false, investigationId, name, onTrace }) {
  const { view, busy, wait, pause, resume, stop } = trace;
  const [open, setOpen] = useState(saved);
  // The grid transition runs once, for a run that starts from here.
  const [gridDone, setGridDone] = useState(saved);
  const ref = useRef(null);
  // Counts and addresses for the transition, read from the pages already
  // retrieved. The geometry is decorative; these figures are not.
  const grid = useMemo(() => {
    const peers = new Set();
    let inbound = 0;
    let outbound = 0;
    for (const row of view?.rows ?? []) {
      for (const flow of row.transfers ?? []) {
        const other = flow.from === view.root ? flow.to : flow.from;
        if (other && other !== view.root) peers.add(other);
        if (flow.to === view.root) inbound += 1;
        else if (flow.from === view.root) outbound += 1;
      }
    }
    return { peers: [...peers], stats: { in: inbound, out: outbound, bridges: 0 } };
  }, [view]);
  if (!view) return null;
  const percent = view.budget > 0 ? Math.min(100, Math.round((view.pages / view.budget) * 100)) : null;
  const status = busy ? 'Tracing in background…' : view.stopped ? 'Stopped' : view.remaining ? 'Paused' : 'Complete';
  function toggleReport() {
    if (!open) requestAnimationFrame(() => {
      ref.current?.focus({ preventScroll: true });
      ref.current?.scrollIntoView({ block: 'start' });
    });
    setOpen(!open);
  }
  const showReport = view.pages > 0 && (busy || !view.remaining || open);
  return <>
    <div className="trace-job" role="status">
      <div className="trace-job-head">
        <strong>{status}</strong>
        <span>{view.pages}{view.budget ? ` / ${view.budget}` : ''} pages · {view.rows.length} transactions · {traceDepthLabel(view.depth)}{view.budget ? ` · ${budgetLabel(view.budget)}` : ''}{!tier && allowance ? ` · Free preview ${allowance.pagesUsed}/${allowance.pages} pages` : ''}</span>
      </div>
      {percent !== null && <div className="trace-job-bar" aria-hidden="true"><span style={{ width: `${percent}%` }}/></div>}
      <div className="trace-job-actions">
        {busy ? <button type="button" onClick={pause}>Pause</button>
          : view.remaining > 0 && !view.stopped && <button className="action" type="button" disabled={wait || !canResume} onClick={resume}>{wait ? 'Waiting for rate limit…' : 'Resume trace'}</button>}
        {(busy || (view.remaining > 0 && !view.stopped)) && <button type="button" onClick={stop}>Stop</button>}
        {!busy && view.pages > 0 && <button type="button" aria-expanded={open} aria-controls={open ? 'trace-report' : undefined} onClick={toggleReport}>{open ? 'Hide report' : view.remaining ? 'Show partial report' : 'Show report'}</button>}
      </div>
      {view.msg && <p className="trace-job-msg">{view.msg}</p>}
      {busy && <p className="trace-job-msg">You can leave this page. The job keeps its place and resumes when you reopen the investigation.</p>}
    </div>
    {(!gridDone || showReport) && <div className={`trace-report-wrap${gridDone ? '' : ' is-grid'}`}>
      {!gridDone && <GridStage wallet={view.root} peers={grid.peers} stats={grid.stats} running={busy} onFinish={() => setGridDone(true)}/>}
      {showReport && <TraceReport reportRef={ref} view={view} name={name} investigationId={investigationId} busy={busy} wait={wait} canResume={canResume} pdfAllowed={tier === 'full'} tier={tier} onResume={resume} onTrace={onTrace}/>}
    </div>}
  </>;
}