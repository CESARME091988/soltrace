import { useEffect } from 'react';
import { X } from 'lucide-react';
import { formatUsd } from '@/lib/trace-insights';
import { clockText, dayKey, zoneLabel } from '@/lib/trace-time';
import { short } from '@/lib/trace-model';

// One node's evidence: the transactions, amounts and times that produced it.
// Full screen on a phone, a side panel from tablet up.
export default function FlowDrawer({ node, zone = 'utc', onClose, onPin }) {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const rows = node.rows ?? [];
  return <>
    <div className="cf-drawer-backdrop" onClick={onClose} aria-hidden="true"/>
    <aside className="cf-drawer" role="dialog" aria-modal="true" aria-label={`Evidence for ${node.label}`}>
      <header className="cf-drawer-head">
        <div>
          <h3>{node.label}</h3>
          <p>{node.sub} · {rows.length} row{rows.length === 1 ? '' : 's'} · {zoneLabel(zone)}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close evidence"><X size={15} aria-hidden="true"/></button>
      </header>
      <ul className="cf-drawer-list">
        {rows.map(row => <li key={`${row.key}-${row.signature}`}>
          <time dateTime={new Date(row.time * 1000).toISOString()}>{dayKey(row.time, zone)} {clockText(row.time, zone)}</time>
          <div>{row.amount}{row.usd != null ? ` · ${formatUsd(row.usd)}` : ' · unpriced'}{row.bridge ? ` · ${row.bridge}` : ''}</div>
          {row.counterparty && <div className="mono">{short(row.counterparty)}</div>}
          {row.memo && <div>Memo: “{row.memo}”</div>}
          {row.signature && <a className="mono" href={`https://solscan.io/tx/${row.signature}`} target="_blank" rel="noreferrer">{short(row.signature)} ↗</a>}
          {onPin && row.counterparty && <button type="button" className="cf-evidence-toggle" onClick={() => onPin(row.counterparty)}>Pin to case</button>}
        </li>)}
        {!rows.length && <li>No transfer rows sit behind this node.</li>}
      </ul>
    </aside>
  </>;
}