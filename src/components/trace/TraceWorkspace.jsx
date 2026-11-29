import { useEffect, useRef, useState } from 'react';
import { canTraceDepth, traceDepthLabel, validWallet } from '@/lib/trace-model';
import { tiers } from '@/lib/solana-tiers';
import useTrace from '@/hooks/useTrace';
import TraceForm from '@/components/trace/TraceForm';
import TraceReport from '@/components/trace/TraceReport';

export default function TraceWorkspace({ address, pass, preview, onAccessDenied, onPreviewChange }) {
  const [value, setValue] = useState(address?.slice(0, 100) ?? '');
  const [depth, setDepth] = useState(0);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { view, busy, wait, start, pause, resume } = useTrace(onAccessDenied, onPreviewChange, pass?.ownerTest ? pass.tier : undefined);
  const free = !pass;
  const maxDepth = pass ? tiers[pass.tier].maxDepth : preview?.remaining > 0 ? 1 : 0;
  const allowedView = view && canTraceDepth(view.depth, pass ? maxDepth : preview ? 1 : 0);
  const allowance = view?.preview ?? preview;
  useEffect(() => {
    if (open && ref.current) {
      ref.current.focus({ preventScroll: true });
      ref.current.scrollIntoView({ block: 'start' });
    }
  }, [open]);
  function launch(wallet, hops) {
    if (busy || wait) return;
    if (!validWallet(wallet)) { setError('Enter a valid 32-byte Solana address in Base58 format.'); return; }
    if (free && preview?.started && preview.wallet !== wallet) { setError('Your free preview is tied to the wallet you already traced. Upgrade to trace another wallet.'); return; }
    if (!canTraceDepth(hops, maxDepth)) {
      setError(preview?.exhausted ? 'Your free preview is used. View plans to keep tracing.' : 'This trace depth needs a higher tier.');
      return;
    }
    setError(''); setOpen(false); setValue(wallet); start(wallet, hops);
  }
  return <>
    <TraceForm value={value} onChange={setValue} depth={depth} onDepth={setDepth} maxDepth={maxDepth} onTrace={launch} busy={busy} wait={wait} preview={free ? preview : null} ownerTest={pass?.ownerTest}/>
    {error && <p role="alert">{error}</p>}
    {allowedView && <div className="trace-meter" role="status">
      <span>{busy ? 'Reading history…' : view.remaining ? 'Paused' : 'Complete'} · {traceDepthLabel(view.depth)} · {view.pages} pages · {view.rows.length} transactions{free && allowance ? ` · Free preview ${allowance.pagesUsed}/${allowance.pages} pages` : ''}</span>
      {busy ? <button type="button" onClick={pause}>Pause</button> : view.remaining > 0 ? view.pages > 0 ?
        <button className="action" type="button" aria-expanded={open} aria-controls={open ? 'trace-report' : undefined} onClick={() => setOpen(!open)}>{open ? 'Hide partial report' : 'Show partial report'}</button> :
        <button type="button" disabled={wait || (free && !allowance?.remaining)} onClick={resume}>{wait ? 'Waiting for rate limit…' : 'Resume'}</button> : null}
      {view.msg && <p>{view.msg}</p>}
    </div>}
    {allowedView && view.pages > 0 && (busy || !view.remaining || open) && <TraceReport reportRef={ref} view={view} busy={busy} wait={wait} canResume={allowedView && (!free || allowance?.remaining > 0)} pdfAllowed={pass?.tier === 'full'} tier={pass?.tier} graphAllowed={maxDepth > 1} onResume={resume} onTrace={wallet => { setDepth(0); launch(wallet, 1); }}/>}
  </>;
}