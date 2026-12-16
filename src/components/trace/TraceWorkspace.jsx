import { useState } from 'react';
import useStartInvestigation from '@/hooks/useStartInvestigation';
import { canTraceDepth, validWallet } from '@/lib/trace-model';
import { SIGNATURE, validDate } from '@/lib/trace-window';
import { tiers } from '@/lib/solana-tiers';
import TraceForm from '@/components/trace/TraceForm';
import StartInvestigationDialog from '@/components/trace/StartInvestigationDialog';

// The form and the launch. Its settings live with the page, so the entity above
// can narrate the one control the reader is touching.
export default function TraceWorkspace({ address, pass, userId, depth, onDepth, budget, onBudget, notify, onNotify, window: timeWindow, onWindow, onFocus }) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(null);
  const save = useStartInvestigation(userId, pass.ownerTest ? pass.tier : undefined);
  const maxDepth = tiers[pass.tier].maxDepth;
  const wallet = (address ?? '').slice(0, 100);

  function launch(value, hops) {
    if (save.isPending) return;
    save.reset();
    if (!validWallet(value)) { setError('Enter a valid 32-byte Solana address in Base58 format.'); return; }
    if (!canTraceDepth(hops, maxDepth)) { setError('This depth is unavailable in the selected test mode.'); return; }
    if (!validDate(timeWindow.from) || !validDate(timeWindow.to)) { setError('Enter the window dates as YYYY-MM-DD.'); return; }
    if (timeWindow.from && timeWindow.to && timeWindow.from > timeWindow.to) { setError('The “from” date must be on or before the “to” date.'); return; }
    const startBefore = timeWindow.startBefore.trim();
    if (startBefore && !SIGNATURE.test(startBefore)) { setError('Enter a valid Solana transaction signature, or leave that field blank.'); return; }
    setError('');
    setPending({ wallet: value, depth: hops });
  }

  function begin(name) {
    if (!pending || save.isPending) return;
    save.mutate({
      wallet: pending.wallet, depth: pending.depth, budget, notify, name: name || undefined,
      from: timeWindow.from || undefined, to: timeWindow.to || undefined, startBefore: timeWindow.startBefore.trim() || undefined,
    }, { onError: () => setPending(null) });
  }

  return <>
    <TraceForm wallet={wallet} depth={depth} onDepth={onDepth} maxDepth={maxDepth} budget={budget} onBudget={onBudget} notify={notify} onNotify={onNotify} window={timeWindow} onWindow={onWindow} onTrace={launch} busy={save.isPending} onFocus={onFocus}/>
    {pending && <StartInvestigationDialog wallet={pending.wallet} busy={save.isPending} onCancel={() => setPending(null)} onStart={begin}/>}
    {error && <p className="trace-form-error" role="alert">{error}</p>}
    {save.isError && <p className="trace-form-error" role="alert">Could not start the investigation. Try again.</p>}
  </>;
}