import { formatUsd } from '@/lib/trace-insights';

// The workspace figures. Pricing numbers are the ones the report already holds:
// the summary and the same analytics totals ValueMovedCard prints, so nothing is
// recalculated here and no price request is made by mounting the strip.
const bridgeNote = metrics => {
  if (metrics.bridgeUnresolved == null) return 'detected in the retrieved pages';
  const resolved = metrics.bridgeResolved ?? 0;
  return `${resolved} destination${resolved === 1 ? '' : 's'} resolved · ${metrics.bridgeUnresolved} unresolved`;
};

const exitsNote = totals => [
  `bridges ${formatUsd(totals.exitedBridgesUsd ?? 0)}`,
  `CEX ${formatUsd(totals.exitedExchangesUsd ?? 0)}`,
  `counterparties ${formatUsd(totals.exitedCounterpartiesUsd ?? 0)}`,
].join(' · ');

export function kpiItems(metrics, priced) {
  const totals = priced?.totals ?? null;
  const summary = priced?.summary ?? null;
  const items = [
    ['Pages retrieved', metrics.pages, 'pages read'],
    ['Unique transactions', metrics.transactions, 'transactions'],
    ['Direct counterparties', metrics.counterparties, 'wallets'],
    ['Direct assets', metrics.assets, 'assets'],
    ['Bridge program transactions', metrics.bridgePrograms ?? 0, 'transactions invoking a bridge program'],
    ['Detected bridge transfers', metrics.bridgeTransfers ?? 0, bridgeNote(metrics)],
  ];
  if (totals || summary) {
    items.push(['Gross flow', formatUsd(totals ? totals.grossUsd : summary.totalUsd), 'priced value, churn included']);
    if (totals) {
      items.push(['Net movement', formatUsd(totals.netMovedUsd), 'outflow minus inflow, churn included']);
      // Every category the canonical exits figure counts, including retained
      // counterparties, never just exchanges plus bridges.
      items.push(['Classified exits', formatUsd(totals.exitedUsd), exitsNote(totals)]);
    } else {
      items.push(['Classified exits', formatUsd((summary.toExchangesUsd ?? 0) + (summary.toBridgesUsd ?? 0)), 'to exchanges and bridges']);
    }
    const pricedCount = totals?.pricedCount ?? summary.pricedCount ?? 0;
    const unpriced = totals?.unpricedCount ?? summary.unpricedCount ?? 0;
    const coverage = pricedCount + unpriced > 0 ? Math.round((pricedCount / (pricedCount + unpriced)) * 100) : null;
    items.push(['Pricing coverage', coverage === null ? '—' : `${coverage}%`, `${unpriced} unpriced`]);
  }
  return items;
}