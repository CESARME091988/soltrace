// Pass-through and flash-loan churn.
//
// A counterparty or transaction that moves roughly the same quantity of one
// token in and out inside a single transaction, or within a few seconds of it,
// is passing value through the wallet rather than settling it. Matching is per
// token, per direction, and on quantities, never on dollar totals, and the tag
// is always a likely classification rather than a proven flash loan.
const NEAR = 0.95;
const WINDOW = 10;

// Aggregate split legs of the same asset with the same peer. Match only a
// bounded burst (or one transaction), with each leg allocated at most once.
export function markChurn(entries) {
  const keys = new Set();
  const peers = new Set();
  const matches = [];
  const groups = new Map();
  for (const entry of entries ?? []) {
    const quantity = entry.amount ?? Number(entry.units) / (10 ** Number(entry.decimals ?? 0));
    if (!entry.counterparty || !entry.token || !Number.isFinite(quantity) || quantity <= 0) continue;
    const id = `${entry.counterparty}|${entry.token}`;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push({ ...entry, quantity });
  }
  let pairs = 0;
  for (const group of groups.values()) {
    const byTime = group.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
    const byTx = new Map();
    for (const leg of byTime) {
      if (!leg.signature) continue;
      if (!byTx.has(leg.signature)) byTx.set(leg.signature, []);
      byTx.get(leg.signature).push(leg);
    }
    const match = (legs, source) => {
      const available = legs.filter(leg => !keys.has(leg.key));
      const sum = (inbound, field) => available.reduce((total, leg) => total + (leg.inbound === inbound ? (leg[field] ?? 0) : 0), 0);
      const incoming = sum(true, 'quantity');
      const outgoing = sum(false, 'quantity');
      if (Math.min(incoming, outgoing) <= 0 || Math.min(incoming, outgoing) < NEAR * Math.max(incoming, outgoing)) return;
      if (Math.max(sum(true, 'usd'), sum(false, 'usd')) < 100) return;
      available.forEach(leg => keys.add(leg.key));
      peers.add(available[0].counterparty);
      pairs += 1;
      matches.push({ legs: available, source });
    };
    for (const legs of byTx.values()) match(legs, 'transaction');
    let end = 0;
    for (let start = 0; start < byTime.length; start++) {
      const first = byTime[start];
      if (!(first.time > 0) || keys.has(first.key)) continue;
      end = Math.max(end, start + 1);
      while (end < byTime.length && byTime[end].time - first.time <= WINDOW) end++;
      match(byTime.slice(start, end), 'burst');
    }
  }
  return { keys, peers, pairs, matches };
}