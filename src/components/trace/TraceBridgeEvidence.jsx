import { useQuery } from '@tanstack/react-query';
import Amount from '@/components/Amount';
import { lookupCircleTransfer } from '@/lib/trace-cctp';
import { short, utc } from '@/lib/trace-model';

const chains = { 0: 'Ethereum', 1: 'Avalanche', 2: 'OP Mainnet', 3: 'Arbitrum', 4: 'Noble', 6: 'Base', 7: 'Polygon PoS', 8: 'Sui', 9: 'Aptos', 10: 'Unichain' };

export default function TraceBridgeEvidence({ signature, time, open, onOpen }) {
  const query = useQuery({
    queryKey: ['circle-transfer', signature], enabled: open, staleTime: 60_000,
    refetchOnWindowFocus: false, retry: false,
    queryFn: () => lookupCircleTransfer({ data: { signature } }),
  });
  const error = query.isError ? 'Could not reach Circle. Try again.' : query.data?.error;
  const movements = query.data?.movements;
  return <div className="evidence">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <a className="font-mono" href={`https://solscan.io/tx/${encodeURIComponent(signature)}`} target="_blank" rel="noreferrer" title={signature}>{short(signature)} ↗</a>
      <span className="text-xs text-muted-foreground">{utc(time)}</span>
      <button type="button" className="rounded border px-3 py-1 text-sm" aria-expanded={open} onClick={onOpen}>{open ? 'Hide bridge path' : 'Check bridge path'}</button>
    </div>
    {open && <div aria-live="polite" aria-busy={query.isFetching}>
      {query.isFetching && <p>Checking Circle…</p>}
      {!query.isFetching && error && <p role="alert">{error}</p>}
      {!error && movements && !movements.length && <p>Circle has not returned a matching outbound USDC message for this signature.</p>}
      {!error && movements?.map((path, index) => <div key={index} className="mt-3 border-t pt-3">
        <strong>Solana → {chains[path.domain] ?? `Circle domain ${path.domain}`}</strong>
        <p>Burn amount: <Amount units={path.amount} decimals={6} symbol="USDC"/></p>
        <p>{path.signed ? 'Circle attestation signed.' : path.pending ? 'Circle attestation awaiting confirmations.' : 'Circle attestation status unavailable.'}</p>
        {path.recipient && <p className="break-all font-mono">Mint recipient: {path.recipient}</p>}
        {path.mintTx ? <p className="break-all font-mono">Destination mint reported by Circle: {path.mintTx}</p> : <p>Circle has not reported a destination mint transaction. Receipt is not verified.</p>}
      </div>)}
      {!query.isFetching && <button type="button" className="mt-2 rounded border px-3 py-1 text-sm" onClick={() => query.refetch()}>Check again</button>}
    </div>}
  </div>;
}