// Cluster wallets: the counterparties that could plausibly be linked to the
// subject. Everything here is infrastructure or a service account and is moved
// out of the cluster list:
//   - a known account (src/lib/known-accounts.js)
//   - an address invoked as a program anywhere in the trace (executable)
//   - a pool vault authority: the far side of a swap transaction
//   - a labelled bridge, DEX pool or protocol
//   - a wallet so busy it behaves like a service (>1,000 transactions, or >50 in
//     the newest hour of the trace)
// Counts are separate transactions, never individual token-balance changes, so
// one swap counts as one transfer.
import { knownAccount, swapPrograms } from '@/lib/known-accounts';

const PROGRAM_CATEGORIES = new Set(['bridge', 'dex_pool', 'protocol']);
const BUSY_TOTAL = 1000;
const BUSY_HOUR = 50;

export function clusterWallets({ view, peers, labelFor, hops = [], limit = 6 }) {
  const root = view.root;
  // Every account invoked as a program is executable, not a wallet.
  const programs = new Set();
  const times = new Map();
  for (const row of view.rows) {
    if (row.sig && Number.isFinite(row.time)) times.set(row.sig, row.time);
    for (const program of row.programs ?? []) programs.add(program);
  }
  for (const hop of hops) {
    if (hop.program) programs.add(hop.program);
    for (const program of hop.bridge?.programs ?? []) programs.add(program);
    for (const program of hop.bridge?.transferPrograms ?? []) programs.add(program);
  }

  // In a swap the far side of the transfer is the pool's vault authority: it
  // owns the token accounts the trade moved through, and it is never a wallet
  // the subject chose to pay.
  const vaults = new Set();
  for (const row of view.rows) {
    if (!(row.programs ?? []).some(program => swapPrograms.has(program))) continue;
    for (const flow of row.transfers) {
      if (flow.a === flow.b) continue;
      if (flow.a === root && flow.b !== root) vaults.add(flow.b);
      if (flow.b === root && flow.a !== root) vaults.add(flow.a);
    }
  }

  const newest = view.rows.reduce((max, row) => (row.time > max ? row.time : max), 0);
  const hourAgo = newest - 3600;

  const cluster = [];
  const service = [];
  for (const [address, flows] of peers) {
    const inbound = new Set(flows.in.map(item => item.t.sig).filter(Boolean));
    const outbound = new Set(flows.out.map(item => item.t.sig).filter(Boolean));
    const signatures = new Set([...inbound, ...outbound]);
    const count = signatures.size || (flows.signatures?.size ?? 0);
    const lastHour = [...signatures].filter(sig => (times.get(sig) ?? 0) >= hourAgo).length;
    const label = labelFor?.(address) ?? null;
    const known = knownAccount(address);
    const reasons = [];
    if (known) reasons.push(known.label);
    if (programs.has(address)) reasons.push('program account');
    if (vaults.has(address)) reasons.push('pool vault authority');
    if (PROGRAM_CATEGORIES.has(label?.category)) reasons.push(`${label.entity || 'labeled'} · ${label.category.replace('_', ' ')}`);
    if (count > BUSY_TOTAL || lastHour > BUSY_HOUR) reasons.push('high transaction volume');
    const entry = {
      address,
      label: label?.entity ?? '',
      category: label?.category ?? '',
      tag: known?.tag ?? '',
      count,
      inbound: inbound.size,
      outbound: outbound.size,
      lastHour,
      reason: reasons[0] ?? '',
      reasons,
    };
    if (reasons.length) service.push(entry);
    else cluster.push(entry);
  }

  const byCount = (a, b) => b.count - a.count || a.address.localeCompare(b.address, 'en');
  return { cluster: cluster.sort(byCount).slice(0, limit), service: service.sort(byCount) };
}