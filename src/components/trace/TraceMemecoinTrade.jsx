import Amount from '@/components/Amount';
import { short, utc } from '@/lib/trace-model';
import { quoteSymbols } from '@/lib/trace-memecoin';

export default function TraceMemecoinTrade({ trade }) {
  const buy = trade.side === 'buy';
  return <li className="border-t py-3">
    <div className="flex flex-wrap justify-between gap-2">
      <strong>{buy ? 'Buy' : 'Sell'} · {trade.venue}</strong>
      <a className="font-mono text-sm" href={`https://solscan.io/tx/${encodeURIComponent(trade.sig)}`} target="_blank" rel="noreferrer" title={trade.sig}>{short(trade.sig)} ↗</a>
    </div>
    <p>{buy ? 'Received' : 'Sent'} <Amount units={trade.size.units} decimals={trade.size.decimals} symbol="tokens"/> · {trade.evidence === 'balance' ? (buy ? 'Net outflow' : 'Net inflow') : (buy ? 'Spent' : 'Received')} <Amount units={trade.quote.units} decimals={trade.quote.decimals} symbol={quoteSymbols[trade.quote.token]}/></p>
    <p className="text-xs text-muted-foreground">{utc(trade.time)} · {trade.evidence === 'balance' ? 'Inferred from net balance changes, which can include rent or other movements' : 'Parsed swap'}</p>
  </li>;
}