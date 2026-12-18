import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { evidenceRows, nativeAmount, priceUsd, usd } from '@/lib/case-flow-display';
import { timeText } from '@/lib/trace-time';
import { PRICE_SOURCE_LABELS } from '@/lib/value-moved-config';
import { short } from '@/lib/trace-model';

export default function FlowDrawer({ node, zone = 'utc', onClose, onPin }) {
  const dialog = useRef(null);
  const [limit, setLimit] = useState(40);
  useEffect(() => {
    const panel = dialog.current;
    panel.showModal();
    return () => panel.close();
  }, []);
  const rows = evidenceRows(node.rows ?? []);
  const sized = rows.filter(row => row.usd > 0);
  const tail = sized.slice(20).reduce((sum, row) => sum + row.usd, 0);
  return <dialog ref={dialog} className="cf-drawer cf-priced-drawer" aria-label={`Evidence for ${node.label}`} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget && event.clientX < event.currentTarget.getBoundingClientRect().left) onClose(); }}>
    <header className="cf-drawer-head"><div>
      <span className="cf-eyebrow">Flow evidence</span><h3>{node.label}</h3>
      <strong className="cf-flow-quote-total">{rows.some(row => row.usd != null) ? usd(node.value) : 'Unpriced'}</strong>
      <p>{[node.sub, nativeAmount(rows), `${rows.length} legs`, 'largest USD first'].filter(Boolean).join(' · ')}</p>
      {sized.length > 0 && <div className="cf-leg-bar" role="img" aria-label="Share of historical USD by transfer leg">
        {sized.slice(0, 20).map(row => <span key={row.key} style={{ flexGrow: row.usd / node.value, flexBasis: 0 }} title={`${row.amount} · ${usd(row.usd)}`}/>)}
        {tail > 0 && <span style={{ flexGrow: tail / node.value, flexBasis: 0 }} title={`Other legs · ${usd(tail)}`}/>}
      </div>}
    </div><button type="button" onClick={onClose} aria-label="Close evidence"><X size={16} aria-hidden="true"/></button></header>
    <ul className="cf-drawer-list cf-leg-list">
      {rows.slice(0, limit).map(row => <li key={row.key}>
        <div className="cf-leg-line"><strong className="mono">{row.amount}</strong><b className="mono">{usd(row.usd)}</b></div>
        <time>{row.time > 0 ? timeText(row.time, zone) : 'Block time unavailable'}</time>
        <div>{row.price ? `${priceUsd(row.price.p)} per token · ${PRICE_SOURCE_LABELS[row.price.s] ?? 'Historical price'}${row.price.t > 0 ? ` · price point ${timeText(row.price.t, 'utc')}` : ''}` : 'No matched historical price'}</div>
        {row.counterparty && <div className="mono">{short(row.counterparty)}</div>}{row.memo && <div>Memo: “{row.memo}”</div>}
        <div className="cf-leg-line">{row.signature && <a href={`https://solscan.io/tx/${encodeURIComponent(row.signature)}`} target="_blank" rel="noreferrer">Solscan ↗</a>}{onPin && row.counterparty && <button type="button" className="cf-evidence-toggle" onClick={() => onPin(row.counterparty)}>Pin to case</button>}</div>
      </li>)}
      {!rows.length && <li>No matched transfer legs.</li>}
      {rows.length > limit && <li><button type="button" className="st-btn-quiet" onClick={() => setLimit(value => value + 40)}>Show more legs ({rows.length - limit} remaining)</button></li>}
    </ul>
  </dialog>;
}