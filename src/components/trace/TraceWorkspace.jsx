import { useState } from 'react';
import useStartInvestigation from '@/hooks/useStartInvestigation';
import { canTraceDepth, validWallet } from '@/lib/trace-model';
import { SIGNATURE, validDate } from '@/lib/trace-window';
import { tiers } from '@/lib/solana-tiers';
import TraceForm from '@/components/trace/TraceForm';

export default function TraceWorkspace({ address, pass, userId }) {
  const [depth, setDepth] = useState(0);
  const [budget, setBudget] = useState(200);
  const [notify, setNotify] = useState(false);
  const [timeWindow, setTimeWindow] = useState({ from: '', to: '', startBefore: '' });
  const [error, setError] = useState('');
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
    save.mutate({ wallet: value, depth: hops, budget, notify, from: timeWindow.from || undefined, to: timeWindow.to || undefined, startBefore: startBefore || undefined });
  }
  return <>
    <TraceForm wallet={wallet} depth={depth} onDepth={setDepth} maxDepth={maxDepth} budget={budget} onBudget={setBudget} notify={notify} onNotify={setNotify} window={timeWindow} onWindow={setTimeWindow} onTrace={launch} busy={save.isPending}/>
    {error && <p role="alert">{error}</p>}
    {save.isError && <p role="alert">Could not start the investigation. Try again.</p>}
  </>;
}