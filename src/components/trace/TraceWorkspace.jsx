import { useState } from 'react';
import useStartInvestigation from '@/hooks/useStartInvestigation';
import { canTraceDepth, validWallet } from '@/lib/trace-model';
import { tiers } from '@/lib/solana-tiers';
import useTrace from '@/hooks/useTrace';
import TraceForm from '@/components/trace/TraceForm';
import TraceRun from '@/components/trace/TraceRun';

export default function TraceWorkspace({ address, pass, preview, userId, onAccessDenied, onPreviewChange }) {
  const [value, setValue] = useState(address?.slice(0, 100) ?? '');
  const [depth, setDepth] = useState(0);
  const [error, setError] = useState('');
  const trace = useTrace(onAccessDenied, onPreviewChange);
  const { view, busy, wait, start } = trace;
  const save = useStartInvestigation(userId, pass?.ownerTest ? pass.tier : undefined);
  const free = !pass;
  const maxDepth = pass ? tiers[pass.tier].maxDepth : preview?.remaining > 0 ? 1 : 0;
  const allowedView = view && canTraceDepth(view.depth, pass ? maxDepth : preview ? 1 : 0);
  const allowance = view?.preview ?? preview;
  function launch(wallet, hops) {
    if (busy || wait || save.isPending) return;
    save.reset();
    if (!validWallet(wallet)) { setError('Enter a valid 32-byte Solana address in Base58 format.'); return; }
    if (free && preview?.started && preview.wallet !== wallet) { setError('Your free preview is tied to the wallet you already traced. Upgrade to trace another wallet.'); return; }
    if (!canTraceDepth(hops, maxDepth)) {
      setError(preview?.exhausted ? 'Your free preview is used. View plans to keep tracing.' : 'This trace depth needs a higher tier.');
      return;
    }
    setError(''); setValue(wallet);
    if (pass) save.mutate({ wallet, depth: hops });
    else start(wallet, hops);
  }
  return <>
    <TraceForm value={value} onChange={setValue} depth={depth} onDepth={setDepth} maxDepth={maxDepth} onTrace={launch} busy={busy || save.isPending} wait={wait} preview={free ? preview : null} ownerTest={pass?.ownerTest}/>
    {error && <p role="alert">{error}</p>}
    {save.isError && <p role="alert">Could not save the investigation. Check your pass and try again. <button type="button" className="underline" onClick={onAccessDenied}>Refresh access</button></p>}
    {free && allowedView && <TraceRun trace={trace} allowance={allowance} canResume={allowance?.remaining > 0}/>}
  </>;
}