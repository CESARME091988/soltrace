// The priced-transfers CSV, as one serialization used by the export and by the
// tests. Every figure in the summary block names the population it was computed
// from, and the signed net movement is exported with its formula so a reader can
// recalculate it from the rows above.
import { transferFingerprint, transferIdentity, transferLocator } from '@/lib/transfer-identity';
import { optionalNumber } from '@/lib/number-guard';

const csvCell = value => {
  const text = value == null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const PRICED_CSV_HEADER = 'utc_time,signature,hop,token_symbol,token_name,mint,amount,price_usd,value_usd,price_source,confidence,note,from,to,direction,churn,identity,units,bridge_request,bridge_state,bridge_direction_evidence';

export function buildPricedCsv({
  rows, churn, churnInfo, totals, final, reconcile = null, bridge = null, memos = null,
}) {
  // Which request a leg carries, from the reconciliation's own leg index. A row
  // the engine did not attach to a request keeps an empty bridge column, so a
  // reader can always tell a bridge leg from a plain transfer.
  const requestOf = row => bridge?.byLocator?.get(transferLocator(row)) ?? null;
  const refundLegs = bridge?.refundLocators ?? new Set();
  const requestState = new Map((bridge?.requests ?? []).map(request => [request.id, request.state]));
  const bridgeCells = row => {
    const entry = requestOf(row);
    if (!entry) return ['', '', ''];
    const locator = transferLocator(row);
    const state = refundLegs.has(locator) ? 'refund-leg' : (requestState.get(entry.requestId) ?? entry.role);
    return [entry.requestId, state, entry.hop?.directionEvidence ?? ''];
  };
  const lines = rows.map(row => {
    const unpriced = row.confidence === 'unpriced';
    return [
      row.block_time ? new Date(row.block_time * 1000).toISOString() : '',
      row.signature,
      row.hop_index ?? '',
      row.symbol || String(row.mint ?? '').slice(0, 8),
      row.token_name ?? '',
      row.mint,
      row.amount,
      unpriced ? '' : row.price_usd,
      unpriced ? '' : row.value_usd,
      row.source ?? '',
      row.confidence,
      row.note ?? '',
      row.from_address ?? '',
      row.to_address ?? '',
      row.direction ?? 'unknown',
      churn.has(transferIdentity(row)) || row.churn ? 'yes' : 'no',
      transferFingerprint(row),
      row.units ?? '',
      ...bridgeCells(row),
    ].map(csvCell).join(',');
  });
  // An absent net is absent: a file that states "balanced" for a population with
  // no dollar figure would be inventing a zero the evidence never supported.
  const net = optionalNumber(totals.netMovedUsd);
  const summary = [
    'summary',
    `actually_exited_usd,${final.usd}`,
    `actually_exited_bridges_usd,${final.bridgesUsd}`,
    `actually_exited_bridges_count,${final.bridgeCount}`,
    `actually_exited_cex_usd,${final.exchangesUsd}`,
    `actually_exited_cex_count,${final.exchangeCount}`,
    `actually_exited_counterparties_usd,${final.counterpartiesUsd}`,
    `not_traced_further_usd,${final.notTracedUsd}`,
    `not_traced_further_count,${final.notTracedCount}`,
    `flash_loan_churn_usd,${churnInfo.usd}`,
    `flash_loan_churn_transactions,${churnInfo.txCount}`,
    `flash_loan_churn_legs,${churnInfo.legs}`,
    // The signed figure, its formula, and the direction it reads as.
    `net_value_moved_incl_churn_usd,${net ?? ''}`,
    'net_movement_formula,outflow_minus_inflow',
    `net_movement_direction,${net == null ? 'unknown' : net > 0 ? 'outflow' : net < 0 ? 'inflow' : 'balanced'}`,
    // Subject-only, churn included.
    `gross_flow_incl_churn_usd,${totals.grossUsd}`,
    `subject_gross_incl_churn_usd,${totals.subjectGrossUsd}`,
    `subject_sent_incl_churn_usd,${totals.movedOutUsd}`,
    `subject_received_incl_churn_usd,${totals.movedInUsd}`,
    // Subject-only, churn excluded.
    `net_value_out_excl_churn_usd,${totals.netOutUsd}`,
    `value_received_excl_churn_usd,${totals.receivedUsd}`,
    `net_drained_excl_churn_usd,${totals.netDrainedUsd}`,
    // Transaction-wide, every leg whatever its endpoints.
    `transaction_gross_incl_churn_usd,${totals.transactionGrossUsd}`,
    `third_party_legs,${totals.thirdPartyCount}`,
    `third_party_usd,${totals.thirdPartyUsd}`,
    `self_transfer_legs,${totals.selfCount}`,
    `self_transfer_usd,${totals.selfUsd}`,
    `unknown_direction_legs,${totals.unknownCount}`,
    // The denominators of every subject dollar and of the coverage figure.
    `subject_priced_legs,${totals.pricedCount}`,
    `subject_unpriced_legs,${totals.unpricedCount}`,
    `transaction_priced_legs,${totals.transactionPricedCount}`,
    `transaction_unpriced_legs,${totals.transactionUnpricedCount}`,
    `priced_transfers,${totals.pricedCount}`,
    `unpriced_transfers,${totals.unpricedCount}`,
    `duplicate_records,${reconcile?.duplicates ?? totals.duplicates ?? 0}`,
    `conflicting_legs,${reconcile?.conflictRows ?? totals.conflictRows ?? 0}`,
    `unresolved_legs,${reconcile?.unresolved ?? totals.unresolved ?? 0}`,
    `stored_records,${reconcile?.stored ?? totals.stored ?? rows.length}`,
    // What the rows above are, and what they deliberately are not: a transfer
    // whose association is unverified and a transfer whose valuations contradict
    // each other are held out of every confirmed figure.
    'row_population,confirmed',
    `confirmed_transfers,${totals.confirmedTransfers ?? rows.length}`,
    `unresolved_potential_legs,${totals.unresolvedCount ?? 0}`,
    `unresolved_potential_usd,${totals.unresolvedPotentialUsd ?? 0}`,
    `valuation_conflict_legs,${totals.valuationConflictCount ?? 0}`,
    `valuation_conflict_low_usd,${totals.valuationConflictLowUsd ?? ''}`,
    `valuation_conflict_high_usd,${totals.valuationConflictHighUsd ?? ''}`,
    // The bridge population behind the exit figures: requests, not hops, and the
    // net outstanding value after verified refunds.
    ...(bridge ? [
      `bridge_requests,${bridge.metrics.uniqueRequests}`,
      `bridge_verified_settlements,${bridge.metrics.verifiedSettlements}`,
      `bridge_refunded_requests,${bridge.metrics.refundedRequests + bridge.metrics.partiallyRefundedRequests}`,
      `bridge_unresolved_requests,${bridge.metrics.unresolvedRequests}`,
      `bridge_initiated_usd,${bridge.metrics.outboundUsd}`,
      `bridge_refunded_usd,${bridge.metrics.outboundRefundedUsd}`,
      `bridge_net_outstanding_usd,${bridge.metrics.outboundNetUsd}`,
      `bridge_settled_usd,${bridge.metrics.outboundSettledUsd}`,
    ] : []),
  ];
  // Include memo-only transactions without adding fake transfer legs. The fixed
  // label keeps on-chain text from becoming an executable spreadsheet formula.
  for (const [signature, text] of memos ?? []) summary.push(`memo_${signature},${csvCell(text.replace(/\r?\n|\r/g, '\\n'))}`);
  return { csv: [PRICED_CSV_HEADER, ...lines, '', ...summary].join('\n'), count: rows.length };
}

// Parse an exported CSV back into its rows and summary, so a test (or a reader)
// can recalculate the totals from the file itself.
export function parsePricedCsv(csv) {
  const cells = line => {
    const out = [];
    let value = '';
    let quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      if (quoted) {
        if (char === '"' && line[index + 1] === '"') { value += '"'; index += 1; }
        else if (char === '"') quoted = false;
        else value += char;
      } else if (char === '"') quoted = true;
      else if (char === ',') { out.push(value); value = ''; }
      else value += char;
    }
    out.push(value);
    return out;
  };
  const lines = String(csv ?? '').split('\n').filter(line => line !== '');
  const header = cells(lines[0] ?? '');
  const rows = [];
  const summary = {};
  for (const line of lines.slice(1)) {
    const parts = cells(line);
    if (parts[0] === 'summary') continue;
    if (parts.length !== header.length) { summary[parts[0]] = parts[1] ?? ''; continue; }
    const row = {};
    header.forEach((key, index) => { row[key] = parts[index]; });
    rows.push(row);
  }
  return { header, rows, summary };
}