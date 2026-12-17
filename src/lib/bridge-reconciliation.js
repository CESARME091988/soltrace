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

// ── exact quantities ──────────────────────────────────────
//
// A quantity is exact when it is stated in integer base units. A stored pair of
// raw units and decimals is trusted as stored (legacy compatibility); decimals
// are derived from the pair only when the pair reproduces its own amount, so a
// mis-scaled record can never silently pass as exact.
export function exactQuantityOf(row) {
  const units = row?.units == null ? null : String(row.units);
  if (!units || !/^\d+$/.test(units)) return null;
  let decimals = Number.isInteger(row?.decimals) ? row.decimals : null;
  const amount = Number(row?.amount);
  if (decimals == null && Number.isFinite(amount) && amount > 0) {
    const derived = Math.round(Math.log10(Number(units) / amount));
    if (Number.isFinite(derived) && derived >= 0 && derived <= 18) {
      const back = Number(units) / 10 ** derived;
      if (Math.abs(back - amount) <= Math.abs(amount) * 1e-9) decimals = derived;
    }
  }
  if (decimals == null) return null;
  return { units: BigInt(units), decimals };
}

// Exact decimal text for integer base units, never through a float.
export function formatUnitsExact(units, decimals) {
  const negative = units < 0n;
  const digits = (negative ? -units : units).toString().padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = decimals ? digits.slice(digits.length - decimals).replace(/0+$/, '') : '';
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

// A quantity scaled to another number of decimals, only when no base unit is lost.
export function scaleUnits(quantity, decimals) {
  if (!quantity) return null;
  if (quantity.decimals === decimals) return quantity.units;
  if (quantity.decimals < decimals) return quantity.units * 10n ** BigInt(decimals - quantity.decimals);
  const factor = 10n ** BigInt(quantity.decimals - decimals);
  return quantity.units % factor === 0n ? quantity.units / factor : null;
}

// ── refund eligibility ────────────────────────────────────
//
// A refund is an assertion about one request, so it needs evidence that names
// that request. A similar quantity, the same token, a short interval, a shared
// deposit account on its own, or being the only eligible request is circumstance,
// never identity: none of them may establish a verified refund.
//
// A generic refund statement (a refund flag, a kind or an order type of "refund")
// says only that a payment may be a refund. It never says which request it would
// return, so on its own it identifies nothing and confirms nothing.
//
//   verified     request identity: the provider's order id, the original deposit
//                transaction, a request-specific protocol message, or a provider
//                refund record naming the request
//   corroborated two independent circumstances (the deposit account returned the
//                asset, in the deposit's own quantity), no request identity
//   possible     one circumstance (a returning deposit account, or the deposit's
//                quantity inside the window)
//   ambiguous    two requests are equally entitled to the same leg
//   unrelated    nothing identifies the request: rejected before the ledger
//
// Causality is applied before any candidate reaches the ledger: a refund can
// never precede the request it returns, and request identity never overrides
// that. A same-second payment is ordered only by a slot both sides record;
// without one the ordering is unknown and the candidate can never be verified.
//
// Only a verified refund reduces confirmed outstanding value.
const REFUND_WINDOW_SECONDS = 900;
const REFUND_TOLERANCE = 0.001;
const RANK = { verified: 3, corroborated: 2, possible: 1 };

export const REFUND_CONFIDENCE = ['verified', 'corroborated', 'possible', 'ambiguous', 'unrelated'];

// A row's own statement that it may be a refund: the kind of payment, never the
// identity of the request it would return.
export const refundClaimOf = row => !!(
  row?.refund === true
  || row?.providerRefund === true
  || row?.refundInstruction === true
  || String(row?.kind ?? '').toLowerCase() === 'refund'
  || String(row?.orderType ?? '').toLowerCase() === 'refund'
);

const providerOf = value => String(value ?? '').toLowerCase();
const firstText = (...values) => {
  for (const value of values) {
    const text = String(value ?? '');
    if (text) return text;
  }
  return '';
};

// Every identifier a payment states, from every source that can carry one: the
// transfer itself, a nested protocol message, and a provider refund record. The
// supported aliases are read here, so one list decides what counts as an
// identifier rather than each call site choosing its own.
export function identifiersOf(row) {
  const sources = [
    { source: 'the transfer', record: row },
    { source: 'the protocol message', record: row?.protocolMessage ?? row?.message ?? null },
    { source: 'the provider refund record', record: row?.providerRefundRecord ?? null },
  ];
  const out = [];
  for (const { source, record } of sources) {
    if (!record || typeof record !== 'object') continue;
    const provider = providerOf(record.provider ?? (record === row ? record.bridgeId : ''));
    const order = firstText(record.orderId, record.providerOrderId);
    const signature = firstText(record.refundOfSignature, record.originalSignature, record.depositSignature, record.requestSignature);
    if (provider) out.push({ source, kind: 'provider', value: provider });
    if (order) out.push({ source, kind: 'order', value: order });
    if (signature) out.push({ source, kind: 'signature', value: signature });
  }
  return out;
}

// Evidence that names this request, and nothing weaker.
//
// Every identifier is collected and compared before anything is accepted. A
// matching identifier never overrides a contradicting one: a payment that names
// this order and another deposit transaction, another provider, or another order
// in a nested record contradicts itself and is rejected with the reason stated.
//
// A transaction signature shared by several requests identifies none of them, so
// it is marked shared and can never establish a verified refund on its own. An
// order id that names one of those requests does identify it.
export function requestLinkOf(row, request) {
  const expected = {
    provider: providerOf(request?.bridgeId),
    order: firstText(request?.orderId),
    signature: String(request?.signature ?? ''),
  };
  const conflicts = [];
  const matches = [];
  for (const identifier of identifiersOf(row)) {
    const want = expected[identifier.kind];
    // An identifier the request does not state cannot be compared: it neither
    // matches nor contradicts.
    if (!want) continue;
    if (identifier.value === want) {
      matches.push(identifier);
      continue;
    }
    conflicts.push({
      kind: identifier.kind,
      basis: identifier.kind === 'provider'
        ? `${identifier.source} names ${identifier.value}, not ${want}`
        : identifier.kind === 'order'
          ? `${identifier.source} names order ${identifier.value}, not ${want}`
          : `${identifier.source} names transaction ${identifier.value.slice(0, 12)}, not ${want.slice(0, 12)}`,
    });
  }
  if (conflicts.length) return { conflict: conflicts[0].kind, basis: conflicts[0].basis, conflicts };
  if (!matches.length) return null;
  // An order id names a request more precisely than a transaction signature, so
  // it is preferred; the kind still names the source the identifier came from, so
  // the evidence behind a classification is never flattened into one word.
  const match = matches.find(entry => entry.kind === 'order') ?? matches.find(entry => entry.kind === 'signature');
  if (!match) return null;
  const kind = match.source === 'the transfer'
    ? (match.kind === 'order' ? 'order' : 'deposit')
    : match.source === 'the protocol message' ? 'protocol' : 'record';
  if (match.kind === 'order') return { kind, basis: `the provider order ${match.value}` };
  const signature = match;
  const siblings = Number(request?.signatureSiblings) || 1;
  if (siblings > 1) {
    return {
      kind,
      shared: true,
      basis: `the deposit transaction ${signature.value.slice(0, 12)} carries ${siblings} bridge requests, so it identifies none of them`,
    };
  }
  return { kind, basis: `the original deposit transaction ${signature.value.slice(0, 12)}` };
}

// 'after' | 'unknown' | 'before', from the timestamps, then a slot both sides
// record. A timestamp missing on either side establishes no order at all.
export function refundOrderingOf(row, request) {
  const time = Number(row?.block_time) || 0;
  const at = Number(request?.time) || 0;
  if (!time || !at) return 'unknown';
  if (time !== at) return time > at ? 'after' : 'before';
  const slot = row?.slot == null ? null : Number(row.slot);
  const atSlot = request?.slot == null && request?.hop?.slot == null ? null : Number(request?.slot ?? request?.hop?.slot);
  if (Number.isFinite(slot) && Number.isFinite(atSlot) && slot !== atSlot) return slot > atSlot ? 'after' : 'before';
  return 'unknown';
}

export function refundCandidates({ request, rows, wallet, rejections = null }) {
  const deposit = request.deposit;
  if (!deposit || !(deposit.amount > 0)) return [];
  const target = quantityOf(deposit.row ?? { amount: deposit.amount, units: deposit.units, mint: deposit.assetKey });
  const at = Number(request.time) || 0;
  return (rows ?? [])
    .filter(row => rowAssetKey(row) === deposit.assetKey)
    .filter(row => (row.direction ?? directionOf(row, wallet)) === 'in')
    .filter(row => String(row.signature ?? '') !== request.signature)
    .map(row => {
      const link = requestLinkOf(row, request);
      // A contradicting identifier is evidence against, not a missing attribute:
      // it blocks every weaker fallback outright, and the reason it blocked is
      // kept so the rejection can be read rather than guessed at.
      if (link?.conflict) {
        rejections?.push({
          requestId: request.id,
          locator: transferLocator(row),
          signature: String(row.signature ?? ''),
          reason: link.conflict,
          basis: link.basis,
        });
        return null;
      }
      // A signature several requests share is evidence, never identity: it can
      // raise a candidate to possible or corroborated and nothing further.
      const shared = link?.shared === true;
      // Causality comes first. A payment that precedes the request it would
      // return is never a refund of it, whatever identifier it carries.
      const ordering = refundOrderingOf(row, request);
      if (ordering === 'before') return null;
      const quantity = quantityOf(row);
      const accountMatch = !!deposit.account && String(row.from_address ?? '') === deposit.account;
      const quantityMatch = sameQuantity(quantity, target, REFUND_TOLERANCE);
      const time = Number(row.block_time) || 0;
      const inWindow = !!time && !!at && time >= at && time <= at + REFUND_WINDOW_SECONDS;
      // Without request identity a transfer is a candidate only on circumstance
      // that is also timely: the deposit's own quantity, or the deposit account
      // returning the asset, inside the window. Anything else is unrelated and
      // never enters the ledger at all, so it can never be credited to a request.
      if (!link && !((accountMatch || quantityMatch) && inWindow)) return null;
      // Request identity survives a delay, so a confirmed late refund is still
      // that request's refund. An ordering that cannot be established confirms
      // nothing: the candidate stays possible and is disclosed as such.
      const stated = (link && !shared) ? 'verified' : (accountMatch && quantityMatch ? 'corroborated' : 'possible');
      const confidence = stated === 'verified' && ordering !== 'after' ? 'possible' : stated;
      return {
        row,
        locator: transferLocator(row),
        quantity,
        confidence,
        link: link?.kind ?? '',
        linkBasis: link?.basis ?? '',
        sharedSignature: shared,
        ordering,
        refundClaim: refundClaimOf(row),
        orderId: firstText(row.orderId, row.providerOrderId),
        orderMatch: link?.kind === 'order',
        accountMatch,
        quantityMatch,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (RANK[b.confidence] - RANK[a.confidence])
      || ((Number(a.row.block_time) || 0) - (Number(b.row.block_time) || 0))
      || String(a.locator).localeCompare(String(b.locator)));
}

// ── global refund allocation ledger ────────────────────────
//
// Every refund candidate leg exists once, with a finite available quantity. A
// request claims from it at most what it still needs, so one refund can never
// cancel two deposits. When two requests are equally entitled to the same leg,
// neither is allocated it: the allocation stays unresolved rather than guessed.
const emptyAllocation = () => ({
  verifiedUnits: 0n, verifiedQuantity: 0, verifiedUsd: 0, verifiedLocators: [],
  corroboratedUnits: 0n, corroboratedQuantity: 0, corroboratedUsd: 0, corroboratedLocators: [],
  possibleUnits: 0n, possibleQuantity: 0, possibleUsd: 0, possibleLocators: [],
  ambiguousLocators: [], ambiguousUsd: 0,
  decimals: 0, depositUnits: 0n,
  netOutstandingUnits: 0n, netOutstandingQuantity: 0, netOutstandingExact: null, residualExact: null,
  assumingCorroboratedUnits: 0n, assumingCorroboratedQuantity: 0,
  assumingPossibleUnits: 0n, assumingPossibleQuantity: 0,
});

export function allocateRefunds(requests, rows, wallet) {
  const proposals = [];
  const rejections = [];
  for (const request of requests) {
    for (const candidate of refundCandidates({ request, rows, wallet, rejections })) {
      proposals.push({ requestId: request.id, ...candidate });
    }
  }

  // One scale per asset: the widest decimals any of its legs states, so a leg
  // stated with fewer decimals is converted exactly instead of rounded.
  const scales = new Map();
  const note = (assetKey, quantity) => {
    if (!quantity) return;
    scales.set(assetKey, Math.max(scales.get(assetKey) ?? 0, quantity.decimals));
  };
  for (const request of requests) {
    if (request.deposit) note(request.deposit.assetKey, exactQuantityOf(request.deposit.row ?? {}));
  }
  for (const proposal of proposals) note(proposal.quantity.assetKey, exactQuantityOf(proposal.row));

  const baseOf = (assetKey, row, human) => {
    const decimals = Math.min(scales.get(assetKey) ?? 0, 18);
    const scaled = scaleUnits(exactQuantityOf(row), decimals);
    if (scaled != null) return scaled;
    return BigInt(Math.round((Number(human) || 0) * 10 ** decimals));
  };

  // Every eligible candidate leg exists once, with a finite available quantity
  // held in integer base units, so no subtraction drifts.
  const ledger = new Map();
  for (const proposal of proposals) {
    if (ledger.has(proposal.locator)) continue;
    const assetKey = proposal.quantity.assetKey;
    ledger.set(proposal.locator, {
      row: proposal.row,
      assetKey,
      decimals: Math.min(scales.get(assetKey) ?? 0, 18),
      availableUnits: baseOf(assetKey, proposal.row, proposal.quantity.human),
      claimedBy: [],
    });
  }

  // Deterministic: strongest evidence first, then request, then locator.
  proposals.sort((a, b) => (RANK[b.confidence] - RANK[a.confidence])
    || a.requestId.localeCompare(b.requestId)
    || a.locator.localeCompare(b.locator));

  const allocated = new Map();
  const ambiguous = new Set();
  const taken = new Set();
  let ambiguousUsd = 0;

  for (const proposal of proposals) {
    if (taken.has(`${proposal.requestId}|${proposal.locator}`)) continue;
    const entry = ledger.get(proposal.locator);
    if (!entry || !(entry.availableUnits > 0n)) continue;
    const request = requests.find(item => item.id === proposal.requestId);
    if (!request?.deposit) continue;
    const allocation = allocated.get(request.id) ?? emptyAllocation();
    allocated.set(request.id, allocation);
    const depositUnits = baseOf(request.deposit.assetKey, request.deposit.row ?? {}, request.deposit.amount);
    const credited = allocation.verifiedUnits + allocation.corroboratedUnits + allocation.possibleUnits;
    const outstanding = depositUnits - credited;
    if (!(outstanding > 0n)) continue;
    // A leg two requests are equally entitled to belongs to neither: the
    // allocation stays unresolved rather than guessed.
    const rival = proposals.some(other => other.locator === proposal.locator
      && other.requestId !== proposal.requestId
      && RANK[other.confidence] >= RANK[proposal.confidence]);
    if (rival) {
      if (!ambiguous.has(proposal.locator)) {
        ambiguous.add(proposal.locator);
        ambiguousUsd = round(ambiguousUsd + usdOf(entry.row), 6);
      }
      if (!allocation.ambiguousLocators.includes(proposal.locator)) {
        allocation.ambiguousLocators.push(proposal.locator);
        allocation.ambiguousUsd = round(allocation.ambiguousUsd + usdOf(entry.row), 6);
      }
      continue;
    }
    const take = entry.availableUnits < outstanding ? entry.availableUnits : outstanding;
    const share = Number(take) / Number(entry.availableUnits);
    const usd = round(usdOf(entry.row) * share, 6);
    entry.availableUnits -= take;
    entry.claimedBy.push(request.id);
    taken.add(`${request.id}|${proposal.locator}`);
    const field = proposal.confidence;
    allocation[`${field}Units`] += take;
    allocation[`${field}Usd`] = round(allocation[`${field}Usd`] + usd, 6);
    allocation[`${field}Locators`].push(proposal.locator);
  }

  // Exact quantities per request: the deposit, what each class returned, and the
  // confirmed outstanding figure that only verified refunds reduce.
  for (const request of requests) {
    const allocation = allocated.get(request.id) ?? emptyAllocation();
    allocated.set(request.id, allocation);
    if (!request.deposit) continue;
    const decimals = Math.min(scales.get(request.deposit.assetKey) ?? 0, 18);
    const depositUnits = baseOf(request.deposit.assetKey, request.deposit.row ?? {}, request.deposit.amount);
    const residual = depositUnits > allocation.verifiedUnits ? depositUnits - allocation.verifiedUnits : 0n;
    const assumingCorroborated = residual > allocation.corroboratedUnits ? residual - allocation.corroboratedUnits : 0n;
    const assumingPossible = assumingCorroborated > allocation.possibleUnits ? assumingCorroborated - allocation.possibleUnits : 0n;
    allocation.decimals = decimals;
    allocation.depositUnits = depositUnits;
    allocation.verifiedQuantity = Number(formatUnitsExact(allocation.verifiedUnits, decimals));
    allocation.corroboratedQuantity = Number(formatUnitsExact(allocation.corroboratedUnits, decimals));
    allocation.possibleQuantity = Number(formatUnitsExact(allocation.possibleUnits, decimals));
    allocation.netOutstandingUnits = residual;
    allocation.netOutstandingExact = formatUnitsExact(residual, decimals);
    allocation.netOutstandingQuantity = Number(allocation.netOutstandingExact);
    allocation.residualExact = allocation.netOutstandingExact;
    allocation.assumingCorroboratedUnits = assumingCorroborated;
    allocation.assumingCorroboratedQuantity = Number(formatUnitsExact(assumingCorroborated, decimals));
    allocation.assumingPossibleUnits = assumingPossible;
    allocation.assumingPossibleQuantity = Number(formatUnitsExact(assumingPossible, decimals));
  }
  // One entry per rejected payment, so a rejection can be read rather than
  // inferred from a figure that did not move.
  const seen = new Set();
  const uniqueRejections = rejections.filter(entry => {
    const key = `${entry.requestId}|${entry.locator}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ledger, allocated, ambiguous, ambiguousUsd, rejections: uniqueRejections };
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
      // The slot orders a same-second payment against its request.
      slot: hop.slot ?? null,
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
      slot: skeleton.slot,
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

  // How many requests one transaction carries. A transaction signature identifies
  // one request only when it is the sole request in that transaction, so a
  // signature-only return inside a multi-request transaction confirms nothing.
  const perSignature = new Map();
  for (const request of requests) {
    perSignature.set(request.signature, (perSignature.get(request.signature) ?? 0) + 1);
  }
  for (const request of requests) request.signatureSiblings = perSignature.get(request.signature) ?? 1;

  const { allocated, ledger, rejections } = allocateRefunds(requests, rows, wallet);
  for (const request of requests) {
    const allocation = allocated.get(request.id) ?? emptyAllocation();
    // Only the verified class is a refund that happened. The other classes are
    // stated beside it with their own quantities and effect, never mixed in.
    request.refundLegLocators = allocation.verifiedLocators;
    request.refundedQuantity = allocation.verifiedQuantity;
    request.refundedUsd = allocation.verifiedUsd;
    request.corroboratedRefundQuantity = allocation.corroboratedQuantity;
    request.corroboratedRefundUsd = allocation.corroboratedUsd;
    request.corroboratedRefundLocators = allocation.corroboratedLocators;
    request.possibleRefundQuantity = allocation.possibleQuantity;
    request.possibleRefundUsd = allocation.possibleUsd;
    request.possibleRefundLocators = allocation.possibleLocators;
    request.ambiguousRefundLocators = allocation.ambiguousLocators;
    request.ambiguousRefundUsd = allocation.ambiguousUsd;
    request.refundConfidence = allocation.verifiedQuantity > 0 ? 'verified'
      : allocation.corroboratedQuantity > 0 ? 'corroborated'
        : allocation.possibleQuantity > 0 ? 'possible'
          : allocation.ambiguousLocators.length ? 'ambiguous'
            : 'none';
    request.refundAllocation = allocation.verifiedQuantity > 0 ? 'allocated'
      : allocation.corroboratedQuantity > 0 ? 'corroborated'
        : allocation.possibleQuantity > 0 ? 'possible'
          : allocation.ambiguousLocators.length ? 'ambiguous'
            : request.deposit ? 'none' : 'unresolved-deposit';
    request.netOutstandingQuantity = request.deposit ? allocation.netOutstandingQuantity : 0;
    // The same figures in integer base units, for the per-asset totals.
    request.exact = request.deposit ? {
      decimals: allocation.decimals,
      deposit: allocation.depositUnits,
      verified: allocation.verifiedUnits,
      corroborated: allocation.corroboratedUnits,
      possible: allocation.possibleUnits,
      residual: allocation.netOutstandingUnits,
      assumingCorroborated: allocation.assumingCorroboratedUnits,
      assumingPossible: allocation.assumingPossibleUnits,
    } : null;
    request.netOutstandingExact = allocation.netOutstandingExact;
    request.residualExact = allocation.residualExact;
    request.outstandingAssumingCorroboratedQuantity = allocation.assumingCorroboratedQuantity;
    request.outstandingAssumingPossibleQuantity = allocation.assumingPossibleQuantity;
    // The outstanding USD follows the outstanding quantity of the same asset, so
    // a refund priced at another moment cannot inflate or erase it.
    const depositedQuantity = request.deposit?.amount ?? 0;
    const share = quantity => (depositedQuantity > 0 ? round(request.initiatedUsd * (quantity / depositedQuantity), 6) : 0);
    request.netOutstandingUsd = share(request.netOutstandingQuantity);
    request.outstandingAssumingCorroboratedUsd = share(request.outstandingAssumingCorroboratedQuantity);
    request.outstandingAssumingPossibleUsd = share(request.outstandingAssumingPossibleQuantity);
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

  // Every figure is stated per asset: quantities of two assets are never summed,
  // and each asset is totalled in its own integer base units before it is printed.
  const byAsset = new Map();
  const bucket = key => {
    const entry = byAsset.get(key) ?? {
      assetKey: key, decimals: 0, deposit: 0n, verified: 0n, corroborated: 0n, possible: 0n,
      residual: 0n, assumingCorroborated: 0n, assumingPossible: 0n, verifiedSettledUnits: 0n,
    };
    byAsset.set(key, entry);
    return entry;
  };
  for (const request of requests) {
    const key = request.deposit?.assetKey ?? request.assetKey ?? '';
    if (!key || !request.deposit || !request.exact) continue;
    const entry = bucket(key);
    entry.decimals = Math.max(entry.decimals, request.exact.decimals);
    entry.deposit += request.exact.deposit;
    entry.verified += request.exact.verified;
    entry.corroborated += request.exact.corroborated;
    entry.possible += request.exact.possible;
    entry.residual += request.exact.residual;
    entry.assumingCorroborated += request.exact.assumingCorroborated;
    entry.assumingPossible += request.exact.assumingPossible;
    if (request.state === 'settled') entry.verifiedSettledUnits += request.exact.deposit;
  }
  const byAssetRows = [...byAsset.values()].map(entry => {
    const units = value => Number(formatUnitsExact(value, entry.decimals));
    return {
      assetKey: entry.assetKey,
      initiated: units(entry.deposit),
      refunded: units(entry.verified),
      corroboratedRefunded: units(entry.corroborated),
      possibleRefunded: units(entry.possible),
      netOutstanding: units(entry.residual),
      netAssumingCorroborated: units(entry.assumingCorroborated),
      netAssumingPossible: units(entry.assumingPossible),
      verifiedSettled: units(entry.verifiedSettledUnits),
    };
  }).sort((a, b) => a.assetKey.localeCompare(b.assetKey));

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
    verifiedRefunds: requests.filter(request => request.refundConfidence === 'verified').length,
    corroboratedRefunds: requests.filter(request => request.refundConfidence === 'corroborated').length,
    possibleRefunds: requests.filter(request => request.refundConfidence === 'possible').length,
    initiatedUsd: round(requests.reduce((sum, request) => sum + request.initiatedUsd, 0)),
    // Confirmed value: only verified refunds. The other classes are stated
    // separately, with the effect they would have if they were confirmed.
    refundedUsd: round(requests.reduce((sum, request) => sum + request.refundedUsd, 0)),
    verifiedRefundUsd: round(requests.reduce((sum, request) => sum + request.refundedUsd, 0)),
    corroboratedRefundUsd: round(requests.reduce((sum, request) => sum + request.corroboratedRefundUsd, 0)),
    possibleRefundUsd: round(requests.reduce((sum, request) => sum + request.possibleRefundUsd, 0)),
    ambiguousRefundUsd: round(requests.reduce((sum, request) => sum + request.ambiguousRefundUsd, 0)),
    netOutstandingUsd: round(requests.reduce((sum, request) => sum + request.netOutstandingUsd, 0)),
    netOutstandingAssumingCorroboratedUsd: round(requests.reduce((sum, request) => sum + request.outstandingAssumingCorroboratedUsd, 0)),
    netOutstandingAssumingPossibleUsd: round(requests.reduce((sum, request) => sum + request.outstandingAssumingPossibleUsd, 0)),
    settledUsd: round(requests.reduce((sum, request) => sum + request.settledUsd, 0)),
    probableUsd: round(requests.filter(request => request.state === 'probable-settlement')
      .reduce((sum, request) => sum + request.initiatedUsd, 0)),
    unresolvedUsd: round(requests.filter(request => request.state === 'unresolved')
      .reduce((sum, request) => sum + request.initiatedUsd, 0)),
    outboundUsd: round(initiations.reduce((sum, request) => sum + request.initiatedUsd, 0)),
    outboundRefundedUsd: round(initiations.reduce((sum, request) => sum + request.refundedUsd, 0)),
    outboundNetUsd: round(initiations.reduce((sum, request) => sum + request.netOutstandingUsd, 0)),
    outboundSettledUsd: round(initiations.reduce((sum, request) => sum + request.settledUsd, 0)),
    byAsset: byAssetRows,
    ledgerLegs: ledger.size,
  };

  const { byLocator, bySignature } = hopLegIndex(unique.values(), rows, wallet);
  const refundLocators = new Set(requests.flatMap(request => request.refundLegLocators));
  return { requests, metrics, byLocator, bySignature, refundLocators, refundRejections: rejections };
}