import { useEffect, useRef, useState } from 'react';
import { canTraceDepth, traceDepthLabel, validWallet } from '@/lib/trace-model';
import { tiers } from '@/lib/solana-tiers';
import useTrace from '@/hooks/useTrace';
import TraceForm from '@/components/trace/TraceForm';
import TraceReport from '@/components/trace/TraceReport';

export default function TraceWorkspace({ address, pass, onAccessDenied }) {
  const [value, setValue] = useState(address?.slice(0, 100) ?? '');
  const [depth, setDepth] = useState(0);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { view, busy, wait, start, pause, resume } = useTrace(onAccessDenied);
  const maxDepth = pass ? tiers[pass.tier].maxDepth : 0;
  const allowedView = view && canTraceDepth(view.depth, maxDepth);
  useEffect(() => {
    if (open && ref.current) {
      ref.current.focus({ preventScroll: true });
      ref.current.scrollIntoView({ block: 'start' });
    }
  }, [open]);
  function launch(wallet, hops) {
    if (!canTraceDepth(hops, maxDepth) || busy || wait) return;
    if (!validWallet(wallet)) { setError('Enter a valid 32-byte Solana address in Base58 format.'); return; }
    setError(''); setOpen(false); setValue(wallet); start(wallet, hops);
  }
  return <>
    <TraceForm value={value} onChange={setValue} depth={depth} onDepth={setDepth} maxDepth={maxDepth} onTrace={launch} disabled={busy || wait}/>
    {error && <p role="alert">{error}</p>}
    {allowedView && <div className="trace-meter" role="status">
      <span>{busy ? 'Reading history…' : view.remaining ? 'Paused' : 'Complete'} · {traceDepthLabel(view.depth)} · {view.pages} pages · {view.rows.length} transactions</span>
      {busy ? <button type="button" onClick={pause}>Pause</button> : view.remaining > 0 ? view.pages > 0 ?
        <button className="action" type="button" aria-expanded={open} aria-controls={open ? 'trace-report' : undefined} onClick={() => setOpen(!open)}>{open ? 'Hide partial report' : 'Show partial report'}</button> :
        <button type="button" disabled={wait} onClick={resume}>{wait ? 'Waiting for rate limit…' : 'Resume'}</button> : null}
      {view.msg && <p>{view.msg}</p>}
    </div>}
    {allowedView && view.pages > 0 && (busy || !view.remaining || open) && <TraceReport reportRef={ref} view={view} busy={busy} wait={wait} canResume={allowedView} pdfAllowed={pass?.tier === 'full'} tier={pass?.tier} graphAllowed={maxDepth > 1} onResume={resume} onTrace={wallet => { setDepth(0); launch(wallet, 1); }}/>}
  </>;
}