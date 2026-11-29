import { useMemo, useState } from 'react';
import { groupMemecoinDetours } from '@/lib/trace-memecoin';
import { short } from '@/lib/trace-model';
import TraceMemecoinTrade from '@/components/trace/TraceMemecoinTrade';

export default function TraceMemecoinDetours({ view }) {
  const groups = useMemo(() => groupMemecoinDetours(view.rows, view.accounts, view.root), [view.rows, view.accounts, view.root]);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [limit, setLimit] = useState(10);
  const offset = page * 10;
  function changePage(next) { setSelected(null); setLimit(10); setPage(next); }
  function toggle(key) { setLimit(10); setSelected(current => current === key ? null : key); }
  return <div className="mt-6">
    <h3>Memecoin detours</h3>
    <p>Tracks Pump.fun and PumpSwap activity in the retrieved Solana history when a traced wallet paid the transaction fee. A later sell is a lead, not proof that it sold the same tokens.</p>
    {!groups.length && <p>No matching memecoin swaps were found in the retrieved history.</p>}
    {groups.slice(offset, offset + 10).map(group => <div key={group.key} className="evidence min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p>{group.status}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono">
            <a href={`https://solscan.io/account/${group.wallet}`} target="_blank" rel="noreferrer" title={group.wallet}>Wallet {short(group.wallet)} ↗</a>
            <a href={`https://solscan.io/token/${group.mint}`} target="_blank" rel="noreferrer" title={group.mint}>Mint {short(group.mint)} ↗</a>
          </div>
        </div>
        <button type="button" aria-expanded={selected === group.key} className="rounded border px-3 py-1 text-sm" onClick={() => toggle(group.key)}>{selected === group.key ? 'Hide' : 'Inspect'} {group.trades.length} {group.trades.length === 1 ? 'trade' : 'trades'}</button>
      </div>
      {selected === group.key && <div className="mt-3">
        <ol>{group.trades.slice(0, limit).map(trade => <TraceMemecoinTrade key={trade.sig} trade={trade}/>)}</ol>
        {group.trades.length > limit && <button type="button" className="rounded border px-3 py-1 text-sm" onClick={() => setLimit(limit + 10)}>Show more trades</button>}
      </div>}
    </div>)}
    {groups.length > 10 && <div className="mt-3 flex items-center gap-3 text-sm">
      <button type="button" className="rounded border px-3 py-1 disabled:opacity-40" disabled={page === 0} onClick={() => changePage(page - 1)}>Previous</button>
      <span aria-live="polite">{offset + 1}–{Math.min(offset + 10, groups.length)} of {groups.length}</span>
      <button type="button" className="rounded border px-3 py-1 disabled:opacity-40" disabled={offset + 10 >= groups.length} onClick={() => changePage(page + 1)}>Next</button>
    </div>}
  </div>;
}