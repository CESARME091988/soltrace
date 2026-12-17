// Bridge exit reconciliation.
//
// A bridge hop is what the transaction evidence shows the bridge program moved.
// A priced transfer leg is what the financial engine values. This module joins
// them by evidence, never by a matching number alone:
//
//   1. Request identity. One canonical id per request, so the same hop supplied
//      twice is one request and two orders in one transaction stay two.
//   2. Asset roles. A transaction can fund in one asset, swap through others and
//      deposit a third. The deposit is the terminal leg of an asset chain,
//      corroborated by a same-asset return; a native balance change never
//      establishes the deposit asset on its own.
//   3. Refund allocation. One global ledger over every refund candidate leg, each
//      with a finite available quantity consumed once, allocated by evidence
//      priority and deterministic ordering.
//   4. Settlement confidence. A probable destination is never a verified
//      settlement.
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
const relative = (a, b) => {
  const base = Math.max(Math.abs(a), Math.abs(b));
  return base === 0 ? 0 : Math.abs(a - b) / base;
};

// A row's own quantity, in whole units, and its raw units when they were stored.
export const quantityOf = row => ({
  human: Number(row?.amount) || 0,
  units: row?.units == null ? null : String(row.units),
  assetKey: rowAssetKey(row),
});

// Exact quantity comparison inside one asset: raw units when both rows carry
// them, otherwise a relative comparison. Quantities of different assets are
// never compared.
export function sameQuantity(a, b, tolerance = 1e-6) {
  if (a.assetKey !== b.assetKey) return false;
  if (a.units && b.units && a.units === b.units) return true;
  return relative(a.human, b.human) <= tolerance;
}

// A bridge request's own identifier: the provider's order when one was decoded,
// otherwise the transaction that initiated it plus the leg it moved. Two legs of
// one request keep one id, so they are never counted as two settlements.
export const requestIdOf = hop => [
  hop?.bridgeId ?? '',
  hop?.bridgeOrderId || hop?.order?.id || '',
  hop?.signature ?? '',
  hop?.transferIndex ?? '',
].join(':');

// The transfer legs a hop carries.
//
// The hop records the stable transfer index of the leg it moved. That index is
// the identity: another leg of the same size going to another recipient is a
// different transfer and is never swept in. Without an index, a leg is accepted
// only when exactly one candidate answers the hop's own quantity; two equally
// plausible legs leave the association unresolved instead of assigning both.
export function hopLegs(hop, rows, wallet) {
  if (!hop || hop.direction === 'unresolved') return [];
  if (hop.ambiguous) return [];
  const same = (rows ?? []).filter(row => String(row.signature ?? row.sig ?? '') === hop.signature
    && rowAssetKey(row) === hop.assetKey
    && (row.direction ?? directionOf(row, wallet)) === hop.direction);
  if (!same.length) return [];
  const indexed = hop.legIndices ?? [];
  if (indexed.length === 1) {
    const at = same.find(row => (row.hop_index ?? row.hopIndex) === indexed[0]);
    return at ? [at] : [];
  }
  // Several legs are one request only when the hop itself records those legs,
  // which is provider or instruction evidence, never a shared amount.
  if (indexed.length > 1) {
    const at = indexed
      .map(index => same.find(row => (row.hop_index ?? row.hopIndex) === index))
      .filter(Boolean);
    return at.length === indexed.length ? at : [];
  }
  if (hop.transferIndex != null) {
    const at = same.find(row => (row.hop_index ?? row.hopIndex) === hop.transferIndex);
    if (at) return [at];
  }
  const target = human(hop.units, hop.decimals);
  const scored = same
    .map(row => ({ row, gap: relative(Number(row.amount) || 0, target) }))
    .sort((a, b) => a.gap - b.gap);
  if (!scored.length || scored[0].gap > 1e-4) return [];
  if (scored.length > 1 && Math.abs(scored[1].gap - scored[0].gap) < 1e-9) return [];
  return [scored[0].row];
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

// ── asset roles ────────────────────────────────────────────
//
// The roles a transaction can play around one bridge request, kept apart:
// funding, swap input, swap output, bridge deposit, refund, destination
// settlement, subsequent swaps, fees and residual. Each role records the
// transaction and the transfer index that supports it.

const isSubject = (row, wallet) => row.from_address === wallet || row.to_address === wallet;

// Terminal legs of each asset chain inside one transaction: a leg whose
// recipient does not forward the same asset again. Funds that keep moving end at
// the last account that held them, and that is where a bridge deposit lands.
export function depositCandidates(signature, rows) {
  const inTx = (rows ?? []).filter(row => String(row.signature ?? '') === signature);
  const byAsset = new Map();
  for (const row of inTx) {
    const key = rowAssetKey(row);
    const list = byAsset.get(key) ?? [];
    list.push(row);
    byAsset.set(key, list);
  }
  const out = [];
  for (const [assetKey, legs] of byAsset) {
    const sources = new Set(legs.map(row => row.from_address).filter(Boolean));
    const terminal = legs.filter(row => row.to_address && !sources.has(row.to_address));
    const best = terminal.reduce((top, row) => (!top || (Number(row.amount) || 0) > (Number(top.amount) || 0) ? row : top), null);
    if (!best) continue;
    const tied = terminal.filter(row => row !== best && sameQuantity(quantityOf(row), quantityOf(best), 1e-12));
    out.push({
      assetKey,
      row: best,
      amount: Number(best.amount) || 0,
      account: best.to_address ?? '',
      signature,
      transferIndex: best.hop_index ?? best.hopIndex ?? null,
      ambiguous: tied.length > 0,
    });
  }
  return out.sort((a, b) => a.assetKey.localeCompare(b.assetKey));
}

// Refund candidates for one deposit: inbound legs of the same asset, after the
// initiation, in another transaction, carrying the provider's own request id when
// one is known. A shared deposit account alone is never enough; the quantity has
// to answer the deposit as well.
const REFUND_WINDOW_SECONDS = 900;
const REFUND_TOLERANCE = 0.001;

export function refundCandidates({ request, rows, wallet }) {
  const deposit = request.deposit;
  if (!deposit || !(deposit.amount > 0)) return [];
  const target = quantityOf(deposit.row ?? { amount: deposit.amount, units: deposit.units, mint: deposit.assetKey });
  return (rows ?? [])
    .filter(row => rowAssetKey(row) === deposit.assetKey)
    .filter(row => (row.direction ?? directionOf(row, wallet)) === 'in')
    .filter(row => String(row.signature ?? '') !== request.signature)
    .filter(row => {
      const time = Number(row.block_time) || 0;
      return time >= (Number(request.time) || 0) && time <= (Number(request.time) || 0) + REFUND_WINDOW_SECONDS;
    })
    .map(row => {
      const quantity = quantityOf(row);
      const orderId = String(row.orderId ?? '');
      const orderConflict = !!request.orderId && !!orderId && orderId !== request.orderId;
      const orderMatch = !!request.orderId && orderId === request.orderId;
      const accountMatch = !!deposit.account && String(row.from_address ?? '') === deposit.account;
      const quantityMatch = sameQuantity(quantity, target, REFUND_TOLERANCE);
      // A provider id that contradicts the request blocks the weaker address
      // fallback entirely.
      if (orderConflict) return null;
      let priority = 0;
      if (orderMatch) priority = 3;
      else if (accountMatch && quantityMatch) priority = 2;
      else if (quantityMatch) priority = 1;
      else if (accountMatch) priority = 0;
      return { row, locator: transferLocator(row), quantity, priority, orderId };
    })
    .filter(Boolean)
    .sort((a, b) => (b.priority - a.priority)
      || ((Number(a.row.block_time) || 0) - (Number(b.row.block_time) || 0))
      || String(a.locator).localeCompare(String(b.locator)));
}

// ── global refund allocation ledger ────────────────────────
//
// Every refund candidate leg exists once, with a finite available quantity. A
// request claims from it at most what it still needs, so one refund can never
// cancel two deposits. When two requests are equally entitled to the same leg,
// neither is allocated it: the allocation stays unresolved rather than guessed.
export function allocateRefunds(requests, rows, wallet) {
  const ledger = new Map();
  const proposals = [];
  for (const request of requests) {
    const candidates = refundCandidates({ request, rows, wallet });
    for (const candidate of candidates) {
      if (!ledger.has(candidate.locator)) {
        ledger.set(candidate.locator, { row: candidate.row, available: candidate.quantity.human, assetKey: candidate.quantity.assetKey, claimedBy: [] });
      }
      proposals.push({ requestId: request.id, ...candidate });
    }
  }
  // Deterministic: highest priority first, then earliest request, then locator.
  proposals.sort((a, b) => (b.priority - a.priority)
    || (a.requestId.localeCompare(b.requestId))
    || (a.locator.localeCompare(b.locator)));

  const allocated = new Map();
  const ambiguous = new Set();
  const taken = new Set();
  for (const proposal of proposals) {
    if (taken.has(`${proposal.requestId}|${proposal.locator}`)) continue;
    const entry = ledger.get(proposal.locator);
    if (!entry || !(entry.available > 0)) continue;
    const request = requests.find(item => item.id === proposal.requestId);
    if (!request) continue;
    const already = allocated.get(request.id) ?? { quantity: 0, locators: [], usd: 0 };
    const outstanding = request.deposit.amount - already.quantity;
    if (!(outstanding > 0)) continue;
    // A lower-priority address-only claim is only honoured when no other request
    // could claim the same leg at the same strength.
    if (proposal.priority === 0) {
      const rivals = proposals.filter(other => other.locator === proposal.locator
        && other.requestId !== proposal.requestId && other.priority === 0);
      if (rivals.length) { ambiguous.add(proposal.locator); continue; }
    }
    const rival = proposals.find(other => other.locator === proposal.locator
      && other.requestId !== proposal.requestId && other.priority === proposal.priority);
    if (rival && proposal.priority < 3) { ambiguous.add(proposal.locator); continue; }
    const take = Math.min(entry.available, outstanding);
    if (!(take > 0)) continue;
    const share = take / entry.available;
    entry.available = round(entry.available - take, 12);
    entry.claimedBy.push(request.id);
    taken.add(`${request.id}|${proposal.locator}`);
    already.quantity = round(already.quantity + take, 12);
    already.locators.push(proposal.locator);
    already.usd = round(already.usd + usdOf(entry.row) * share, 6);
    allocated.set(request.id, already);
  }
  return { ledger, allocated, ambiguous };
}

// ── settlement confidence ──────────────────────────────────

const VERIFIED_STATUS = new Set(['settled', 'success', 'completed', 'fulfilled']);

// A destination is verified only when the record itself proves success on the
// right chain for the right recipient. A hash, a link or a likely destination
// is a probable settlement and nothing more.
export function settlementOf(hop) {
  const destination = hop?.settlement ?? hop?.crossChain?.dest ?? null;
  const hash = hop?.destTxHash || destination?.txHash || '';
  const status = String(hop?.status || destination?.status || '').toLowerCase();
  const chain = hop?.destChain || destination?.chainName || destination?.chain || '';
  const recipient = hop?.destAddress || destination?.address || '';
  if (hop?.settlement?.verified === true) {
    return { state: 'settled', basis: hop.settlement.basis ?? 'verified provider record', hash, chain, recipient };
  }
  if (hash && VERIFIED_STATUS.has(status) && chain && recipient) {
    return { state: 'settled', basis: `destination transaction ${hash.slice(0, 12)} reported ${status} on ${chain} to ${recipient.slice(0, 8)}`, hash, chain, recipient };
  }
  if (hop?.enrichment === 'resolved' || hop?.enrichment === 'likely' || hash) {
    const reason = hash
      ? 'a destination transaction hash exists but its success is not established'
      : `the provider reports a ${hop?.enrichment} destination`;
    return { state: 'probable-settlement', basis: reason, hash, chain, recipient };
  }
  return { state: null, basis: '', hash, chain, recipient };
}

const stateOf = ({ request, hop, settlement }) => {
  if (hop.direction === 'unresolved') return 'unresolved';
  if (hop.status === 'failed') return 'failed';
  if (!request.legLocators.length) return 'unresolved';
  // Full or partial is a question about quantities of one asset. Two USD figures
  // captured at different timestamps never decide it.
  const deposited = request.deposit?.amount ?? 0;
  const refunded = request.refundedQuantity ?? 0;
  if (refunded > 0) {
    const outstanding = deposited - refunded;
    const tolerance = Math.max(1e-9, deposited * 1e-6);
    return outstanding <= tolerance ? 'refunded' : 'partially-refunded';
  }
  if (settlement.state === 'settled') return 'settled';
  if (settlement.state === 'probable-settlement') return 'probable-settlement';
  return hop.bridgeOrderId || hop.order?.id ? 'pending' : 'initiated';
};

export const BRIDGE_STATES = ['initiated', 'pending', 'probable-settlement', 'settled', 'refunded', 'partially-refunded', 'failed', 'unresolved'];

export const SETTLEMENT_NOTE = 'Source-chain initiation observed. Destination settlement has not been verified.';

// One request per detected hop. The figures are computed from the priced legs the
// hop carries, so a request with no priced leg is counted as unresolved instead
// of being valued at zero.
export function reconcileBridges({ hops = [], rows = [], wallet } = {}) {
  const ordered = [...(hops ?? [])].sort((a, b) => (String(a.signature).localeCompare(String(b.signature)))
    || ((a.transferIndex ?? -1) - (b.transferIndex ?? -1))
    || (String(a.bridgeId).localeCompare(String(b.bridgeId))));

  // Request deduplication before any aggregation: the same hop supplied twice is
  // one request, and two orders in one transaction stay two.
  const unique = new Map();
  for (const hop of ordered) {
    const id = requestIdOf(hop);
    if (!unique.has(id)) unique.set(id, hop);
  }

  const skeletons = [];
  for (const hop of unique.values()) {
    const legs = hopLegs(hop, rows, wallet);
    const initiatedUsd = round(legs.reduce((sum, row) => sum + usdOf(row), 0), 6);
    const candidates = depositCandidates(hop.signature, rows);
    skeletons.push({
      id: requestIdOf(hop),
      hop,
      legs,
      initiatedUsd,
      candidates,
      signature: hop.signature,
      time: hop.time,
      direction: hop.direction,
      orderId: hop.bridgeOrderId ?? hop.order?.id ?? '',
      bridgeId: hop.bridgeId,
      bridgeName: hop.bridgeName,
    });
  }

  // Which asset actually left toward the bridge: the terminal leg of an asset
  // chain, corroborated by a same-asset return. Without corroboration a single
  // candidate is recorded but no refund is allocated; several candidates stay
  // unresolved.
  const requests = [];
  const hopById = new Map(skeletons.map(skeleton => [skeleton.id, skeleton.hop]));
  for (const skeleton of skeletons) {
    const { hop, legs, candidates } = skeleton;
    const arrivals = (rows ?? []).filter(row => (row.direction ?? directionOf(row, wallet)) === 'in'
      && String(row.signature ?? '') !== hop.signature
      && (Number(row.block_time) || 0) >= (Number(hop.time) || 0)
      && (Number(row.block_time) || 0) <= (Number(hop.time) || 0) + REFUND_WINDOW_SECONDS);
    const corroborated = candidates
      .map(candidate => {
        const quantity = quantityOf(candidate.row ?? { amount: candidate.amount, mint: candidate.assetKey });
        const match = arrivals
          .filter(row => rowAssetKey(row) === candidate.assetKey)
          .map(row => ({ row, residual: relative(Number(row.amount) || 0, quantity.human) }))
          .filter(item => item.residual <= REFUND_TOLERANCE)
          .sort((a, b) => a.residual - b.residual)[0];
        return match ? { candidate, match } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.match.residual - b.match.residual);
    // A hop that records several legs is itself the evidence for a multi-leg
    // deposit, so the deposit is those legs summed, never a shared amount.
    const evidenceDeposit = legs.length > 1
      ? {
        assetKey: rowAssetKey(legs[0]),
        amount: round(legs.reduce((sum, row) => sum + (Number(row.amount) || 0), 0), 12),
        account: legs[legs.length - 1].to_address ?? '',
        signature: hop.signature,
        transferIndex: legs[0].hop_index ?? null,
        units: null,
        basis: 'the hop records several legs for one request',
        row: { ...legs[0], amount: round(legs.reduce((sum, row) => sum + (Number(row.amount) || 0), 0), 12), value_usd: round(legs.reduce((sum, row) => sum + usdOf(row), 0), 6) },
      }
      : null;
    const deposit = evidenceDeposit
      ?? corroborated[0]?.candidate
      ?? (candidates.length === 1 ? candidates[0] : null);
    const depositUnresolved = !deposit
      ? (candidates.length ? 'several assets could be the deposit and none is corroborated' : 'no terminal transfer leg establishes the deposit')
      : '';
    const request = {
      id: skeleton.id,
      bridgeId: hop.bridgeId,
      bridgeName: hop.bridgeName,
      signature: hop.signature,
      time: hop.time,
      direction: hop.direction,
      orderId: skeleton.orderId,
      funding: legs[0]
        ? { assetKey: rowAssetKey(legs[0]), amount: Number(legs[0].amount) || 0, signature: hop.signature, transferIndex: legs[0].hop_index ?? null }
        : null,
      deposit: deposit
        ? {
          assetKey: deposit.assetKey,
          amount: deposit.amount,
          account: deposit.account,
          signature: deposit.signature,
          transferIndex: deposit.transferIndex,
          basis: corroborated.length ? 'the terminal leg of the asset chain, corroborated by a same-asset return' : 'the only terminal leg of the transaction',
          units: deposit.row?.units ?? null,
          row: deposit.row,
        }
        : null,
      depositUnresolved,
      candidates: candidates.map(candidate => ({ assetKey: candidate.assetKey, amount: candidate.amount, account: candidate.account, transferIndex: candidate.transferIndex })),
      legLocators: legs.map(row => transferLocator(row)),
      // Valued from the deposit itself when it is established, so a refund is
      // netted against the same asset it returned and never against the funding
      // asset, which can be a different asset at a different price.
      initiatedUsd: deposit?.row ? round(usdOf(deposit.row), 6) : skeleton.initiatedUsd,
      fundingUsd: skeleton.initiatedUsd,
      humanUnits: human(hop.units, hop.decimals),
      assetKey: hop.assetKey ?? '',
      units: hop.units ?? '',
      decimals: hop.decimals ?? 0,
      directionEvidence: hop.directionEvidence ?? '',
      settlement: settlementOf(hop),
      refundAllocation: 'none',
      refundLegLocators: [],
      refundedQuantity: 0,
      refundedUsd: 0,
    };
    requests.push(request);
  }

  const { allocated, ambiguous, ledger } = allocateRefunds(requests, rows, wallet);
  for (const request of requests) {
    const allocation = allocated.get(request.id);
    if (allocation) {
      request.refundLegLocators = allocation.locators;
      request.refundedQuantity = round(allocation.quantity, 12);
      request.refundedUsd = round(allocation.usd, 6);
      request.refundAllocation = 'allocated';
    } else if (request.deposit && [...ambiguous].some(locator => refundCandidates({ request, rows, wallet }).some(candidate => candidate.locator === locator))) {
      request.refundAllocation = 'ambiguous';
    } else if (!request.deposit) {
      request.refundAllocation = 'unresolved-deposit';
    }
    request.netOutstandingQuantity = round(Math.max(0, (request.deposit?.amount ?? 0) - request.refundedQuantity), 12);
    // The outstanding USD follows the outstanding quantity of the same asset, so
    // a refund priced at another moment cannot inflate or erase it.
    const depositedQuantity = request.deposit?.amount ?? 0;
    request.netOutstandingUsd = depositedQuantity > 0
      ? round(request.initiatedUsd * (request.netOutstandingQuantity / depositedQuantity), 6)
      : 0;
    request.settledUsd = 0;
    request.state = stateOf({
      request,
      hop: request.deposit ? hopById.get(request.id) : { ...(hopById.get(request.id) ?? {}), direction: 'unresolved' },
      settlement: request.settlement,
    });
    if (request.state === 'settled') request.settledUsd = request.initiatedUsd;
    if (request.state === 'unresolved' && !request.deposit) request.unresolvedReason = request.depositUnresolved;
  }

  const states = requests.reduce((counts, request) => {
    counts[request.state] = (counts[request.state] ?? 0) + 1;
    return counts;
  }, {});
  const signatures = new Set(requests.map(request => request.signature));
  const initiations = requests.filter(request => request.direction === 'out');
  const legLocators = new Set(requests.flatMap(request => request.legLocators));

  // Every figure is stated per asset: quantities of two assets are never summed.
  const byAsset = new Map();
  const bucket = key => {
    const entry = byAsset.get(key) ?? { assetKey: key, initiated: 0, refunded: 0, netOutstanding: 0, verifiedSettled: 0 };
    byAsset.set(key, entry);
    return entry;
  };
  for (const request of requests) {
    const key = request.deposit?.assetKey ?? request.assetKey ?? '';
    if (!key) continue;
    const entry = bucket(key);
    if (request.deposit) {
      entry.initiated = round(entry.initiated + request.deposit.amount, 12);
      entry.refunded = round(entry.refunded + request.refundedQuantity, 12);
      entry.netOutstanding = round(entry.netOutstanding + request.netOutstandingQuantity, 12);
      if (request.state === 'settled') entry.verifiedSettled = round(entry.verifiedSettled + request.deposit.amount, 12);
    }
  }

  const metrics = {
    bridgeTransactions: signatures.size,
    initiationTransactions: new Set(initiations.map(request => request.signature)).size,
    transferLegs: legLocators.size,
    uniqueRequests: requests.length,
    duplicateHops: (hops ?? []).length - requests.length,
    verifiedSettlements: states.settled ?? 0,
    probableSettlements: states['probable-settlement'] ?? 0,
    refundedRequests: states.refunded ?? 0,
    partiallyRefundedRequests: states['partially-refunded'] ?? 0,
    initiatedRequests: states.initiated ?? 0,
    pendingRequests: states.pending ?? 0,
    unresolvedRequests: states.unresolved ?? 0,
    failedRequests: states.failed ?? 0,
    ambiguousRefunds: requests.filter(request => request.refundAllocation === 'ambiguous').length,
    initiatedUsd: round(requests.reduce((sum, request) => sum + request.initiatedUsd, 0)),
    refundedUsd: round(requests.reduce((sum, request) => sum + request.refundedUsd, 0)),
    netOutstandingUsd: round(requests.reduce((sum, request) => sum + request.netOutstandingUsd, 0)),
    settledUsd: round(requests.reduce((sum, request) => sum + request.settledUsd, 0)),
    probableUsd: round(requests.filter(request => request.state === 'probable-settlement')
      .reduce((sum, request) => sum + request.initiatedUsd, 0)),
    unresolvedUsd: round(requests.filter(request => request.state === 'unresolved')
      .reduce((sum, request) => sum + request.initiatedUsd, 0)),
    outboundUsd: round(initiations.reduce((sum, request) => sum + request.initiatedUsd, 0)),
    outboundRefundedUsd: round(initiations.reduce((sum, request) => sum + request.refundedUsd, 0)),
    outboundNetUsd: round(initiations.reduce((sum, request) => sum + request.netOutstandingUsd, 0)),
    outboundSettledUsd: round(initiations.reduce((sum, request) => sum + request.settledUsd, 0)),
    byAsset: [...byAsset.values()].sort((a, b) => a.assetKey.localeCompare(b.assetKey)),
    ledgerLegs: ledger.size,
  };

  const { byLocator, bySignature } = hopLegIndex(unique.values(), rows, wallet);
  const refundLocators = new Set(requests.flatMap(request => request.refundLegLocators));
  return { requests, metrics, byLocator, bySignature, refundLocators };
}