import { formatUnits } from '@/components/Amount';
import { short, tokenName, utc } from '@/lib/trace-model';

export default function WalletChronology({ peers, root }) {
  let first, last;
  for (const peer of peers.values()) for (const dir of ['in','out']) for (const item of peer[dir]) {
    if (!(item.t.time > 0)) continue;
    if (!first || item.t.time < first.t.time) first = item;
    if (!last || item.t.time > last.t.time) last = item;
  }
  if (!first) return null;
  return <div><h3>Transfer history in this view</h3>{(first === last ? [['Observed transfer',first]] : [['Earliest observed',first],['Latest observed',last]]).map(([label,f]) => <p key={label}><strong>{label}:</strong> {utc(f.t.time)}, the wallet {f.b === root ? 'received' : 'sent'} <span className="mono">{formatUnits(f.units,f.decimals)} {tokenName(f.token)}</span> {f.b === root ? 'from' : 'to'} <span className="mono" title={f.b === root ? f.a : f.b}>{short(f.b === root ? f.a : f.b)}</span>. <a className="underline" target="_blank" rel="noreferrer" href={`https://solscan.io/tx/${encodeURIComponent(f.t.sig)}`}>View transaction ↗</a></p>)}</div>;
}