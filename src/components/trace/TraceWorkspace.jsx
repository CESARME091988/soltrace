import { useState } from 'react';
import useStartInvestigation from '@/hooks/useStartInvestigation';
import { canTraceDepth, validWallet } from '@/lib/trace-model';
import { tiers } from '@/lib/solana-tiers';
import TraceForm from '@/components/trace/TraceForm';

export default function TraceWorkspace({ address, pass, userId }) {
  const [value, setValue] = useState(address?.slice(0, 100) ?? '');
  const [depth, setDepth] = useState(0);
  const [error, setError] = useState('');
  const save = useStartInvestigation(userId, pass.ownerTest ? pass.tier : undefined);
  const maxDepth = tiers[pass.tier].maxDepth;
  function launch(wallet, hops) {
    if (save.isPending) return;
    save.reset();
    if (!validWallet(wallet)) { setError('Enter a valid 32-byte Solana address in Base58 format.'); return; }
    if (!canTraceDepth(hops, maxDepth)) { setError('This depth is unavailable in the selected test mode.'); return; }
    setError('');
    save.mutate({ wallet, depth: hops });
  }
  return <>
    <TraceForm value={value} onChange={setValue} depth={depth} onDepth={setDepth} maxDepth={maxDepth} onTrace={launch} busy={save.isPending}/>
    {error && <p role="alert">{error}</p>}
    {save.isError && <p role="alert">Could not start the investigation. Try again.</p>}
  </>;
}