import { formatUnits } from '@/components/Amount';
import { short, tokenName } from '@/lib/trace-model';
import { timeText, zoneLabel } from '@/lib/trace-time';

// The observed range of this view. Both ends carry their zone label and the span
// is stated, so the summary reads the same as the history bars above it.
export default function WalletChronology({ peers, root, zone = 'utc' }) {
  let first, last;
  for (const peer of peers.values()) for (const dir of ['in','out']) for (const item of peer[dir]) {
    if (!(item.t.time > 0)) continue;
    if (!first || item.t.time < first.t.time) first = item;
    if (!last || item.t.time > last.t.time) last = item;
  }
  if (!first) return null;
  const days = first === last ? 0 : Math.max(1, Math.round((last.t.time - first.t.time) / 86400));
  const span = first === last ? '' : ` across ${days} ${days === 1 ? 'day' : 'days'}`;
  return <div><h3>Transfer history in this view</h3><p className="doc-line">Observed range: {timeText(first.t.time, zone)} to {timeText(last.t.time, zone)}{span}, read in {zoneLabel(zone)}.</p>{(first === last ? [['Observed transfer',first]] : [['Earliest observed',first],['Latest observed',last]]).map(([label,f]) => <p key={label}><strong>{label}:</strong> {timeText(f.t.time, zone)}, the wallet {f.b === root ? 'received' : 'sent'} <span className="mono">{formatUnits(f.units,f.decimals)} {tokenName(f.token)}</span> {f.b === root ? 'from' : 'to'} <span className="mono" title={f.b === root ? f.a : f.b}>{short(f.b === root ? f.a : f.b)}</span>. <a className="underline" target="_blank" rel="noreferrer" href={`https://solscan.io/tx/${encodeURIComponent(f.t.sig)}`}>View transaction ↗</a></p>)}</div>;
}