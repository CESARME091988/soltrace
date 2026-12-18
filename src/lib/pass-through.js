// Match a transaction before considering nearby transfers. Normalize decimal
// precision per asset; equivalent SOL and wrapped SOL quantities share a unit.
import { WRAPPED_SOL_MINT } from '@/lib/transfer-identity';
const asset = leg => leg.token === WRAPPED_SOL_MINT ? 'SOL' : leg.token;
const amount = leg => Number(leg.units) / 10 ** (leg.decimals ?? 0);
const close = (a, b, ratio) => a > 0 && b > 0 && Math.min(a,b) >= ratio * Math.max(a,b);

export const balancedTransaction = (incoming, outgoing) => close(incoming, outgoing, .98);

export function markChurn(entries = []) {
  const keys = new Set(), peers = new Set(), transactions = new Map();
  let pairs = 0;
  const tag = legs => {
    for (const leg of legs) { keys.add(leg.key); peers.add(leg.counterparty); }
    pairs++;
  };
  const list = entries.filter(e => e?.token && Number.isFinite(amount(e)) && amount(e) > 0);
  for (const leg of list) {
    if (!leg.signature) continue;
    const id = `${leg.signature}:${asset(leg)}`;
    if (!transactions.has(id)) transactions.set(id, []);
    transactions.get(id).push(leg);
  }
  for (const legs of transactions.values()) {
    let incoming = 0, outgoing = 0;
    for (const leg of legs) {
      if (leg.inbound) incoming += amount(leg); else outgoing += amount(leg);
    }
    if (balancedTransaction(incoming, outgoing)) tag(legs);
  }
  // Separate transactions require the same counterparty. An individual loan
  // can also match inside a larger transaction containing unrelated movements.
  const ordered = list.filter(e => !keys.has(e.key)).sort((a,b) => b.time-a.time || a.key.localeCompare(b.key));
  for (const [i,a] of ordered.entries()) {
    if (keys.has(a.key)) continue;
    for (let j=i+1; j<ordered.length; j++) {
      const b = ordered[j];
      if (Math.abs(a.time-b.time)>60) break;
      if (keys.has(b.key) || a.inbound===b.inbound || asset(a)!==asset(b)) continue;
      const sameTx = a.signature && a.signature===b.signature;
      if (!sameTx && a.counterparty!==b.counterparty) continue;
      if (close(amount(a), amount(b), sameTx ? .98 : .95)) { tag([a,b]); break; }
    }
  }
  return { keys, peers, pairs };
}