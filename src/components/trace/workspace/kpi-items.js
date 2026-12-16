import { formatUsd } from '@/lib/trace-insights';
import { budgetLabel } from '@/lib/trace-model';

// One intelligence strip, two levels. The primary figures are the ones a reader
// needs to understand what the investigation found; everything else stays one
// disclosure away and is never dropped.
//
// Every figure names its own scope, so two different counts can never look like
// a contradiction: "Transactions" is the ones this wallet took part in, while
// "Retrieved transactions" counts every unique transaction in the pages read.
// Pricing that does not exist prints an em dash, never zero.

const usd = value => (typeof value === 'number' && Number.isFinite(value) ? formatUsd(value) : '—');

const coverage = priced => {
  const totals = priced?.totals ?? null;
  const summary = priced?.summary ?? null;
  const pricedCount = totals?.pricedCount ?? summary?.pricedCount;
  const unpriced = totals?.unpricedCount ?? summary?.unpricedCount;
  if (typeof pricedCount !== 'number' || typeof unpriced !== 'number') return null;
  const total = pricedCount + unpriced;
  if (!total) return null;
  return { percent: Math.round((pricedCount / total) * 100), unpriced, priced: pricedCount, total };
};

export function kpiPrimary(metrics, priced) {
  const totals = priced?.totals ?? null;
  const summary = priced?.summary ?? null;
  const price = coverage(priced);
  const gross = totals ? totals.grossUsd : summary?.totalUsd;
  const net = totals ? totals.netMovedUsd : null;
  const exits = totals ? totals.exitedUsd : (summary ? (summary.toExchangesUsd ?? 0) + (summary.toBridgesUsd ?? 0) : null);
  return [
    { id: 'transactions', label: 'Transactions', full: 'Transactions involving this wallet', value: metrics.subjectTransactions ?? metrics.transactions, tone: 'cyan' },
    { id: 'wallets', label: 'Direct wallets', full: 'Direct counterparties', value: metrics.counterparties, tone: 'mint' },
    { id: 'assets', label: 'Assets', full: 'Direct assets', value: metrics.assets, tone: 'violet' },
    { id: 'gross', label: 'Gross flow', full: 'Gross priced flow, churn included', value: usd(gross), tone: 'mint' },
    { id: 'net', label: 'Net movement', full: 'Outflow minus inflow, churn included', value: usd(net), tone: 'cyan' },
    { id: 'exits', label: 'Classified exits', full: 'Classified exits: exchanges, bridges and retained counterparties', value: usd(exits), tone: 'violet' },
    { id: 'coverage', label: 'Price coverage', full: 'Priced transfer legs divided by all priced and unpriced legs', value: price ? `${price.percent}%` : '—', tone: 'muted', note: price ? `${price.priced} of ${price.total} legs priced · ${price.unpriced} unpriced` : 'not priced yet' },
  ];
}

export function kpiSecondary(metrics, priced, checkpoint) {
  return [
    { id: 'pages', label: 'Pages retrieved', value: metrics.pages },
    { id: 'retrieved', label: 'Retrieved transactions', value: metrics.transactions },
    { id: 'legs', label: 'Transfer legs', value: metrics.legs },
    { id: 'bridgePrograms', label: 'Bridge program interactions', value: metrics.bridgePrograms ?? 0 },
    { id: 'bridgeTransfers', label: 'Detected bridge transfers', value: metrics.bridgeTransfers ?? 0 },
    { id: 'bridgeResolved', label: 'Resolved destinations', value: metrics.bridgeResolved ?? 0 },
    { id: 'bridgeUnresolved', label: 'Unresolved destinations', value: metrics.bridgeUnresolved ?? 0 },
    { id: 'addresses', label: 'All observed addresses', value: metrics.addresses },
    { id: 'excluded', label: 'Excluded lookalike transfers', value: metrics.excluded ?? 0 },
    { id: 'depth', label: 'Trace depth', value: metrics.depthLabel ?? null },
    { id: 'budget', label: 'Page budget', value: metrics.budget ? budgetLabel(metrics.budget) : 'No ceiling' },
    { id: 'checkpoint', label: 'Checkpoint', value: checkpoint?.text ?? null },
  ];
}