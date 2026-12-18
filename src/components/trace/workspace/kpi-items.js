import { formatUsd } from '@/lib/trace-insights';
import { budgetLabel } from '@/lib/trace-model';
import { netDirection } from '@/lib/money-format';
import { financialCoverage } from '@/lib/financial-coverage';
import { count } from '@/lib/count-format';

// One intelligence strip, two levels. The primary figures are the ones a reader
// needs to understand what the investigation found; everything else stays one
// disclosure away and is never dropped.
//
// Every figure names its own scope, so two different counts can never look like
// a contradiction: "Transactions" is the ones this wallet took part in, while
// "Retrieved transactions" counts every unique transaction in the pages read.
// Pricing that does not exist prints an em dash, never zero.

const usd = value => (typeof value === 'number' && Number.isFinite(value) ? formatUsd(value) : '—');

export function kpiPrimary(metrics, priced) {
  const totals = priced?.totals ?? null;
  const summary = priced?.summary ?? null;
  const price = financialCoverage({ totals, summary });
  // Two populations are named separately, and only when the stored run holds both
  // denominators: the legs a pricing run evaluated, and the legs eligible for
  // pricing at all.
  const evaluatedText = price.items.find(item => item.id === 'evaluated')?.text ?? null;
  const overallText = price.items.find(item => item.id === 'overall')?.text ?? null;
  const gross = totals ? totals.grossUsd : summary?.totalUsd;
  const net = totals ? totals.netDrainedUsd : null;
  // Churn is value that passed through and came back. The gross figure names how
  // much of it the churn accounts for, and the net figure is stated as excluding
  // it, so the headline is never inflated by a round trip.
  const churnUsd = typeof totals?.churnUsd === 'number' ? totals.churnUsd : null;
  // A net figure reads as a direction: "Net inflow $11.24", never "−$11.24" and
  // never a loss. The signed value stays in the figure's full label.
  const netView = netDirection(net);
  const exits = totals ? totals.exitedUsd : (summary ? (summary.toExchangesUsd ?? 0) + (summary.toBridgesUsd ?? 0) : null);
  return [
    // The headline is every unique transaction analysed, so it can never be
    // smaller than the chart's peak day. The subset holding a parsed direct
    // transfer is named separately instead of replacing the total.
    { id: 'transactions', label: 'Transactions analyzed', full: 'Transactions analyzed: every unique transaction read for this wallet, whether or not it holds a parsed direct transfer', value: count(metrics.transactions), tone: 'cyan', note: Number.isFinite(metrics.subjectTransactions) && metrics.subjectTransactions !== metrics.transactions ? `${count(metrics.subjectTransactions)} with direct transfers` : null },
    { id: 'wallets', label: 'Direct wallets', full: 'Direct counterparties', value: count(metrics.counterparties), tone: 'mint' },
    { id: 'assets', label: 'Assets', full: 'Direct assets', value: count(metrics.assets), tone: 'violet' },
    { id: 'gross', label: 'Gross transfer volume', full: 'Gross transfer volume: every priced leg the subject took part in, pass-through and flash-loan churn included', value: usd(gross), tone: 'mint', note: churnUsd ? `incl. ${usd(churnUsd)} churn` : null },
    { id: 'net', label: `${netView.label} excl. churn`, full: `Net observed movement: outflow minus inflow, excluding matched pass-through and flash-loan churn. Signed value ${netView.signed}.`, value: netView.value, tone: 'cyan', note: churnUsd ? `${usd(churnUsd)} churn excluded` : null },
    { id: 'exits', label: 'Classified outbound value', full: 'Classified outbound value: bridge initiations net of verified refunds, exchanges and retained counterparties. Verified destination settlement is shown separately.', value: usd(exits), tone: 'violet' },
    // The share is over the legs a run evaluated, and it keeps its decimals: an
    // investigation with an unpriced leg never reads as 100% priced.
    { id: 'coverage', label: 'Price coverage', full: [
      evaluatedText ? `Pricing success: ${evaluatedText} evaluated` : null,
      overallText ? `Overall coverage: ${overallText} eligible` : null,
    ].filter(Boolean).join('. ') || 'Evaluated subject transfer legs that carry a historical price, over every leg evaluated', value: price.success?.text ?? '—', tone: 'muted', note: evaluatedText ? `${evaluatedText}${price.unpriced ? ` · ${count(price.unpriced)} unpriced` : ''}${overallText ? ` · overall ${overallText}` : ''}` : price.stateLabel },
  ];
}

export function kpiSecondary(metrics, priced, checkpoint) {
  const totals = priced?.totals ?? null;
  // The audit figures behind the primary ones: which legs are subject legs, which
  // are transaction context, and what was duplicated, conflicting or unresolved.
  const reconcile = totals
    ? [
      { id: 'transactionGross', label: 'Transaction gross', value: usd(totals.transactionGrossUsd) },
      { id: 'thirdParty', label: 'Third-party legs', value: count(totals.thirdPartyCount ?? 0) },
      { id: 'selfTransfers', label: 'Self transfers', value: count(totals.selfCount ?? 0) },
      { id: 'duplicates', label: 'Duplicate records', value: count(totals.duplicates ?? 0) },
      { id: 'conflicts', label: 'Conflicting legs', value: count(totals.conflictRows ?? 0) },
      { id: 'unresolved', label: 'Unresolved legs', value: count(totals.unresolved ?? 0) },
    ]
    : [];
  // The reconciliation's own counts: requests, not detected hops, so a request
  // settled over several legs is one settlement and a refunded request is never
  // a settlement.
  const bridge = priced?.bridge?.metrics ?? null;
  return [
    { id: 'pages', label: 'Pages retrieved', value: count(metrics.pages) },
    { id: 'retrieved', label: 'Transactions analyzed', value: count(metrics.transactions) },
    { id: 'subject', label: 'With direct transfers', value: count(metrics.subjectTransactions ?? metrics.transactions) },
    { id: 'legs', label: 'Transfer legs', value: count(metrics.legs) },
    ...reconcile,
    { id: 'bridgePrograms', label: 'Bridge program interactions', value: count(metrics.bridgePrograms ?? 0) },
    { id: 'bridgeTransfers', label: 'Detected bridge transfers', value: count(metrics.bridgeTransfers ?? 0) },
    { id: 'bridgeResolved', label: 'Resolved destinations', value: count(metrics.bridgeResolved ?? 0) },
    { id: 'bridgeUnresolved', label: 'Unresolved destinations', value: count(metrics.bridgeUnresolved ?? 0) },
    ...(bridge ? [
      { id: 'bridgeRequests', label: 'Bridge requests', value: count(bridge.uniqueRequests) },
      { id: 'bridgeSettled', label: 'Verified settlements', value: count(bridge.verifiedSettlements) },
      { id: 'bridgeRefunded', label: 'Refunded requests', value: count(bridge.refundedRequests + bridge.partiallyRefundedRequests) },
      { id: 'bridgeNet', label: 'Bridge net outstanding', value: usd(bridge.outboundNetUsd) },
      { id: 'bridgeUnresolvedUsd', label: 'Unresolved bridge value', value: usd(bridge.unresolvedUsd) },
    ] : []),
    { id: 'addresses', label: 'All observed addresses', value: count(metrics.addresses) },
    { id: 'excluded', label: 'Excluded lookalike transfers', value: count(metrics.excluded ?? 0) },
    { id: 'depth', label: 'Trace depth', value: metrics.depthLabel ?? null },
    { id: 'budget', label: 'Page budget', value: metrics.budget ? budgetLabel(metrics.budget) : 'No ceiling' },
    { id: 'checkpoint', label: 'Checkpoint', value: checkpoint?.text ?? null },
  ];
}