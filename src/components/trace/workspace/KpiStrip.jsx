import { formatUsd } from '@/lib/trace-insights';

// The overview strip: each figure printed once, with the scope it belongs to.
export default function KpiStrip({ metrics, priced }) {
  const summary = priced?.summary ?? null;
  const coverage = summary && summary.pricedCount + summary.unpricedCount > 0
    ? Math.round((summary.pricedCount / (summary.pricedCount + summary.unpricedCount)) * 100)
    : null;
  const items = [
    ['Pages retrieved', metrics.pages, 'pages read'],
    ['Unique transactions', metrics.transactions, 'transactions'],
    ['Direct counterparties', metrics.counterparties, 'wallets'],
    ['Direct assets', metrics.assets, 'assets'],
    ['Bridge activity', metrics.bridgeTransfers, 'bridge transfers'],
  ];
  if (summary) {
    items.push(['Gross flow', formatUsd(summary.totalUsd), 'priced value']);
    items.push(['Classified exits', formatUsd((summary.toExchangesUsd ?? 0) + (summary.toBridgesUsd ?? 0)), 'to exchanges and bridges']);
    items.push(['Pricing coverage', coverage === null ? '—' : `${coverage}%`, `${summary.unpricedCount} unpriced`]);
  }
  return <dl className="ws-kpis" aria-label="Investigation overview">
    {items.map(([label, value, note]) => <div key={label} className="ws-kpi">
      <dt>{label}</dt>
      <dd className="mono">{value}</dd>
      <span className="ws-kpi-note">{note}</span>
    </div>)}
  </dl>;
}