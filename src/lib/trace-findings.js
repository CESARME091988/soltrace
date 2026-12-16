import { baseUnits } from '@/lib/transfer-amount';

function increment(map, key) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function ranked(map) {
  return [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'));
}

export function traceFindings({ root, rows, accounts }) {
  const rootHistory = accounts.get(root);
  const peers = new Map(), days = new Map(), sources = new Map(), assets = new Set();
  let incoming = 0, outgoing = 0, solIn = 0n, solOut = 0n;
  let transactions = 0, dated = 0, transfersFound = 0, failed = 0, swaps = 0, labeled = 0;
  let first = Infinity, last = -Infinity;
  for (const row of rows) {
    let direct = false;
    // The transfer's own index travels with it, so a leg can always be
    // identified again inside its transaction. An amount that cannot be parsed
    // never throws here: the leg is kept and its amount reads as unavailable.
    for (const [legIndex, f] of (row.failed ? [] : row.transfers ?? []).entries()) {
      if (f.a === f.b || (f.a !== root && f.b !== root)) continue;
      const units = baseUnits(f);
      if (units !== null && units <= 0n) continue;
      direct = true;
      const inbound = f.b === root;
      const peer = inbound ? f.a : f.b;
      if (!peers.has(peer)) peers.set(peer, { in: [], out: [], signatures: new Set() });
      const entry = peers.get(peer);
      entry[inbound ? 'in' : 'out'].push({ ...f, legIndex, t: row });
      entry.signatures.add(row.sig);
      assets.add(f.token);
      if (inbound) { incoming++; if (f.token === 'SOL' && units !== null) solIn += units; }
      else { outgoing++; if (f.token === 'SOL' && units !== null) solOut += units; }
    }
    if (!direct && !rootHistory?.has(row.sig)) continue;
    transactions++;
    if (direct) transfersFound++;
    if (row.failed) failed++;
    else {
      if (row.type === 'SWAP') swaps++;
      if (row.source && row.source !== 'UNKNOWN' && row.source !== 'UNLABELED') { increment(sources, row.source); labeled++; }
    }
    if (row.time > 0) {
      const day = new Date(row.time * 1000).toISOString().slice(0, 10);
      increment(days, day); dated++; first = Math.min(first, row.time); last = Math.max(last, row.time);
    }
  }
  const topPeer = ranked(new Map([...peers].map(([address, p]) => [address, p.in.length + p.out.length])))[0];
  const repeated = [...peers.values()].filter(p => p.signatures.size > 1).length;
  return { peers, topPeer, repeated, incoming, outgoing, solIn, solOut, assets: assets.size, transactions, transfersFound, dated, failed, swaps, labeled, peak: ranked(days)[0], activeDays: days.size, first, last, source: ranked(sources)[0] };
}