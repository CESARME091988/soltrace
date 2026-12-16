// One pass over stored transfer records before any figure is computed.
//
// Four things happen here and nowhere else:
//
// 1. Duplicates collapse. A legacy row that carries only the decimal amount and a
//    current row that also carries exact base units describe the same transfer, so
//    they count once and the more complete representation is the one kept.
// 2. Identity conflicts are quarantined. Records at the same location that disagree
//    about the transfer itself (asset, endpoints, exact amount, chain) are
//    contradictory evidence: all of them are preserved, none of them is counted.
// 3. Valuation conflicts withhold the money. Records that agree about the transfer
//    but disagree about what it was worth are resolved by a deterministic authority
//    order, or, when the evidence is equally credible on both sides, kept as a
//    flagged conflict whose value enters no confirmed figure.
// 4. A missing transfer index stays missing. A historical record without an index is
//    matched only when the evidence leaves exactly one possible transfer; otherwise
//    its stored valuation is kept as unresolved potential value, never as confirmed
//    value, because the transfer association itself is unverified.
import {
  canonicalAmount, compareTransfers, exactUnits, observedIndex, signatureOf,
} from '@/lib/transfer-identity';

// How complete a record is. Base units are exact, so a record carrying them is
// preferred over one that only has the decimal, and a priced record over an
// unpriced verdict on the same transfer.
function completeness(row) {
  let score = 0;
  if (row.units != null && row.units !== '') score += 8;
  if (Number.isInteger(row.decimals)) score += 4;
  if (row.confidence && row.confidence !== 'unpriced') score += 2;
  for (const field of ['mint', 'from_address', 'to_address', 'block_time', 'price_usd', 'point_time', 'symbol']) {
    if (row[field] != null && row[field] !== '') score += 1;
  }
  return score;
}

const stamp = row => {
  const value = Date.parse(row?.updated_date ?? row?.created_date ?? '');
  return Number.isFinite(value) ? value : 0;
};

const better = (a, b) => (completeness(a) - completeness(b)) || (stamp(a) - stamp(b));

// A deterministic tiebreak for two equally complete representations. It never
// decides money: it only makes the choice between equivalent records independent
// of the order the rows arrived in.
const stableKey = row => [
  canonicalAmount(row),
  String(row?.value_usd ?? ''),
  String(row?.price_usd ?? ''),
  String(row?.source ?? ''),
  String(row?.confidence ?? ''),
  String(row?.units ?? ''),
  String(row?.block_time ?? ''),
].join('|');

function chooseRepresentative(rows) {
  let best = rows[0];
  for (const row of rows.slice(1)) {
    const delta = better(row, best);
    if (delta > 0) best = row;
    else if (delta === 0 && stableKey(row) > stableKey(best)) best = row;
  }
  return best;
}

// ── valuation evidence ──────────────────────────────────────────────────────
//
// A stored valuation is evidence in its own right, separate from the transfer it
// describes. Two records can agree perfectly about which transfer happened and
// still disagree about what it was worth; that disagreement is resolved here, by
// evidence, and never by which record happened to be read first.

// A valuation must reproduce itself: unit price times amount has to equal the
// stored USD value. The tolerance covers storage rounding (six decimals on the
// value, four on the price) and never a different price.
export const VALUATION_TOLERANCE = { relative: 0.005, absolute: 0.01 };

// null when the row is explicitly unpriced: there is no arithmetic to check.
export function valuationReconciles(row) {
  if (row?.confidence === 'unpriced') return null;
  const price = Number(row?.price_usd);
  const amount = Number(row?.amount);
  const value = Number(row?.value_usd);
  if (!Number.isFinite(price) || !Number.isFinite(amount) || !Number.isFinite(value)) return false;
  const expected = price * amount;
  return Math.abs(expected - value) <= Math.max(VALUATION_TOLERANCE.absolute, Math.abs(expected) * VALUATION_TOLERANCE.relative);
}

// Do the record's own base units and decimals reproduce its decimal amount? When
// they do, the amount basis of its valuation is verified rather than asserted.
export function decimalsVerified(row) {
  const units = exactUnits(row);
  const decimals = Number(row?.decimals);
  const amount = Number(row?.amount);
  if (units === null || !Number.isInteger(decimals) || decimals < 0 || decimals > 30) return false;
  if (!Number.isFinite(amount) || amount < 0) return false;
  const expected = Number(units) / 10 ** decimals;
  return Math.abs(expected - amount) <= Math.max(1e-12, Math.abs(expected) * 1e-9);
}

const CONFIDENCE_RANK = { exact: 2, nearest: 1, unpriced: 0 };
// A point-in-time source is evidence about the transfer's own moment; `current`
// is today's price applied to a past transfer, which is an estimate.
const SOURCE_RANK = {
  coin_history: 2, coinbase_history: 2, pool_ohlcv: 2, current: 1,
};

// One valuation, described by everything that could distinguish it from another.
const valuationKey = row => [
  row?.confidence === 'unpriced' ? 'unpriced' : String(Number(row?.value_usd) || 0),
  String(Number(row?.price_usd) || 0),
  String(row?.source ?? ''),
  String(row?.confidence ?? ''),
  String(row?.point_time ?? ''),
  String(row?.valuation_method ?? row?.method ?? ''),
].join('|');

const facts = row => ({
  reconciles: valuationReconciles(row),
  decimals: decimalsVerified(row),
  confidence: CONFIDENCE_RANK[row?.confidence] ?? 0,
  source: SOURCE_RANK[row?.source] ?? 0,
  proximity: (() => {
    const point = Number(row?.point_time);
    const block = Number(row?.block_time);
    return point > 0 && block > 0 ? Math.abs(point - block) : Number.POSITIVE_INFINITY;
  })(),
});

// Which criterion separates two valuations, and which side it favours.
export function valuationAuthority(a, b) {
  const left = facts(a);
  const right = facts(b);
  if (left.reconciles !== right.reconciles) return left.reconciles ? 1 : -1;
  if (left.decimals !== right.decimals) return left.decimals ? 1 : -1;
  if (left.confidence !== right.confidence) return left.confidence > right.confidence ? 1 : -1;
  if (left.source !== right.source) return left.source > right.source ? 1 : -1;
  if (left.proximity !== right.proximity) return left.proximity < right.proximity ? 1 : -1;
  return 0;
}

const AUTHORITY_BASIS = ['arithmetic', 'verified decimals', 'confidence', 'source', 'point-time proximity'];

function basisBetween(a, b) {
  const left = facts(a);
  const right = facts(b);
  if (left.reconciles !== right.reconciles) return AUTHORITY_BASIS[0];
  if (left.decimals !== right.decimals) return AUTHORITY_BASIS[1];
  if (left.confidence !== right.confidence) return AUTHORITY_BASIS[2];
  if (left.source !== right.source) return AUTHORITY_BASIS[3];
  if (left.proximity !== right.proximity) return AUTHORITY_BASIS[4];
  return 'none';
}

// One cent: two valuations that round to the same figure are the same valuation.
const AGREE_CENTS = 0.01;
function sameValuation(a, b) {
  const unpricedA = a?.confidence === 'unpriced';
  const unpricedB = b?.confidence === 'unpriced';
  if (unpricedA || unpricedB) return unpricedA && unpricedB;
  return Math.abs((Number(a.value_usd) || 0) - (Number(b.value_usd) || 0)) <= AGREE_CENTS;
}

// Resolve the valuations stored for one transfer.
//
// `agreed`    every record states the same value; the most complete one is kept.
// `resolved`  exactly one record is demonstrably more authoritative; it is kept and
//             the others are recorded as superseded, never averaged.
// `conflict`  the contradicting records are equally credible; the value is withheld.
export function resolveValuation(rows) {
  const list = (rows ?? []).filter(Boolean);
  const distinct = [];
  for (const row of list) {
    const key = valuationKey(row);
    const found = distinct.find(entry => entry.key === key);
    if (found) {
      found.rows.push(row);
      found.row = chooseRepresentative([found.row, row]);
    } else {
      distinct.push({ key, rows: [row], row });
    }
  }
  const chosen = chooseRepresentative(list);
  if (distinct.length <= 1) {
    return { state: 'agreed', chosen, valuations: distinct.map(entry => entry.row), basis: 'agreement' };
  }
  // A candidate is decisive only when it beats every other candidate, or states
  // the same value as it. That test does not depend on the order of the rows.
  const decisive = distinct.filter(entry => distinct.every(other => other === entry
    || valuationAuthority(entry.row, other.row) > 0
    || sameValuation(entry.row, other.row)));
  if (decisive.length === 1) {
    const winner = decisive[0];
    const basis = distinct
      .filter(entry => entry !== winner && !sameValuation(entry.row, winner.row))
      .map(entry => basisBetween(winner.row, entry.row))
      .find(name => name !== 'none') ?? 'none';
    return { state: 'resolved', chosen: winner.row, valuations: distinct.map(entry => entry.row), basis };
  }
  const values = distinct.map(entry => entry.row);
  const agreeing = values.every(row => sameValuation(row, values[0]));
  if (agreeing) {
    return { state: 'agreed', chosen, valuations: values, basis: 'agreement' };
  }
  return { state: 'conflict', chosen: null, valuations: values, basis: 'none' };
}

// The same content without an index: what a historical record can still be
// matched on when it carries no transfer index.
const contentKey = row => [
  signatureOf(row),
  String(row?.mint ?? row?.token ?? ''),
  String(row?.from_address ?? row?.from ?? ''),
  String(row?.to_address ?? row?.to ?? ''),
  canonicalAmount(row),
].join('|');

export function reconcileRows(rows, { chain } = {}) {
  const stored = (rows ?? []).filter(row => row && signatureOf(row));
  const groups = new Map();
  const withoutIndex = new Map();
  for (const row of stored) {
    const index = observedIndex(row);
    if (index === null) {
      const key = contentKey(row);
      const list = withoutIndex.get(key) ?? [];
      list.push(row);
      withoutIndex.set(key, list);
      continue;
    }
    const key = `${signatureOf(row)}:${index}`;
    const group = groups.get(key) ?? { locator: key, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }

  const legs = [];
  const potential = [];
  const duplicates = [];
  const conflicts = [];
  const valuationConflicts = [];
  const resolvedBySignature = new Map();
  let quarantined = 0;
  let conflictedRows = 0;

  for (const group of groups.values()) {
    let chosen = group.rows[0];
    const differing = new Set();
    for (const row of group.rows.slice(1)) {
      const { differences } = compareTransfers(chosen, row, { chain });
      for (const field of differences) differing.add(field);
    }
    if (differing.size) {
      // Two records at one location that disagree about the transfer itself: both
      // are kept as evidence, neither is counted.
      conflicts.push({ locator: group.locator, fields: [...differing].sort(), rows: group.rows });
      quarantined += group.rows.length;
      continue;
    }
    // The transfer is one transfer. What it was worth is a separate question.
    const valuation = resolveValuation(group.rows);
    if (valuation.state === 'conflict') {
      valuationConflicts.push({
        locator: group.locator,
        rows: group.rows,
        valuations: valuation.valuations.map(row => ({
          usd: Number(row.value_usd) || 0,
          price: Number(row.price_usd) || 0,
          source: row.source ?? '',
          confidence: row.confidence ?? '',
          pointTime: row.point_time ?? null,
        })),
      });
      conflictedRows += group.rows.length;
      continue;
    }
    chosen = valuation.chosen;
    legs.push(chosen);
    const signature = signatureOf(chosen);
    const list = resolvedBySignature.get(signature) ?? [];
    list.push({ locator: group.locator, row: chosen });
    resolvedBySignature.set(signature, list);
    for (const row of group.rows) {
      if (row === chosen) continue;
      duplicates.push({
        kept: chosen,
        dropped: row,
        reason: valuation.state === 'resolved' ? 'superseded by a more authoritative valuation' : 'same transfer, same valuation',
      });
    }
  }

  for (const [key, list] of withoutIndex) {
    const signature = signatureOf(list[0]);
    // A fallback match is allowed only when exactly one resolved transfer of this
    // signature carries exactly this content: then the record is that transfer,
    // missing only its index.
    const candidates = (resolvedBySignature.get(signature) ?? []).filter(entry => contentKey(entry.row) === key);
    if (candidates.length === 1) {
      const kept = candidates[0].row;
      for (const row of list) duplicates.push({ kept, dropped: row, reason: 'fallback match on a unique transfer' });
      continue;
    }
    // No unique match: the transfer association is unverified, so the stored
    // valuation is potential value, never confirmed value. The record is kept
    // whole and no price is attached to any location.
    const kept = chooseRepresentative(list);
    potential.push({ ...kept, indexResolved: false, associationVerified: false });
    for (const row of list) {
      if (row !== kept) duplicates.push({ kept, dropped: row, reason: 'identical record without a transfer index' });
    }
  }

  return {
    legs,
    potential,
    duplicates,
    conflicts,
    valuationConflicts,
    counts: {
      stored: stored.length,
      // Confirmed transfers: the transfer itself is established.
      unique: legs.length,
      confirmed: legs.length,
      duplicates: duplicates.length,
      conflictLocators: conflicts.length,
      conflictRows: quarantined,
      // Records whose index was never observed and whose transfer could not be
      // matched: potential value, never confirmed value.
      unresolved: potential.length,
      potentialRows: potential.length,
      // Transfers whose identity is confirmed but whose valuation is not.
      valuationConflictLocators: valuationConflicts.length,
      valuationConflictRows: conflictedRows,
      quarantined,
      transfers: legs.length + valuationConflicts.length,
    },
  };
}