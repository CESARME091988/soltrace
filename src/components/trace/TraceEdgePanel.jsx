import { useState } from 'react';
import Address from '@/components/Address';
import Amount from '@/components/Amount';
import TraceTransactionToggle from '@/components/trace/TraceTransactionToggle';
import { short, tokenName } from '@/lib/trace-model';
import { timeText } from '@/lib/trace-time';

const PAGE_SIZE = 20;

export default function TraceEdgePanel({ transfers, onClose, zone = 'utc' }) {
  const [page, setPage] = useState(0);
  const last = Math.max(0, Math.ceil(transfers.length / PAGE_SIZE) - 1);
  const current = Math.min(page, last);
  return <aside className="trace-panel" aria-label="Selected transfer details">
    <div className="panel-title"><small>TRANSFER INSPECTOR</small>{onClose && <button type="button" onClick={onClose}>Close ×</button>}</div>
    <h3>{transfers.length} {transfers.length === 1 ? 'transfer' : 'transfers'}</h3>
    {transfers.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((f, i) => <article key={`${f.t.sig}:${current * PAGE_SIZE + i}`}>
      <small>{timeText(f.t.time, zone)}</small>
      <div className="transfer-line"><Address address={f.a}/> → <Address address={f.b}/><Amount {...f} symbol={tokenName(f.token)}/></div>
      <p>{f.t.type} · {f.t.source || 'Unlabeled source'}</p>
      <a href={`https://solscan.io/tx/${f.t.sig}`} target="_blank" rel="noreferrer" title={f.t.sig}>Signature {short(f.t.sig)} ↗</a>
      <TraceTransactionToggle signature={f.t.sig} />
    </article>)}
    {last > 0 && <div className="panel-title">
      <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
      <span>{current + 1} / {last + 1}</span>
      <button type="button" disabled={current === last} onClick={() => setPage(current + 1)}>Next</button>
    </div>}
  </aside>;
}