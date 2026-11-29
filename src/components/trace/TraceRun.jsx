import { useRef, useState } from 'react';
import { traceDepthLabel } from '@/lib/trace-model';
import { tiers } from '@/lib/solana-tiers';
import TraceReport from '@/components/trace/TraceReport';

export default function TraceRun({ trace, tier, allowance, canResume, saved = false, investigationId, onTrace }) {
  const { view, busy, wait, pause, resume } = trace;
  const [open, setOpen] = useState(saved);
  const ref = useRef(null);
  if (!view) return null;
  function toggleReport() {
    if (!open) requestAnimationFrame(() => {
      ref.current?.focus({ preventScroll: true });
      ref.current?.scrollIntoView({ block: 'start' });
    });
    setOpen(!open);
  }
  return <>
    <div className="trace-meter" role="status">
      <span>{busy ? 'Reading history…' : view.remaining ? 'Paused' : 'Complete'} · {traceDepthLabel(view.depth)} · {view.pages} pages · {view.rows.length} transactions{!tier && allowance ? ` · Free preview ${allowance.pagesUsed}/${allowance.pages} pages` : ''}</span>
      {busy ? <button type="button" onClick={pause}>Pause</button> : view.remaining > 0 ? view.pages > 0 ?
        <button className="action" type="button" aria-expanded={open} aria-controls={open ? 'trace-report' : undefined} onClick={toggleReport}>{open ? 'Hide partial report' : 'Show partial report'}</button> :
        <button type="button" disabled={wait || !canResume} onClick={resume}>{wait ? 'Waiting for rate limit…' : 'Resume'}</button> : null}
      {saved && !busy && view.remaining > 0 && view.pages > 0 && !open && <button type="button" disabled={wait || !canResume} onClick={resume}>Resume trace</button>}
      {view.msg && <p>{view.msg}</p>}
    </div>
    {view.pages > 0 && (busy || !view.remaining || open) && <TraceReport reportRef={ref} view={view} investigationId={investigationId} busy={busy} wait={wait} canResume={canResume} pdfAllowed={tier === 'full'} tier={tier} graphAllowed={!!tier && tiers[tier].maxDepth > 1} onResume={resume} onTrace={onTrace}/>}
  </>;
}