// Pass-through and flash-loan churn.
//
// A counterparty or transaction that moves roughly the same quantity of one
// token in and out inside a single transaction, or within a few seconds of it,
// is passing value through the wallet rather than settling it. Matching is per
// token, per direction, and on quantities, never on dollar totals, and the tag
// is always a likely classification rather than a proven flash loan.
const NEAR = 0.95; // the smaller quantity is at least 95% of the larger
const WINDOW = 60; // seconds: one transaction, or the few seconds around it

const quantity = entry => {
  try {
    const value = Number(BigInt(entry.units));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
};

// Entries arrive newest first, so the walk stops as soon as the time gap exceeds
// the window. Each leg is consumed at most once, so one inbound leg can never
// satisfy two outbound legs.
export function markChurn(entries) {
  const keys = new Set();
  const peers = new Set();
  const list = (entries ?? []).filter(entry => entry && entry.token && entry.units != null);
  const used = new Set();
  let pairs = 0;
  for (let i = 0; i < list.length; i += 1) {
    const a = list[i];
    if (used.has(a.key)) continue;
    const amountA = quantity(a);
    if (!(amountA > 0)) continue;
    for (let j = i + 1; j < list.length; j += 1) {
      const b = list[j];
      if (Math.abs((a.time ?? 0) - (b.time ?? 0)) > WINDOW) break;
      if (b.token !== a.token || b.inbound === a.inbound || used.has(b.key)) continue;
      const amountB = quantity(b);
      if (!(amountB > 0)) continue;
      if (Math.min(amountA, amountB) / Math.max(amountA, amountB) < NEAR) continue;
      used.add(a.key);
      used.add(b.key);
      keys.add(a.key);
      keys.add(b.key);
      peers.add(a.counterparty);
      peers.add(b.counterparty);
      pairs += 1;
      break;
    }
  }
  return { keys, peers, pairs };
}