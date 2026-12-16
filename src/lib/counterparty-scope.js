// One valuation basis for every counterparty figure in the workspace.
//
// The pricing engine stores one row per transfer leg (signature + instruction
// index), priced or explicitly unpriced. This module reads exactly those rows:
// it never re-prices, never estimates, and never mixes a historical value with a
// current one. Direction, counts and token amounts stay on the evidence side of
// the report; every dollar figure here comes from the priced side, so a share
// and its denominator are always the same transfer population.
import { isPriced, transferKey } from '@/lib/value-moved-analytics';
import { directionOf } from '@/lib/transfer-identity';

// The five-way relationship with the subject, shared with the price index and the
// totals so one transfer cannot be "out" in one surface and "peer" in another.
export { directionOf };

const round2 = value => Math.round(value * 100) / 100;

// Per-address totals over the subject's own legs, churn-free, with the priced
// and unpriced legs counted separately so a percentage can state its coverage.
export function summarizeCounterparties(rows, wallet, { churn = new Set(), keyOf = transferKey } = {}) {
  const byAddress = new Map();
  const scope = {
    inUsd: 0, outUsd: 0, priced: 0, unpriced: 0, count: 0,
    pricedIn: 0, pricedOut: 0, unpricedIn: 0, unpricedOut: 0,
    churnExcluded: 0, peerExcluded: 0, failedExcluded: 0, selfExcluded: 0, unknownExcluded: 0,
  };
  for (const row of rows ?? []) {
    if (row.failed) { scope.failedExcluded += 1; continue; }
    const direction = directionOf(row, wallet);
    // A transfer between two counterparties is context for the trace, not value
    // the subject moved, so it is never in a counterparty figure. A transfer from
    // the subject to itself moves no value between parties, and a leg with a
    // missing endpoint cannot name a counterparty at all.
    if (direction === 'peer') { scope.peerExcluded += 1; continue; }
    if (direction === 'self') { scope.selfExcluded += 1; continue; }
    if (direction === 'unknown') { scope.unknownExcluded += 1; continue; }
    // A round trip is the same funds returning, not value moved.
    if (churn.has(keyOf(row))) { scope.churnExcluded += 1; continue; }
    const address = direction === 'out' ? row.to_address : row.from_address;
    if (!address) continue;
    const entry = byAddress.get(address) ?? {
      address, inUsd: 0, outUsd: 0, pricedIn: 0, pricedOut: 0, unpricedIn: 0, unpricedOut: 0,
      inCount: 0, outCount: 0, count: 0, first: null, last: null,
    };
    entry.count += 1;
    if (direction === 'out') entry.outCount += 1; else entry.inCount += 1;
    const time = Number(row.block_time) || 0;
    if (time) {
      entry.first = entry.first === null ? time : Math.min(entry.first, time);
      entry.last = entry.last === null ? time : Math.max(entry.last, time);
    }
    if (isPriced(row)) {
      const value = Number(row.value_usd) || 0;
      if (direction === 'out') { entry.outUsd += value; entry.pricedOut += 1; scope.outUsd += value; scope.pricedOut += 1; }
      else { entry.inUsd += value; entry.pricedIn += 1; scope.inUsd += value; scope.pricedIn += 1; }
      scope.priced += 1;
    } else if (direction === 'out') { entry.unpricedOut += 1; scope.unpricedOut += 1; scope.unpriced += 1; }
    else { entry.unpricedIn += 1; scope.unpricedIn += 1; scope.unpriced += 1; }
    scope.count += 1;
    byAddress.set(address, entry);
  }
  for (const entry of byAddress.values()) {
    entry.inUsd = round2(entry.inUsd);
    entry.outUsd = round2(entry.outUsd);
  }
  return {
    byAddress,
    scope: {
      basis: 'historical',
      inUsd: round2(scope.inUsd),
      outUsd: round2(scope.outUsd),
      denominator: round2(scope.inUsd + scope.outUsd),
      priced: scope.priced,
      unpriced: scope.unpriced,
      count: scope.count,
      pricedIn: scope.pricedIn,
      pricedOut: scope.pricedOut,
      unpricedIn: scope.unpricedIn,
      unpricedOut: scope.unpricedOut,
      coverage: scope.count ? Math.round((scope.priced / scope.count) * 100) : null,
      churnExcluded: scope.churnExcluded,
      peerExcluded: scope.peerExcluded,
      selfExcluded: scope.selfExcluded,
      unknownExcluded: scope.unknownExcluded,
      failedExcluded: scope.failedExcluded,
    },
  };
}

// A historical counterparty array is only eligible when the scope that produced it
// is present and compatible. A populated array on its own is not a pricing run, so
// the ranking never reads dollars from one: it falls back to the evidence its own
// entries carry and says the scope was rejected.
export function historicalScope(scope, peers = 0) {
  if (!scope || typeof scope !== 'object' || scope.basis !== 'historical') return null;
  const priced = Number(scope.priced);
  const count = Number(scope.count);
  const denominator = Number(scope.denominator);
  if (!Number.isFinite(priced) || priced < 0) return null;
  if (!Number.isFinite(count) || count < priced) return null;
  if (!Number.isFinite(denominator) || denominator < 0) return null;
  // The scope describes legs; it can never describe fewer legs than the array has
  // addresses, so an array from another run is refused rather than mixed in.
  if (peers > 0 && count < peers) return null;
  return { ...scope, basis: 'historical' };
}