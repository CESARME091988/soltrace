// Bridge exit reconciliation.
//
// A bridge hop is what the transaction evidence shows the bridge program moved.
// A priced transfer leg is what the financial engine values. This module joins
// the two by evidence — transaction identity, asset identity, direction and the
// leg's own amount — so a bridge deposit is classified as a bridge deposit even
// when the account that received it carries no label and is not a registry
// program address.
//
// It also keeps the lifecycle of each request apart instead of collapsing it
// into one "exited" figure: an initiation, a destination settlement, a refund and
// an unresolved request are four different statements about the same funds.
//
// Pure functions, no I/O: the server and the tests run the same code.
import { directionOf, transferLocator } from '@/lib/transfer-identity';

const WRAPPED_SOL = 'So11111111111111111111111111111111111111112';

// Native SOL, wrapped SOL and a row already symbolised as SOL are one asset.
export const rowAssetKey = row => (row?.mint === 'SOL' || row?.mint === WRAPPED_SOL || row?.symbol === 'SOL'
  ? 'SOL'
  : String(row?.mint ?? ''));

const usdOf = row => (row?.confidence === 'unpriced' ? 0 : Number(row?.value_usd) || 0);
const human = (units, decimals) => {
  const value = Number(units);
  if (!Number.isFinite(value)) return 0;
  return value / 10 ** (Number.isInteger(decimals) ? decimals : 0);
};
const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

// A bridge request's own identifier: the provider's order when one was decoded,
// otherwise the transaction that initiated it. Two legs of one request keep one
// id, so they are never counted as two settlements.
export const requestIdOf = hop => hop?.bridgeOrderId || hop?.order?.id || `${hop?.bridgeId}:${hop?.signature}`;

// The transfer legs a hop carries: same transaction, same asset, same direction,
// and the amount closest to the hop's own movement. Equal-sized legs are all
// kept, because one request can settle over several legs.
export function hopLegs(hop, rows, wallet) {
  if (!hop || hop.direction === 'unresolved') return [];
  const candidates = (rows ?? []).filter(row => String(row.signature ?? row.sig ?? '') === hop.signature
    && rowAssetKey(row) === hop.assetKey
    && (row.direction ?? directionOf(row, wallet)) === hop.direction);
  if (!candidates.length) return [];
  const target = human(hop.units, hop.decimals);
  // The hop's own balance movement includes the fee legs beside the transfer, so
  // a leg is accepted when it answers the movement within one percent.
  const tolerance = Math.max(1e-9, Math.abs(target) * 0.01);
  const single = candidates.find(row => Math.abs((Number(row.amount) || 0) - target) <= tolerance);
  if (single) {
    const size = Number(single.amount) || 0;
    return candidates.filter(row => Math.abs((Number(row.amount) || 0) - size) <= Math.max(1e-9, Math.abs(size) * 1e-9));
  }
  // One request can settle over several legs: take the largest first and stop
  // when their sum answers the hop's own movement.
  const ordered = [...candidates].sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
  const picked = [];
  let sum = 0;
  for (const row of ordered) {
    picked.push(row);
    sum += Number(row.amount) || 0;
    if (Math.abs(sum - target) <= tolerance) return picked;
    if (sum > target + tolerance) return [];
  }
  return [];
}

// Every priced leg a hop carries, keyed by the leg's own locator. A leg that
// carries a bridge hop is a bridge leg: it is never churn, and it is never
// treated as a plain counterparty payment.
export function hopLegIndex(hops, rows, wallet) {
  const byLocator = new Map();
  const bySignature = new Map();
  for (const hop of hops ?? []) {
    const list = bySignature.get(hop.signature) ?? [];
    list.push(hop);
    bySignature.set(hop.signature, list);
    for (const row of hopLegs(hop, rows, wallet)) {
      const locator = transferLocator(row);
      if (!byLocator.has(locator)) {
        byLocator.set(locator, {
          hop,
          requestId: requestIdOf(hop),
          bridgeId: hop.bridgeId,
          bridgeName: hop.bridgeName,
          role: hop.direction === 'out' ? 'initiation' : 'arrival',
        });
      }
    }
  }
  return { byLocator, bySignature };
}

// A refund is verified, never guessed.
//
// The returning leg must arrive after the initiation, in the same asset, from the
// account that received the deposit or carrying the provider's own request id.
// Amount and time alone never associate two transfers, and neither does a shared
// deposit account on its own: a solver account pays out many unrelated transfers,
// so the size has to answer the outstanding request as well. A full refund lands
// within the same five percent the round-trip rule uses; a partial refund is a
// single verified return of at least a tenth of the request. Nothing can be
// refunded twice: the accepted legs are bounded by what is outstanding.
const REFUND_TOLERANCE = 0.05;
const PARTIAL_FLOOR = 0.10;

export function matchRefunds(request, arrivals) {
  const ordered = (arrivals ?? [])
    .filter(row => (Number(row.block_time) || 0) >= (Number(request.time) || 0)
      && rowAssetKey(row) === request.assetKey
      && ((request.depositAccount && String(row.from_address ?? '') === request.depositAccount)
        || (request.orderId && String(row.orderId ?? '') === request.orderId)))
    .sort((a, b) => (Number(a.block_time) || 0) - (Number(b.block_time) || 0));
  const total = request.humanUnits;
  if (!(total > 0)) return [];
  let outstanding = total;
  const matched = [];
  for (const row of ordered) {
    const units = Number(row.amount) || 0;
    if (units <= 0 || units > outstanding * (1 + REFUND_TOLERANCE)) continue;
    const linked = !!request.orderId && String(row.orderId ?? '') === request.orderId;
    const full = Math.abs(units - outstanding) <= outstanding * REFUND_TOLERANCE;
    const partial = !matched.length && units >= total * PARTIAL_FLOOR;
    if (!linked && !full && !partial) continue;
    matched.push(row);
    outstanding = Math.max(0, outstanding - units);
    if (outstanding <= total * 1e-6) break;
  }
  return matched;
}

const stateOf = ({ request, initiatedUsd, refundedUsd, hop, legs }) => {
  if (hop.direction === 'unresolved') return 'unresolved';
  if (hop.status === 'failed') return 'failed';
  if (!legs.length) return 'unresolved';
  const tolerance = Math.max(0.01, initiatedUsd * 1e-6);
  if (refundedUsd > 0 && refundedUsd >= initiatedUsd - tolerance) return 'refunded';
  if (refundedUsd > 0) return 'partially-refunded';
  if (hop.enrichment === 'resolved' || hop.enrichment === 'likely') return 'settled';
  if (hop.status === 'settled' || hop.status === 'success' || hop.destTxHash) return 'settled';
  // A provider record that exists but reports nothing yet is pending; a deposit
  // with no record at all is an initiation and nothing more.
  return hop.bridgeOrderId || hop.order?.id ? 'pending' : 'initiated';
};

// One request per detected hop. The figures are computed from the priced legs the
// hop carries, so a request with no priced leg is counted as unresolved instead
// of being valued at zero.
export function reconcileBridges({ hops = [], rows = [], wallet } = {}) {
  const { byLocator, bySignature } = hopLegIndex(hops, rows, wallet);
  const arrivals = (rows ?? []).filter(row => (row.direction ?? directionOf(row, wallet)) === 'in');
  const requests = [];
  for (const hop of hops ?? []) {
    const id = requestIdOf(hop);
    const legs = hopLegs(hop, rows, wallet);
    const initiatedUsd = round(legs.reduce((sum, row) => sum + usdOf(row), 0));
    const depositAccount = hop.direction === 'out' ? String(hop.program ?? hop.destAddress ?? '') : '';
    const request = {
      id,
      bridgeId: hop.bridgeId,
      bridgeName: hop.bridgeName,
      signature: hop.signature,
      time: hop.time,
      direction: hop.direction,
      assetKey: hop.assetKey ?? '',
      units: hop.units ?? '',
      decimals: hop.decimals ?? 0,
      depositAccount,
      orderId: hop.bridgeOrderId ?? '',
      legLocators: legs.map(row => transferLocator(row)),
      initiatedUsd,
      humanUnits: human(hop.units, hop.decimals),
    };
    const refunds = hop.direction === 'out' ? matchRefunds(request, arrivals) : [];
    const refundedUsd = round(refunds.reduce((sum, row) => sum + usdOf(row), 0));
    const state = stateOf({ request, initiatedUsd, refundedUsd, hop, legs });
    requests.push({
      ...request,
      refundLegLocators: refunds.map(row => transferLocator(row)),
      refundedUsd,
      netOutstandingUsd: round(Math.max(0, initiatedUsd - refundedUsd)),
      settledUsd: state === 'settled' ? initiatedUsd : 0,
      state,
      directionEvidence: hop.directionEvidence ?? '',
    });
  }

  const states = requests.reduce((counts, request) => {
    counts[request.state] = (counts[request.state] ?? 0) + 1;
    return counts;
  }, {});
  const signatures = new Set(requests.map(request => request.signature));
  const initiations = requests.filter(request => request.direction === 'out');
  const legLocators = new Set(requests.flatMap(request => request.legLocators));
  const metrics = {
    // A transaction that touched a bridge at all.
    bridgeTransactions: signatures.size,
    // Transactions that started a request.
    initiationTransactions: new Set(initiations.map(request => request.signature)).size,
    // Transfer legs carrying a request. Several legs are one request.
    transferLegs: legLocators.size,
    // Distinct requests, however many legs or transactions each used.
    uniqueRequests: requests.length,
    verifiedSettlements: states.settled ?? 0,
    refundedRequests: states.refunded ?? 0,
    partiallyRefundedRequests: states['partially-refunded'] ?? 0,
    initiatedRequests: states.initiated ?? 0,
    pendingRequests: states.pending ?? 0,
    unresolvedRequests: states.unresolved ?? 0,
    failedRequests: states.failed ?? 0,
    initiatedUsd: round(requests.reduce((sum, request) => sum + request.initiatedUsd, 0)),
    refundedUsd: round(requests.reduce((sum, request) => sum + request.refundedUsd, 0)),
    netOutstandingUsd: round(requests.reduce((sum, request) => sum + request.netOutstandingUsd, 0)),
    // Outbound only. An inbound arrival is a request too, but its value is not
    // value that left the subject, so it never enters an exit figure.
    outboundUsd: round(initiations.reduce((sum, request) => sum + request.initiatedUsd, 0)),
    outboundRefundedUsd: round(initiations.reduce((sum, request) => sum + request.refundedUsd, 0)),
    outboundNetUsd: round(initiations.reduce((sum, request) => sum + request.netOutstandingUsd, 0)),
    outboundSettledUsd: round(initiations.reduce((sum, request) => sum + request.settledUsd, 0)),
    settledUsd: round(requests.reduce((sum, request) => sum + request.settledUsd, 0)),
    unresolvedUsd: round(requests
      .filter(request => request.state === 'unresolved')
      .reduce((sum, request) => sum + request.initiatedUsd, 0)),
  };
  // The legs a verified refund actually used, so the financial engine nets
  // exactly those and nothing else.
  const refundLocators = new Set(requests.flatMap(request => request.refundLegLocators));
  return { requests, metrics, byLocator, bySignature, refundLocators };
}

export const BRIDGE_STATES = ['initiated', 'pending', 'settled', 'refunded', 'partially-refunded', 'failed', 'unresolved'];