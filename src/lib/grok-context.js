import { formatUnits } from '@/components/Amount';
import { grokWalletUrl, stampUtc } from '@/lib/grok-bot';
import { isStable } from '@/lib/trace-insights';
import { tokenName } from '@/lib/trace-model';
import { exitKey } from '@/lib/cross-chain';

const entityName = (labelFor, address) => labelFor?.(address)?.entity ?? '';

// Program accounts are not counterparties. A cluster list built from them says
// nothing about who the subject actually transacts with.
const PROGRAM_ACCOUNTS = new Set([
  '11111111111111111111111111111111',
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
  'ComputeBudget111111111111111111111111111111',
  'So11111111111111111111111111111111111111112',
]);
const PROGRAM_CATEGORIES = new Set(['bridge', 'dex_pool', 'protocol']);

function bridgePrograms(hops) {
  const accounts = new Set();
  for (const hop of hops) {
    if (hop.program) accounts.add(hop.program);
    for (const program of hop.bridge?.programs ?? []) accounts.add(program);
    for (const program of hop.bridge?.transferPrograms ?? []) accounts.add(program);
  }
  return accounts;
}

// Everything the brief and the JSON snapshot need, read from the trace that is
// already on screen. Nothing here fetches or publishes anything.
export function buildGrokContext({ view, findings, entries = [], hops = [], labelFor, name, partial, crossChain }) {
  let funding = null;
  const mints = new Map();
  for (const [address, flows] of findings.peers) {
    for (const dir of ['in', 'out']) {
      for (const item of flows[dir]) {
        if (item.token !== 'SOL' && !isStable(item.token) && String(item.token).length >= 32) {
          mints.set(item.token, (mints.get(item.token) ?? 0) + 1);
        }
        if (dir !== 'in' || !(item.t.time > 0)) continue;
        if (!funding || item.t.time < funding.time) {
          funding = {
            address,
            label: entityName(labelFor, address),
            time: item.t.time,
            at: stampUtc(item.t.time),
            amount: `${formatUnits(item.units, item.decimals)} ${tokenName(item.token)}`,
          };
        }
      }
    }
  }

  const programSet = bridgePrograms(hops);
  const clusters = [...findings.peers]
    .filter(([address]) => {
      const category = labelFor?.(address)?.category ?? '';
      return !PROGRAM_ACCOUNTS.has(address) && !PROGRAM_CATEGORIES.has(category) && !programSet.has(address);
    })
    .map(([address, flows]) => ({
      address,
      label: entityName(labelFor, address),
      category: labelFor?.(address)?.category ?? '',
      count: flows.in.length + flows.out.length,
      inbound: flows.in.length,
      outbound: flows.out.length,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const outbound = hops.filter(hop => hop.direction !== 'in');
  // Destinations come from the resolver state the cross-chain panel reads, not
  // only from the merged hop, so an exit that resolves while this brief is open
  // is counted on the next rebuild.
  const rows = crossChain?.rows ?? {};
  const destinationOf = hop => hop.crossChain?.dest ?? rows[exitKey(hop)]?.dest ?? null;
  const resolvedHops = outbound.filter(hop => destinationOf(hop));
  const destinations = new Map();
  for (const hop of resolvedHops) {
    const dest = destinationOf(hop);
    const key = `${dest.chainName}:${dest.address}`;
    const existing = destinations.get(key);
    if (existing) { existing.exits += 1; continue; }
    destinations.set(key, {
      bridge: hop.bridgeName ?? '',
      chain: dest.chainName,
      address: dest.address,
      amount: `${formatUnits(hop.units, hop.decimals)} ${tokenName(hop.token)}`,
      signature: hop.signature,
      exits: 1,
    });
  }

  // An unresolved exit is still evidence: the bridge lookup simply has no public
  // destination for it, so it is counted and listed rather than dropped.
  const unresolvedHops = outbound
    .filter(hop => !destinationOf(hop))
    .slice(0, 12)
    .map(hop => ({
      bridge: hop.bridgeName ?? '',
      signature: hop.signature,
      amount: `${formatUnits(hop.units, hop.decimals)} ${tokenName(hop.token)}`,
      at: stampUtc(hop.time),
      explorer: hop.explorerName ?? '',
      explorer_url: hop.explorerUrl ?? '',
    }));
  const exits = {
    total: outbound.length,
    resolved: resolvedHops.length,
    unresolved: outbound.length - resolvedHops.length,
    destinations: [...destinations.values()].slice(0, 8),
    unresolved_hops: unresolvedHops,
  };

  const flows = [...entries]
    .slice(0, 60)
    .reverse()
    .map(entry => ({
      time: entry.time,
      at: stampUtc(entry.time),
      direction: entry.inbound ? 'in' : 'out',
      amount: `${formatUnits(entry.units, entry.decimals)} ${tokenName(entry.token)}`,
      token: entry.token,
      counterparty: entry.counterparty,
      label: entry.label?.entity ?? '',
      signature: entry.signature,
    }));

  return {
    wallet: view.root,
    name: name || '',
    label: entityName(labelFor, view.root),
    tokenCA: [...mints].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
    url: grokWalletUrl(view.root),
    stats: {
      pages: view.pages,
      transactions: view.rows.length,
      partial: !!partial || view.remaining > 0,
    },
    funder: funding ? {
      address: funding.address,
      label: funding.label,
      at: funding.at,
      amount: funding.amount,
      note: 'Earliest inflow observed within the fetched trace window, not the wallet history before it.',
    } : null,
    clusters,
    exits,
    flows,
  };
}