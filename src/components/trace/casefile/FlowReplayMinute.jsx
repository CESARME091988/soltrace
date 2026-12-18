import { evidenceRows, priceUsd, usd } from '@/lib/case-flow-display';
import { tokenName } from '@/lib/trace-model';
import { timeText } from '@/lib/trace-time';
import { PRICE_SOURCE_LABELS } from '@/lib/value-moved-config';

export default function FlowReplayMinute({ bucket, pinned, onClose, onEvent }) {
  return <div className="cf-replay-minute" data-pinned={pinned || undefined}>
    <header><strong>{timeText(bucket.minute, 'utc')} · {usd(bucket.usd)} priced</strong>{pinned && <button type="button" className="st-btn-quiet" onClick={onClose}>Close</button>}</header>
    {bucket.events.map(event => pinned ? <button key={event.key} type="button" className="st-btn-quiet" onClick={() => onEvent(event)} title={event.label}>{timeText(event.time, 'utc')} · {event.label}</button> : <p key={event.key}>{event.label}</p>)}
    {bucket.rows.length ? <ul>{evidenceRows(bucket.rows).map(row => <li key={row.key}>
      <time>{timeText(row.time, 'utc')}</time><strong>{tokenName(row.token)} · {row.amount}</strong><span>{usd(row.usd)}</span>
      <small>{row.price ? `${priceUsd(row.price.p)} per token · ${PRICE_SOURCE_LABELS[row.price.s] ?? 'Historical price'}` : 'No matched historical price'}</small>
    </li>)}</ul> : <p>No direct non-churn transfer legs in this minute.</p>}
  </div>;
}