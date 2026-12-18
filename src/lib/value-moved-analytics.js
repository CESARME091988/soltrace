// Shared analytics over priced transfers: dedupe, round trips, subject totals,
// time buckets, token mix, destinations and top wallets.
// Pure functions, no I/O — the server and the UI read the same numbers.
import {
  directionOf, hopOf, transferIdentity, transferLocator, locatorResolved,
} from '@/lib/transfer-identity';
import { reconcileRows } from '@/lib/transfer-reconcile';
import { markChurn } from '@/lib/pass-through';
import { reconcileBridges, rowAssetKey } from '@/lib/bridge-reconciliation';

const CHURN_SECONDS = 60;
// A flash loan comes back a little different in size once fees and slippage are
// counted, so a round trip is matched within five percent.
const CHURN_TOLERANCE = 0.05;
const BUCKET_TARGET = 160;
const BUCKET_STEPS = [300, 900, 3600, 21600, 86400];

export const usdOf = row => (row.confidence === 'unpriced' ? 0 : Number(row.value_usd) || 0);
export const isPriced = row => row.confidence !== 'unpriced';

// One identity for a transfer, shared with persistence, the price index, the
// timeline, the exports and the tests. It carries the leg's own index and its
// exact amount, so two legs of one transaction that share endpoints and differ
// only in size are never collapsed into one.
const dedupeKey = row => transferIdentity(row);

export const transferKey = row => dedupeKey(row);

// The canonical order of two legs: when they moved, then the transfer's own
// identity. Used wherever equal timestamps would otherwise fall back to the
// order the records happened to arrive in.
const compareIdentities = (a, b) => {
  const left = dedupeKey(a);
  const right = dedupeKey(b);
  return left === right ? 0 : (left < right ? -1 : 1);
};
const canonicalRows = (a, b) => ((Number(a.block_time) || 0) - (Number(b.block_time) || 0)) || compareIdentities(a, b);

// The price index the report reads: one chip per transfer leg, keyed by the
// locator (signature plus the leg's index). Records that disagree about the same
// location are quarantined and left without a chip, and a record whose index was
// never observed has no location to join on, so it carries no price either.
export function priceIndex(rows, wallet) {
  const {
    legs, conflicts, counts, potential, valuationConflicts,
  } = reconcileRows(rows);
  const chips = {};
  const edges = {};
  const sources = new Set();
  const ambiguous = conflicts.map(conflict => conflict.locator);
  let pricedCount = 0;
  let unpricedCount = 0;
  for (const row of legs) {
    const unpricedRow = row.confidence === 'unpriced';
    const locator = transferLocator(row);
    if (locatorResolved(locator)) {
      chips[locator] = {
        v: unpricedRow ? null : Number(row.value_usd) || 0,
        c: row.confidence,
        p: unpricedRow ? null : Number(row.price_usd) || 0,
        s: row.source ?? '',
        t: row.point_time ?? 0,
        n: row.note ?? '',
        a: Number(row.amount) || 0,
        m: row.mint ?? '',
        h: hopOf(row),
      };
    }
    if (!unpricedRow) sources.add(row.source ?? 'coin_history');
    // Only a transfer the subject is an actual endpoint of is a direct
    // relationship. A transfer between two counterparties is context for the
    // trace: it never becomes a subject receipt, payment or exposure.
    const direction = directionOf(row, wallet);
    if (direction === 'out' || direction === 'in') {
      const peer = direction === 'out' ? row.to_address : row.from_address;
      if (peer) {
        const edgeKey = `${direction}:${peer}`;
        const edge = edges[edgeKey] ?? { usd: 0, priced: false, nearest: false };
        if (unpricedRow) {
          edges[edgeKey] = edge;
        } else {
          edge.usd += Number(row.value_usd) || 0;
          edge.priced = true;
          if (row.confidence === 'nearest') edge.nearest = true;
          edges[edgeKey] = edge;
        }
      }
    }
    if (unpricedRow) unpricedCount += 1; else pricedCount += 1;
  }
  const edgeTotals = {};
  for (const [key, edge] of Object.entries(edges)) {
    edgeTotals[key] = {
      usd: edge.priced ? round(edge.usd) : null,
      confidence: !edge.priced ? 'unpriced' : edge.nearest ? 'nearest' : 'exact',
    };
  }
  return {
    chips,
    edgeTotals,
    sources: [...sources],
    ambiguous,
    // Where the two withheld populations sit, so a surface can name them instead
    // of silently showing fewer transfers than were stored.
    unresolvedLocators: potential.map(transferLocator),
    valuationConflicts: valuationConflicts.map(entry => entry.locator),
    counts: { total: (rows ?? []).length, priced: pricedCount, unpriced: unpricedCount },
    reconcile: { ...counts, conflicts, unresolved: counts.unresolved },
  };
}

const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

// Native SOL and wrapped SOL are one token to a reader of the trace, so a loan
// taken in one and repaid in the other still nets out.
const WSOL = 'So11111111111111111111111111111111111111112';
const tokenKey = row => (row.mint === WSOL || row.mint === 'SOL' ? 'SOL' : String(row.mint ?? ''));
const sameSize = (value, target) => target > 0 && Math.abs(value - target) / target <= CHURN_TOLERANCE;

// A bridge or a labeled exchange is where value exits, so a leg that lands
// there is never churn, whatever else happened in its transaction.
//
// A leg a detected bridge hop carries is an exit by transaction evidence even
// when the account that received it has no label: the hop index is keyed by the
// leg's own locator, so only the legs the request actually used qualify.
export const exitFinder = (labelFor, bridgeNameFor, hopLegs = null, refundLocators = null) => subject => {
  const row = subject && typeof subject === 'object' ? subject : null;
  if (row && hopLegs?.has(transferLocator(row))) return true;
  // A verified refund returns the subject's own deposit: it is the same value
  // coming back, never a cycle of new funds, so it is held out of churn matching
  // exactly like an exit. Its transfer record stays in the trace.
  if (row && refundLocators?.has(transferLocator(row))) return true;
  const address = row ? (row.direction === 'out' ? row.to_address : row.from_address) : subject;
  if (!address) return false;
  if (bridgeNameFor?.(address)) return true;
  const label = labelFor?.(address);
  return label?.category === 'bridge' || label?.category === 'cex_hot' || label?.category === 'cex_deposit';
};

// One row per (signature, mint, amount, from, to), with the subject direction.
//
// Churn is the same funds cycling through the wallet, not value that moved: a
// token that comes in and goes out of one transaction, or within a minute of it,
// for the same size within five percent, is one round trip even when the lender
// and the recipient are different addresses. Native and wrapped SOL count as one
// token, and a leg that lands at a bridge or an exchange is never churn.
// Non-empty subsets of the counterparty groups, up to a bounded size, in a fixed
// order. A set is how a single inflow can legitimately leave to more than one
// counterparty, and the bound keeps the search deterministic and cheap: beyond a
// few groups a matching total is a coincidence rather than evidence.
const subsetsOf = (list, maxSize) => {
  const out = [];
  const walk = (start, current) => {
    if (current.length) out.push([...current]);
    if (current.length >= maxSize) return;
    for (let i = start; i < list.length; i += 1) {
      current.push(list[i]);
      walk(i + 1, current);
      current.pop();
    }
  };
  walk(0, []);
  return out;
};

export function prepareRows(rows, wallet, exitOf = () => false) {
  // Duplicates collapse and conflicts are quarantined before anything is counted,
  // so a legacy decimal record and the same record with exact base units are one
  // transfer here, in the totals, in the exports and in the table.
  const reconciled = reconcileRows(rows);
  const unique = new Map();
  // Sorted before the map is built, so a repeated identity resolves the same way
  // whatever order the records arrived in.
  for (const row of [...reconciled.legs].sort(canonicalRows)) {
    unique.set(dedupeKey(row), { ...row, direction: directionOf(row, wallet) });
  }
  const entries = [...unique.entries()];
  // Churn is the same funds cycling through the wallet. Two shapes count, and a
  // leg that lands at a bridge or an exchange is never churn.
  const churn = new Set();
  // How each matched leg was matched: inside one transaction, or by the
  // one-minute burst rule. The two are different strengths of evidence.
  const churnSource = new Map();
  // The pairs as committed, so a caller (and a test) can read which return leg
  // matched which movement instead of re-deriving it from the totals.
  const pairs = [];
  const legs = entries.filter(([, row]) => (row.direction === 'in' || row.direction === 'out')
    && !exitOf(row));

  // One transaction: the subject's legs of a token net against each other,
  // counterparty by counterparty. A flash loan borrowed from one program and
  // repaid to another is one round trip even though the addresses differ, and a
  // repayment split over several transfers still matches the loan it repays.
  const byTx = new Map();
  const splitMatches = markChurn(legs.map(([key, row]) => ({ key, counterparty: row.direction === 'in' ? row.from_address : row.to_address, token: tokenKey(row), amount: Number(row.amount), time: row.block_time, signature: row.signature, inbound: row.direction === 'in', usd: usdOf(row) })));
  for (const { legs: matched, source } of splitMatches.matches) {
    const inbound = matched.find(leg => leg.inbound);
    for (const leg of matched) {
      churn.add(leg.key);
      churnSource.set(leg.key, source);
      if (!leg.inbound) pairs.push({ inKey: inbound.key, outKey: leg.key, source });
    }
  }
  for (const entry of legs) {
    if (churn.has(entry[0])) continue;
    const key = `${entry[1].signature}|${tokenKey(entry[1])}`;
    const list = byTx.get(key);
    if (list) list.push(entry); else byTx.set(key, [entry]);
  }
  for (const list of byTx.values()) {
    const ins = list.filter(([, row]) => row.direction === 'in');
    const outs = list.filter(([, row]) => row.direction === 'out');
    if (!ins.length || !outs.length) continue;
    const byPeer = new Map();
    for (const entry of outs) {
      const list2 = byPeer.get(entry[1].to_address);
      if (list2) list2.push(entry); else byPeer.set(entry[1].to_address, [entry]);
    }
    // A group is several transfers to one counterparty, so a repayment split over
    // several transfers still matches the loan it repays. Competing groups are
    // allocated as a set whose total conserves the inflow: one borrowed quantity
    // cannot satisfy two full groups, and a set that sums to more than the inflow
    // is not a return of it. The rank is evidence first: a set paid to the wallet
    // that sent the inflow is the return of that inflow, and it outranks a set
    // paid to anyone else however exactly its total lines up. Then the quantity
    // the set conserves, then the number of groups, then the identities, so equal
    // candidates always resolve the same way.
    const groups = [...byPeer.entries()].map(([peer, group]) => ({
      peer,
      group,
      total: group.reduce((sum, [, row]) => sum + (Number(row.amount) || 0), 0),
    }));
    const candidates = [];
    for (const [inKey, inflow] of ins) {
      const target = Number(inflow.amount) || 0;
      if (target <= 0) continue;
      for (const subset of subsetsOf(groups, groups.length <= 6 ? groups.length : 2)) {
        const total = subset.reduce((sum, item) => sum + item.total, 0);
        if (!sameSize(total, target)) continue;
        candidates.push({
          inKey,
          subset,
          peers: subset.map(item => item.peer),
          sameParty: subset.some(item => item.peer && item.peer === inflow.from_address) ? 0 : 1,
          exact: Math.abs(total - target) < 1e-9 ? 0 : 1,
          difference: Math.abs(total - target),
          count: subset.length,
        });
      }
    }
    const setKey = candidate => candidate.peers.join('|');
    candidates.sort((a, b) => a.sameParty - b.sameParty || a.exact - b.exact
      || a.difference - b.difference || a.count - b.count
      || (a.inKey < b.inKey ? -1 : a.inKey > b.inKey ? 1 : 0)
      || (setKey(a) < setKey(b) ? -1 : setKey(a) > setKey(b) ? 1 : 0));
    // One inflow funds one set, and one counterparty group is funded by one
    // inflow: a quantity already allocated is never allocated again, whatever
    // else the transaction holds. A second independent group of the same size is
    // a separate movement, not a second return of the first.
    const usedIn = new Set();
    const usedPeers = new Set();
    for (const candidate of candidates) {
      if (usedIn.has(candidate.inKey)) continue;
      if (candidate.peers.some(peer => usedPeers.has(peer))) continue;
      usedIn.add(candidate.inKey);
      for (const peer of candidate.peers) usedPeers.add(peer);
      churn.add(candidate.inKey);
      churnSource.set(candidate.inKey, 'transaction');
      for (const item of candidate.subset) {
        for (const [outKey] of item.group) {
          churn.add(outKey);
          churnSource.set(outKey, 'transaction');
          pairs.push({ inKey: candidate.inKey, outKey, source: 'transaction' });
        }
      }
    }
  }

  // One burst: an inflow and an outflow of a token of the same size within a
  // minute of each other, whichever wallets they came from and went to.
  const byToken = new Map();
  for (const entry of legs) {
    if (churn.has(entry[0])) continue;
    const key = tokenKey(entry[1]);
    const list = byToken.get(key);
    if (list) list.push(entry); else byToken.set(key, [entry]);
  }
  const at = row => row.block_time ?? 0;
  // How many committed matches had a second candidate equally close on every
  // evidence axis. The identity order still decides, but the match is disclosed
  // rather than presented as established.
  let ambiguities = 0;
  for (const token of [...byToken.keys()].sort()) {
    const list = byToken.get(token);
    const ins = list.filter(([, row]) => row.direction === 'in');
    const outs = list.filter(([, row]) => row.direction === 'out');
    // Every qualifying pair is ranked before any is committed. Evidence first: a
    // return that comes back from the wallet the funds went to outranks a closer
    // number that comes back from someone else, so a funding transfer is matched
    // to its own swap output instead of to an unrelated receipt of a similar size.
    // Then the quantity the pair conserves, then the time it took, then the two
    // identities, so equal candidates always resolve the same way whatever order
    // the records arrived in.
    const candidates = [];
    for (const [inKey, inflow] of ins) {
      const target = Number(inflow.amount) || 0;
      if (target <= 0) continue;
      for (const [outKey, outflow] of outs) {
        const gap = at(outflow) - at(inflow);
        if (gap > CHURN_SECONDS || gap < -CHURN_SECONDS) continue;
        const quantity = Number(outflow.amount) || 0;
        if (!sameSize(quantity, target)) continue;
        candidates.push({
          inKey,
          outKey,
          sameParty: outflow.to_address && outflow.to_address === inflow.from_address ? 0 : 1,
          exact: Math.abs(quantity - target) < 1e-9 ? 0 : 1,
          difference: Math.abs(quantity - target),
          distance: Math.abs(gap),
        });
      }
    }
    const rank = (a, b) => a.sameParty - b.sameParty || a.exact - b.exact
      || a.difference - b.difference || a.distance - b.distance
      || (a.inKey < b.inKey ? -1 : a.inKey > b.inKey ? 1 : 0)
      || (a.outKey < b.outKey ? -1 : a.outKey > b.outKey ? 1 : 0);
    candidates.sort(rank);
    // One inflow satisfies one outflow and one outflow is the return of one
    // inflow. A quantity already allocated is never allocated again, so a single
    // receipt cannot be counted as the return of two different movements.
    const usedIn = new Set();
    const usedOut = new Set();
    for (const candidate of candidates) {
      if (usedIn.has(candidate.inKey) || usedOut.has(candidate.outKey)) continue;
      usedIn.add(candidate.inKey);
      usedOut.add(candidate.outKey);
      churn.add(candidate.inKey);
      churnSource.set(candidate.inKey, 'burst');
      churn.add(candidate.outKey);
      churnSource.set(candidate.outKey, 'burst');
      pairs.push({ inKey: candidate.inKey, outKey: candidate.outKey, source: 'burst' });
    }
    for (const candidate of candidates) {
      if (!usedIn.has(candidate.inKey)) continue;
      const rival = candidates.find(other => other.inKey === candidate.inKey
        && other.outKey !== candidate.outKey
        && other.sameParty === candidate.sameParty
        && other.exact === candidate.exact
        && other.difference === candidate.difference
        && other.distance === candidate.distance);
      if (rival) ambiguities += 1;
    }
  }
  const list = entries.map(([, row]) => row);
  // What `rows` carries is confirmed value only. These two populations are held
  // out of every confirmed figure: a record whose transfer association could not
  // be verified, and a transfer whose own valuations contradict each other.
  const potential = (reconciled.potential ?? []).map(row => ({ ...row, direction: directionOf(row, wallet) }));
  return {
    rows: list,
    churn,
    churnSource,
    churnAmbiguities: ambiguities,
    churnPairs: pairs,
    churnInfo: churnInfo(list, churn),
    reconcile: reconciled.counts,
    potential,
    valuationConflicts: reconciled.valuationConflicts ?? [],
  };
}

// ── round-trip evidence ────────────────────────────────────
// A matched return is not a flash loan. A flash loan is an instruction the
// protocol itself records: the same transaction borrows and repays inside one
// program call. The heuristic below matches sizes and timing; only protocol
// evidence raises a match to a verified flash loan.
const FLASH_PROGRAMS = {
  KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD: 'Kamino Lend',
  '3vbBHRPS4mib1Y7DWCV5Y1mDxzSe47Vr7Cqu3snhU7Gc': 'Kamino reserve',
};

export const CHURN_CLASSES = {
  verified: 'Verified flash-loan activity',
  suspected: 'Suspected round-trip activity',
  other: 'Other matched return',
  unresolved: 'Unresolved round trip',
};

// `evidence` is a map of signature -> { programs, type, source } from the
// retrieved transaction. Without it a match can only be suspected.
export function churnClasses(rows, churn, source = new Map(), evidence = null) {
  const classes = new Map();
  for (const row of rows ?? []) {
    const key = dedupeKey(row);
    if (!churn?.has(key)) continue;
    const tx = evidence?.get?.(row.signature) ?? null;
    const programs = tx?.programs ?? [];
    const protocol = programs.find(program => FLASH_PROGRAMS[program]);
    const instruction = String(tx?.type ?? '').toUpperCase();
    const flash = !!protocol && /FLASH/.test(instruction);
    // A match with no transaction evidence to inspect is a suspicion and nothing
    // more; a transaction that was inspected and shows no flash instruction is a
    // matched return of another kind.
    const id = flash ? 'verified' : tx ? 'other' : 'suspected';
    classes.set(key, {
      id,
      label: CHURN_CLASSES[id],
      protocol: protocol ? FLASH_PROGRAMS[protocol] : '',
      evidence: flash
        ? `the transaction records a ${FLASH_PROGRAMS[protocol]} flash instruction (${instruction})`
        : tx
          ? 'the match rests on size and timing only, with no flash-loan instruction in the transaction'
          : 'no retrieved transaction evidence accompanies this leg',
    });
  }
  const counts = { verified: 0, suspected: 0, other: 0, unresolved: 0 };
  for (const entry of classes.values()) counts[entry.id] += 1;
  return { classes, counts };
}

// The churn badge: how many transactions cycled, how much value cycled through
// them, and how long the burst lasted.
export function churnInfo(rows, churn) {
  const signatures = new Set();
  const times = [];
  let outUsd = 0;
  let inUsd = 0;
  let legs = 0;
  for (const row of rows) {
    if (!churn.has(dedupeKey(row))) continue;
    legs += 1;
    if (row.signature) signatures.add(row.signature);
    if (row.block_time) times.push(row.block_time);
    if (!isPriced(row)) continue;
    if (row.direction === 'out') outUsd += usdOf(row);
    else if (row.direction === 'in') inUsd += usdOf(row);
  }
  const first = times.length ? Math.min(...times) : 0;
  const last = times.length ? Math.max(...times) : 0;
  return {
    legs,
    txCount: signatures.size,
    // What left and came back, so the two legs are not counted twice.
    usd: round(outUsd || inUsd),
    outUsd: round(outUsd),
    inUsd: round(inUsd),
    first,
    last,
    seconds: last > first ? last - first : 0,
  };
}

// Every dollar figure below names the population it is computed from. Two
// populations exist and are never mixed: the subject's own legs, and every leg in
// the retrieved transactions. Only `in` and `out` legs are subject legs; a
// transfer between two counterparties is transaction-wide activity, a transfer
// from the subject to itself moves no value between parties, and a leg with a
// missing endpoint is unknown.
//
// `rows` is the confirmed population. Two kinds of evidence are deliberately
// outside it and are reported, not summed: an unverified transfer association
// (`potential`) and a valuation whose evidence contradicts itself
// (`valuationConflicts`). Neither can make a confirmed figure larger.
export function totalsOf(rows, churn, reconcile = null, populations = null) {
  let netOutUsd = 0;
  let receivedUsd = 0;
  let movedOutUsd = 0;
  let movedInUsd = 0;
  let subjectGrossUsd = 0;
  let transactionGrossUsd = 0;
  let churnUsd = 0;
  let pricedCount = 0;
  let unpricedCount = 0;
  let outCount = 0;
  let inCount = 0;
  let churnCount = 0;
  let transactionPricedCount = 0;
  let transactionUnpricedCount = 0;
  let thirdPartyUsd = 0;
  let thirdPartyCount = 0;
  let selfUsd = 0;
  let selfCount = 0;
  let unknownUsd = 0;
  let unknownCount = 0;
  for (const row of rows) {
    const priced = isPriced(row);
    const usd = usdOf(row);
    const direction = row.direction ?? 'unknown';
    // Transaction-wide gross: every priced leg, whoever its endpoints are.
    if (priced) { transactionGrossUsd += usd; transactionPricedCount += 1; } else transactionUnpricedCount += 1;
    if (direction === 'peer') { thirdPartyCount += 1; if (priced) thirdPartyUsd += usd; continue; }
    if (direction === 'self') { selfCount += 1; if (priced) selfUsd += usd; continue; }
    if (direction === 'unknown') { unknownCount += 1; if (priced) unknownUsd += usd; continue; }
    const isChurn = churn.has(dedupeKey(row));
    if (priced) { pricedCount += 1; subjectGrossUsd += usd; } else unpricedCount += 1;
    if (isChurn) { churnCount += 1; churnUsd += usd; }
    if (!priced) continue;
    // Everything the wallet moved, churn included.
    if (direction === 'out') movedOutUsd += usd;
    else if (direction === 'in') movedInUsd += usd;
    if (isChurn) continue;
    if (direction === 'out') { outCount += 1; netOutUsd += usd; }
    if (direction === 'in') { inCount += 1; receivedUsd += usd; }
  }

  // Held-back evidence: counted and valued, never added to a confirmed figure.
  const potential = populations?.potential ?? [];
  let unresolvedPotentialUsd = 0;
  let unresolvedPricedCount = 0;
  for (const row of potential) {
    if (!isPriced(row)) continue;
    unresolvedPricedCount += 1;
    unresolvedPotentialUsd += usdOf(row);
  }
  const disputed = [];
  for (const entry of populations?.valuationConflicts ?? []) {
    for (const row of entry.rows ?? []) {
      if (row.confidence === 'unpriced') continue;
      disputed.push(Number(row.value_usd) || 0);
    }
  }

  return {
    // Subject only, churn included.
    grossUsd: round(subjectGrossUsd),
    subjectGrossUsd: round(subjectGrossUsd),
    movedOutUsd: round(movedOutUsd),
    movedInUsd: round(movedInUsd),
    // The headline "value moved" figure: churn is in it, so it can never be
    // mistaken for what the wallet lost.
    netMovedUsd: round(movedOutUsd - movedInUsd),
    // Subject only, churn excluded.
    netOutUsd: round(netOutUsd),
    receivedUsd: round(receivedUsd),
    netDrainedUsd: round(netOutUsd - receivedUsd),
    churnUsd: round(churnUsd),
    churnCount,
    // Transaction wide: every leg in the retrieved transactions.
    transactionGrossUsd: round(transactionGrossUsd),
    thirdPartyUsd: round(thirdPartyUsd),
    thirdPartyCount,
    selfUsd: round(selfUsd),
    selfCount,
    unknownUsd: round(unknownUsd),
    unknownCount,
    // The denominators. Coverage and every subject dollar use the subject legs.
    pricedCount,
    unpricedCount,
    transactionPricedCount,
    transactionUnpricedCount,
    outCount,
    inCount,
    transferCount: rows.length,
    confirmedTransfers: rows.length,
    stored: reconcile?.stored ?? rows.length,
    duplicates: reconcile?.duplicates ?? 0,
    conflictLocators: reconcile?.conflictLocators ?? 0,
    conflictRows: reconcile?.conflictRows ?? 0,
    // Unverified transfer associations: a stored valuation, never confirmed value,
    // so it enters no subject figure and no coverage denominator.
    unresolved: reconcile?.unresolved ?? potential.length,
    unresolvedCount: potential.length,
    unresolvedPricedCount,
    unresolvedPotentialUsd: round(unresolvedPotentialUsd),
    // One confirmed transfer with contradicting valuations: the range is disclosed
    // and the definitive figure is withheld until the evidence agrees.
    valuationConflictCount: (populations?.valuationConflicts ?? []).length,
    valuationConflictLowUsd: disputed.length ? round(Math.min(...disputed)) : null,
    valuationConflictHighUsd: disputed.length ? round(Math.max(...disputed)) : null,
  };
}

function bucketize(flows, times) {
  if (!times.length) return { seconds: BUCKET_STEPS[0], points: [] };
  const min = Math.min(...times);
  const max = Math.max(...times);
  const span = Math.max(1, max - min);
  const seconds = BUCKET_STEPS.find(step => span / step <= BUCKET_TARGET) ?? BUCKET_STEPS[BUCKET_STEPS.length - 1];
  const start = Math.floor(min / seconds) * seconds;
  const count = Math.floor((max - start) / seconds) + 1;
  const points = Array.from({ length: count }, (_, index) => ({
    t: start + index * seconds, in: 0, out: 0, bridge: 0, top: '', topUsd: 0,
  }));
  const tokens = points.map(() => new Map());
  for (const flow of flows) {
    const index = Math.floor((flow.t - start) / seconds);
    const point = points[index];
    if (!point) continue;
    if (flow.direction === 'out') point.out += flow.usd;
    else if (flow.direction === 'in') point.in += flow.usd;
    if (flow.bridge && flow.direction === 'out') point.bridge += flow.usd;
    const perToken = tokens[index];
    perToken.set(flow.symbol, (perToken.get(flow.symbol) ?? 0) + flow.usd);
  }
  for (const [index, perToken] of tokens.entries()) {
    for (const [symbol, usd] of perToken) {
      if (usd > points[index].topUsd) { points[index].top = symbol; points[index].topUsd = usd; }
    }
  }
  return {
    seconds,
    points: points.map(point => ({ t: point.t, in: round(point.in), out: round(point.out), bridge: round(point.bridge), top: point.top })),
  };
}

function sparkline(points, read, cumulative = true) {
  if (!points.length) return [];
  const series = [];
  let running = 0;
  for (const point of points) {
    const value = read(point);
    running += value;
    series.push(cumulative ? running : value);
  }
  const step = Math.max(1, Math.ceil(series.length / 40));
  const sampled = series.filter((_, index) => index % step === 0);
  const max = Math.max(...sampled, 1);
  return sampled.map(value => round(value / max, 3));
}

function destinationGroup(address, labelFor, bridgeNameFor) {
  const bridge = bridgeNameFor(address);
  if (bridge) return { id: `bridge:${bridge}`, label: bridge, kind: 'bridge' };
  const label = labelFor(address);
  if (!label) return null;
  if (label.category === 'bridge') return { id: `bridge:${label.entity}`, label: label.entity || 'Bridge', kind: 'bridge' };
  if (label.category === 'cex_hot' || label.category === 'cex_deposit') {
    return { id: `cex:${label.entity || 'cex'}`, label: label.entity || 'CEX', kind: 'cex' };
  }
  return null;
}

// Classified outbound value: what the subject sent that the trace can attribute
// to an exit. Bridges and labeled exchanges are counted leg by leg, as observed.
// Every other counterparty is netted: what the subject sent it minus what it sent
// back, so a wallet that passed the funds on and returned them nets to nothing. A
// counterparty the trace never saw move the funds again is disclosed as "not
// traced further" rather than counted as a final destination.
//
// `bridge` is the reconciliation of the detected hops. A deposit is recognised by
// the request its transaction carries, not only by the address it landed at, so a
// bridge whose deposit account has no label still classifies as a bridge. A
// verified refund of one of those requests cancels that part of the initiation.
export function traceToFinal(rows, churn, wallet, labelFor, bridgeNameFor, bridge = null) {
  const kept = rows.filter(row => !churn.has(dedupeKey(row)));
  let bridgesUsd = 0;
  let exchangesUsd = 0;
  let bridgeCount = 0;
  let exchangeCount = 0;
  let bridgeRefundUsd = 0;
  let bridgeRefundCount = 0;
  const bridgeRole = row => bridge?.byLocator?.get(transferLocator(row)) ?? null;
  const peers = new Map();
  const outbound = new Set();
  for (const row of kept) {
    if (row.from_address) outbound.add(row.from_address);
    if (!isPriced(row) || (row.direction !== 'out' && row.direction !== 'in')) continue;
    const usd = usdOf(row);
    if (row.direction === 'out') {
      const group = destinationGroup(row.to_address, labelFor, bridgeNameFor);
      const evidence = bridgeRole(row);
      if (group?.kind === 'bridge' || evidence?.role === 'initiation') { bridgesUsd += usd; bridgeCount += 1; continue; }
      if (group?.kind === 'cex') { exchangesUsd += usd; exchangeCount += 1; continue; }
      const entry = peers.get(row.to_address) ?? { sent: 0, received: 0 };
      entry.sent += usd;
      peers.set(row.to_address, entry);
      continue;
    }
    // A refund the reconciliation verified against a specific request returns to
    // the subject and cancels that part of the initiation. Any other arrival from
    // a bridge is a separate movement and is not netted against a deposit.
    if (bridge?.refundLocators?.has(transferLocator(row))) {
      bridgeRefundUsd += usd;
      bridgeRefundCount += 1;
      continue;
    }
    if (destinationGroup(row.from_address, labelFor, bridgeNameFor)) continue;
    const entry = peers.get(row.from_address) ?? { sent: 0, received: 0 };
    entry.received += usd;
    peers.set(row.from_address, entry);
  }

  let counterpartiesUsd = 0;
  let notTracedUsd = 0;
  let notTracedCount = 0;
  for (const [address, entry] of peers) {
    const net = entry.sent - entry.received;
    if (!(net > 0)) continue;
    if (outbound.has(address)) counterpartiesUsd += net;
    else { notTracedUsd += net; notTracedCount += 1; }
  }

  let drained = 0;
  for (const row of kept) {
    if (!isPriced(row)) continue;
    if (row.direction === 'out') drained += usdOf(row);
    else if (row.direction === 'in') drained -= usdOf(row);
  }
  drained = Math.max(0, drained);
  // A verified refund cancels the part of the initiation it returned, so the
  // bridge figure is the net outstanding, never the gross deposit.
  const bridgeNetUsd = Math.max(0, bridgesUsd - bridgeRefundUsd);
  // The total can never exceed what the wallet drained; the cap falls on the
  // netted remainder, the only part that can be counted twice.
  const observed = bridgeNetUsd + exchangesUsd;
  if (observed + counterpartiesUsd > drained) counterpartiesUsd = Math.max(0, drained - observed);

  return {
    usd: round(bridgeNetUsd + exchangesUsd + counterpartiesUsd),
    // Classified bridge initiation value, as deposited.
    bridgeInitiatedUsd: round(bridgesUsd),
    bridgeRefundUsd: round(bridgeRefundUsd),
    bridgeRefundCount,
    bridgeNetUsd: round(bridgeNetUsd),
    bridgesUsd: round(bridgeNetUsd),
    exchangesUsd: round(exchangesUsd),
    counterpartiesUsd: round(counterpartiesUsd),
    notTracedUsd: round(notTracedUsd),
    notTracedCount,
    bridgeCount,
    exchangeCount,
  };
}

export function buildValueAnalytics({
  rows, wallet, labelFor = () => null, bridgeNameFor = () => null, includeChurn = false,
  hops = null, evidence = null,
}) {
  // The detected hops are reconciled against the priced legs before anything is
  // counted, so a bridge deposit is classified from its own transaction evidence
  // and a verified refund cancels the deposit it returns.
  const bridge = reconcileBridges({ hops: hops ?? [], rows, wallet });
  const {
    rows: unique, churn, churnSource, churnInfo: churnStats, reconcile, potential, valuationConflicts,
  } = prepareRows(rows, wallet, exitFinder(labelFor, bridgeNameFor, bridge.byLocator, bridge.refundLocators));
  const totals = totalsOf(unique, churn, reconcile, { potential, valuationConflicts });
  const final = traceToFinal(unique, churn, wallet, labelFor, bridgeNameFor, bridge);
  // The reconciliation is the single source for bridge value: the deposit asset
  // it established, net of the refunds it verified. The leg walk above still
  // counts the legs, so its total is corrected by the difference rather than
  // replaced, keeping the classified outbound total consistent with its parts.
  const bridgeDelta = round(bridge.metrics.outboundNetUsd - final.bridgesUsd);
  if (bridgeDelta !== 0) {
    final.bridgesUsd = round(bridge.metrics.outboundNetUsd);
    final.usd = round(Math.max(0, final.usd + bridgeDelta));
  }
  final.bridgeInitiatedUsd = bridge.metrics.outboundUsd;
  final.bridgeRefundUsd = bridge.metrics.outboundRefundedUsd;
  final.bridgeNetUsd = bridge.metrics.outboundNetUsd;
  // Classified outbound value is always churn-free, whatever the view is showing.
  totals.exitedUsd = final.usd;
  totals.exitedBridgesUsd = final.bridgesUsd;
  totals.exitedExchangesUsd = final.exchangesUsd;
  totals.exitedCounterpartiesUsd = final.counterpartiesUsd;
  totals.exitedNotTracedUsd = final.notTracedUsd;
  totals.exitedNotTracedCount = final.notTracedCount;
  totals.exitedBridgeCount = final.bridgeCount;
  totals.exitedExchangeCount = final.exchangeCount;
  // Bridge evidence, kept apart: an initiation, a settlement, a refund and an
  // unresolved request are four different statements about the same funds.
  totals.bridgeInitiatedUsd = final.bridgeInitiatedUsd;
  totals.bridgeRefundedUsd = final.bridgeRefundUsd;
  totals.bridgeNetOutstandingUsd = final.bridgeNetUsd;
  totals.bridgeSettledUsd = bridge.metrics.settledUsd;
  totals.bridgeMetrics = bridge.metrics;
  totals.bridgeRequests = bridge.requests.length;
  // Round-trip evidence: only a recorded flash instruction is a verified flash
  // loan; everything else stays a suspected or unresolved match.
  const roundTrips = churnClasses(unique, churn, churnSource, evidence);
  totals.churnClasses = roundTrips.counts;
  totals.verifiedFlashLoanUsd = round(unique
    .filter(row => roundTrips.classes.get(dedupeKey(row))?.id === 'verified')
    .reduce((sum, row) => sum + usdOf(row), 0));
  const tokens = new Map();
  const wallets = new Map();
  const groups = new Map();
  const flows = [];
  const times = [];
  let largest = null;
  let bridgesUsd = 0;
  let exchangesUsd = 0;
  let bridgeCount = 0;

  for (const row of unique) {
    if (!isPriced(row)) continue;
    const usd = usdOf(row);
    const isChurn = churn.has(dedupeKey(row));
    const symbol = row.symbol || `${String(row.mint ?? '').slice(0, 4)}…`;
    times.push(row.block_time ?? 0);
    // Churn is a leg and its return, not value that moved: unless the reader
    // asked to see it, it stays out of the token mix, the destinations, the top
    // wallets and the chart.
    if (isChurn && !includeChurn) continue;
    // A transfer between two counterparties is context for the trace, not value
    // the subject moved; it stays in the transaction-wide gross only.
    if (row.direction !== 'out' && row.direction !== 'in') continue;

    const token = tokens.get(symbol) ?? { symbol, name: row.token_name || '', usd: 0, count: 0 };
    if (!token.name && row.token_name) token.name = row.token_name;
    token.usd += usd;
    token.count += 1;
    tokens.set(symbol, token);

    const peer = row.direction === 'out' ? row.to_address : row.direction === 'in' ? row.from_address : null;
    if (peer) {
      const entry = wallets.get(peer) ?? { address: peer, outUsd: 0, inUsd: 0, count: 0 };
      if (row.direction === 'out') entry.outUsd += usd; else entry.inUsd += usd;
      entry.count += 1;
      wallets.set(peer, entry);
    }
    if (!isChurn && (!largest || usd > largest.usd)) {
      largest = {
        usd: round(usd), symbol, time: row.block_time ?? 0,
        address: row.direction === 'out' ? row.to_address : row.from_address,
        direction: row.direction, signature: row.signature,
      };
    }
    if (row.direction !== 'out') {
      flows.push({ t: row.block_time ?? 0, direction: row.direction, usd, symbol, bridge: false });
      continue;
    }
    const group = peer ? destinationGroup(peer, labelFor, bridgeNameFor) : null;
    if (group?.kind === 'bridge') { bridgesUsd += usd; bridgeCount += 1; }
    if (group?.kind === 'cex') exchangesUsd += usd;
    if (group) {
      const entry = groups.get(group.id) ?? { ...group, usd: 0, count: 0, addresses: [] };
      entry.usd += usd;
      entry.count += 1;
      if (entry.addresses.length < 60) entry.addresses.push(peer);
      groups.set(group.id, entry);
    }
    flows.push({ t: row.block_time ?? 0, direction: 'out', usd, symbol, bridge: group?.kind === 'bridge' });
  }

  // Destinations: labeled groups first, then the five largest plain wallets,
  // and everything else folded into Other.
  const labeled = [...groups.values()].sort((a, b) => b.usd - a.usd);
  const plain = [...wallets.values()]
    .filter(entry => entry.outUsd > 0 && !destinationGroup(entry.address, labelFor, bridgeNameFor))
    .sort((a, b) => b.outUsd - a.outUsd);
  const top = plain.slice(0, 5).map(entry => {
    const label = labelFor(entry.address);
    return {
      id: `wallet:${entry.address}`,
      label: label?.entity || shortAddress(entry.address),
      kind: 'wallet',
      usd: entry.outUsd,
      count: entry.count,
      addresses: [entry.address],
    };
  });
  const rest = plain.slice(5);
  const destinations = [...labeled, ...top];
  if (rest.length) {
    destinations.push({
      id: 'other',
      label: 'Other',
      kind: 'other',
      usd: rest.reduce((sum, entry) => sum + entry.outUsd, 0),
      count: rest.reduce((sum, entry) => sum + entry.count, 0),
      addresses: rest.slice(0, 60).map(entry => entry.address),
    });
  }

  const buckets = bucketize(flows, times);
  const sparklines = {
    netOut: sparkline(buckets.points, point => point.out),
    received: sparkline(buckets.points, point => point.in),
    bridges: sparkline(buckets.points, point => point.bridge),
    largest: sparkline(buckets.points, point => Math.max(point.out, point.in), false),
  };

  return {
    totals,
    reconcile,
    churn: churnStats,
    largest,
    bridgesUsd: round(bridgesUsd),
    exchangesUsd: round(exchangesUsd),
    bridgeCount,
    buckets,
    tokens: [...tokens.values()].sort((a, b) => b.usd - a.usd).map(token => ({ ...token, usd: round(token.usd) })),
    topWallets: [...wallets.values()]
      .sort((a, b) => (b.outUsd + b.inUsd) - (a.outUsd + a.inUsd))
      .slice(0, 5)
      .map(entry => ({
        address: entry.address,
        label: labelFor(entry.address)?.entity ?? '',
        category: labelFor(entry.address)?.category ?? '',
        outUsd: round(entry.outUsd),
        inUsd: round(entry.inUsd),
        count: entry.count,
      })),
    destinations: destinations.map(group => ({ ...group, usd: round(group.usd) })),
    sparklines,
  };
}

// A stored investigation summary is a snapshot of the run that wrote it. Every
// dollar field is recomputed from the stored transfer records on each read, so
// reopening an investigation can never present an older, unreconciled figure as
// the current one. The stored blob still supplies what only it knows: when the
// pricing ran and which trace it covered.
export function reconcileSummary(stored, analytics, counterparties = []) {
  if (!stored) return null;
  const totals = analytics?.totals ?? null;
  if (!totals) return stored;
  const perWallet = (counterparties ?? [])
    .map(entry => ({
      address: entry.address,
      usd: round((Number(entry.outUsd) || 0) + (Number(entry.inUsd) || 0)),
      count: Number(entry.count) || 0,
      cluster: '',
    }))
    .sort((a, b) => b.usd - a.usd);
  return {
    ...stored,
    totalUsd: totals.grossUsd,
    pricedCount: totals.pricedCount,
    unpricedCount: totals.unpricedCount,
    perWallet,
    toExchangesUsd: totals.exitedExchangesUsd ?? stored.toExchangesUsd ?? 0,
    toBridgesUsd: totals.exitedBridgesUsd ?? stored.toBridgesUsd ?? 0,
    transactionGrossUsd: totals.transactionGrossUsd,
    thirdPartyUsd: totals.thirdPartyUsd,
    unresolvedUsd: totals.unresolvedPotentialUsd,
    unresolvedLegs: totals.unresolvedCount,
    valuationConflictLegs: totals.valuationConflictCount,
    basis: 'historical',
    source: 'reconciled',
  };
}

// "12 s", "4 min", "1 h 20 min": how long a churn burst lasted.
export function durationText(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return `${total} s`;
  const minutes = Math.round(total / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function shortAddress(address) {
  const text = String(address ?? '');
  return text.length > 12 ? `${text.slice(0, 4)}…${text.slice(-4)}` : text;
}

// Never claim a complete price set unless it is complete.
export function pricingStatus(priced, unpriced) {
  if (!unpriced) return 'All transfers priced';
  return `${priced} of ${priced + unpriced} priced · ${unpriced} unpriced (tiny, no market data)`;
}