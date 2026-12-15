import { formatUnits } from '@/components/Amount';
import { short, tokenName } from '@/lib/trace-model';
import { timeText, zoneLabel } from '@/lib/trace-time';

// The observed range of this view. Both ends and the day count come from the
// same range the Timing card prints, so the two can never disagree.
export default function WalletChronology({ peers, root, zone = 'utc', range = null }) {
  let first, last;
  for (const peer of peers.values()) for (const dir of ['in','out']) for (const item of peer[dir]) {
    if (!(item.t.time > 0)) continue;
    if (!first || item.t.time < first.t.time) first = item;
    if (!last || item.t.time > last.t.time) last = item;
  }
  if (!first) return null;
  const span = range?.span ?? 1;
  const activeDays = range?.activeDays ?? 1;
  return <div><h3>Transfer history in this view</h3><p className="doc-line">Observed range: {timeText(range?.first ?? first.t.time, zone)} to {timeText(range?.last ?? last.t.time, zone)} across {span} {span === 1 ? 'day' : 'days'} ({activeDays} active), read in {zoneLabel(zone)}.</p>{(first === last ? [['Observed transfer',first]] : [['Earliest observed',first],['Latest observed',last]]).map(([label,f]) => <p key={label}><strong>{label}:</strong> {timeText(f.t.time, zone)}, the wallet {f.b === root ? 'received' : 'sent'} <span className="mono">{formatUnits(f.units,f.decimals)} {tokenName(f.token)}</span> {f.b === root ? 'from' : 'to'} <span className="mono" title={f.b === root ? f.a : f.b}>{short(f.b === root ? f.a : f.b)}</span>. <a className="underline" target="_blank" rel="noreferrer" href={`https://solscan.io/tx/${encodeURIComponent(f.t.sig)}`}>View transaction ↗</a></p>)}</div>;
}