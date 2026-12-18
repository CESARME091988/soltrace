import Amount from '@/components/Amount';
import { short } from '@/lib/trace-model';
import { timeText, zoneLabel } from '@/lib/trace-time';

const number = new Intl.NumberFormat('en-US');
const n = value => number.format(value);
const percent = (count, total) => `${Math.round(count / total * 100)}%`;

// range is the shared first-seen, last-seen and day count from the same transfer
// list the transfer history reads, so the two cards always agree.
export default function TraceFindings({ findings: f, transactionsAnalyzed = f.transactions, partial, range = null, zone = 'utc' }) {
  const count = f.incoming + f.outgoing;
  const net = f.solIn - f.solOut;
  const headline = !count ? 'No direct transfers were identified in the retrieved activity.'
    : f.incoming === f.outgoing ? 'Incoming and outgoing transfers were balanced by count.'
      : `The wallet ${f.incoming > f.outgoing ? 'received' : 'sent'} more often than it ${f.incoming > f.outgoing ? 'sent' : 'received'}.`;
  return <section aria-labelledby="wallet-findings-title" className="space-y-3">
    <div><small>OBSERVED PATTERNS</small><h2 id="wallet-findings-title">Wallet activity analysis</h2></div>
    <p><strong>Transactions analyzed: {n(transactionsAnalyzed)}</strong>{partial ? ' (partial trace)' : ''}</p>
    {f.transfersFound !== transactionsAnalyzed && <p className="text-xs text-muted-foreground">{n(f.transfersFound)} with direct transfers</p>}
    <p>{headline}</p>
    {count > 0 && <div className="grid gap-3 sm:grid-cols-2">
      <div className="border p-4"><h3 className="font-semibold">Transfer direction and assets</h3>
        <p>{n(f.incoming)} incoming and {n(f.outgoing)} outgoing transfers across {n(f.assets)} distinct assets. Direct transfers appeared in {n(f.transfersFound)} transactions; a transaction can contain multiple transfers.</p>
        {(f.solIn > 0n || f.solOut > 0n) && <p>Native SOL transfer net: <Amount units={net.toString()} /> ({net > 0n ? 'net received' : net < 0n ? 'net sent' : 'balanced'}). This excludes fees and is not a wallet balance.</p>}</div>
      <div className="border p-4"><h3 className="font-semibold">Counterparty concentration</h3>
        <p>{n(f.peers.size)} direct counterparties; {n(f.repeated)} appeared in more than one transaction. The busiest address, <a className="font-mono underline" href={`https://solscan.io/account/${encodeURIComponent(f.topPeer[0])}`} target="_blank" rel="noreferrer" title={f.topPeer[0]}>{short(f.topPeer[0])} ↗</a>, accounted for {percent(f.topPeer[1], count)} of direct transfers by count.</p></div>
    </div>}
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="border p-4"><h3 className="font-semibold">Timing</h3>
        <p>{range ? <>The busiest {zoneLabel(zone)} date was <span className="font-mono">{range.peak[0]}</span>, with {n(range.peak[1])} of {n(range.count)} dated transfers. Activity was recorded on {n(range.activeDays)} {zoneLabel(zone)} {range.activeDays === 1 ? 'date' : 'dates'} across {n(range.span)} {range.span === 1 ? 'day' : 'days'}, from {timeText(range.first, zone)} to {timeText(range.last, zone)}.</> : 'No usable timestamps were available for the traced wallet.'}</p></div>
      <div className="border p-4"><h3 className="font-semibold">Transaction activity</h3>
        <p>{n(f.swaps)} successful transactions were labeled as swaps; {n(f.failed)} transactions failed. {f.source ? <>{f.source[0].replaceAll('_', ' ')} was the most frequent parsed source ({n(f.source[1])} of {n(f.labeled)} labeled successful transactions).</> : 'No successful transactions had a recognized source label.'}</p></div>
    </div>
    <p>These patterns describe the retrieved activity. They do not establish wallet ownership, intent, or illicit activity.</p>
  </section>;
}