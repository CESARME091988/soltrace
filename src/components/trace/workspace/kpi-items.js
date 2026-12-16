import { formatUsd } from '@/lib/trace-insights';

// The workspace figures. Pricing numbers are the ones the report already holds:
// the summary and the same analytics totals ValueMovedCard prints, so nothing is
// recalculated here and no price request is made by mounting the strip.
//
// Each item is [short label, value, note, full label]. The short label is what
// fits a narrow tile; the full label is the accessible name and the tooltip, so
// shortening a heading never loses the figure's meaning.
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

// How many tiles stay visible before the value figures fold away on narrower
// desktops. The folded tiles are never discarded, only collapsed.
export const KPI_PRIMARY = 6;

export function kpiItems(metrics, priced) {
  const totals = priced?.totals ?? null;
  const summary = priced?.summary ?? null;
  const items = [
    ['Pages', metrics.pages, 'pages read', 'Pages retrieved'],
    ['Transactions', metrics.transactions, 'unique transactions', 'Unique transactions'],
    ['Direct wallets', metrics.counterparties, 'wallets', 'Direct counterparties'],
    ['Assets', metrics.assets, 'direct assets', 'Direct assets'],
    ['Bridge calls', metrics.bridgePrograms ?? 0, 'transactions invoking a bridge program', 'Bridge program transactions'],
    ['Bridge transfers', metrics.bridgeTransfers ?? 0, bridgeNote(metrics), 'Detected bridge transfers'],
  ];
  if (totals || summary) {
    items.push(['Gross flow', formatUsd(totals ? totals.grossUsd : summary.totalUsd), 'priced value, churn included', 'Gross flow']);
    if (totals) {
      items.push(['Net movement', formatUsd(totals.netMovedUsd), 'outflow minus inflow, churn included', 'Net movement']);
      // Every category the canonical exits figure counts, including retained
      // counterparties, never just exchanges plus bridges.
      items.push(['Exits', formatUsd(totals.exitedUsd), exitsNote(totals), 'Classified exits']);
    } else {
      items.push(['Exits', formatUsd((summary.toExchangesUsd ?? 0) + (summary.toBridgesUsd ?? 0)), 'to exchanges and bridges', 'Classified exits']);
    }
    const pricedCount = totals?.pricedCount ?? summary.pricedCount ?? 0;
    const unpriced = totals?.unpricedCount ?? summary.unpricedCount ?? 0;
    const coverage = pricedCount + unpriced > 0 ? Math.round((pricedCount / (pricedCount + unpriced)) * 100) : null;
    items.push(['Price coverage', coverage === null ? '—' : `${coverage}%`, `${unpriced} unpriced`, 'Pricing coverage']);
  }
  return items;
}