// One pass over stored transfer records before any figure is computed.
//
// Three things happen here and nowhere else:
//
// 1. Duplicates collapse. A legacy row that carries only the decimal amount and a
//    current row that also carries exact base units describe the same transfer, so
//    they count once and the more complete representation is the one kept.
// 2. Conflicts are quarantined. Records at the same location that disagree about
//    any identity attribute are contradictory evidence: all of them are preserved,
//    none of them is counted, and the location carries no price.
// 3. A missing transfer index stays missing. A historical record without an index
//    is matched only when the evidence leaves exactly one possible transfer;
//    otherwise it is kept as an unresolved leg with no price attached.
import {
  canonicalAmount, compareTransfers, observedIndex, signatureOf,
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
  const duplicates = [];
  const conflicts = [];
  const resolvedBySignature = new Map();
  let quarantined = 0;

  for (const group of groups.values()) {
    let chosen = group.rows[0];
    const differing = new Set();
    for (const row of group.rows.slice(1)) {
      const { differences } = compareTransfers(chosen, row, { chain });
      for (const field of differences) differing.add(field);
      if (!differences.length && better(row, chosen) > 0) chosen = row;
    }
    if (differing.size) {
      // Two records at one location that disagree: both are kept as evidence,
      // neither is counted, and the location carries no price.
      conflicts.push({ locator: group.locator, fields: [...differing].sort(), rows: group.rows });
      quarantined += group.rows.length;
      continue;
    }
    legs.push(chosen);
    const signature = signatureOf(chosen);
    const list = resolvedBySignature.get(signature) ?? [];
    list.push({ locator: group.locator, row: chosen });
    resolvedBySignature.set(signature, list);
    for (const row of group.rows) {
      if (row !== chosen) duplicates.push({ kept: chosen, dropped: row, reason: 'same transfer, same location' });
    }
  }

  const unresolved = [];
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
    // No unique match: the transfer stays unresolved. Its own row is kept so the
    // value it carries is not lost, but no price is attached to it.
    const chosen = list.reduce((best, row) => (better(row, best) > 0 ? row : best), list[0]);
    legs.push({ ...chosen, indexResolved: false });
    for (const row of list) {
      if (row !== chosen) duplicates.push({ kept: chosen, dropped: row, reason: 'identical record without a transfer index' });
    }
    unresolved.push({ signature, rows: list });
  }

  return {
    legs,
    duplicates,
    conflicts,
    unresolved,
    counts: {
      stored: stored.length,
      unique: legs.length,
      duplicates: duplicates.length,
      conflictLocators: conflicts.length,
      conflictRows: quarantined,
      unresolved: legs.filter(leg => leg.indexResolved === false).length,
      quarantined,
    },
  };
}