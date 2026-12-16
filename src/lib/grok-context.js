import { formatUnits } from '@/components/Amount';
import { grokWalletUrl, stampUtc } from '@/lib/grok-bot';
import { tradedMints } from '@/lib/trace-insights';
import { tokenName, tokenSymbol } from '@/lib/trace-model';
import { exitKey } from '@/lib/cross-chain';
import { clusterWallets } from '@/lib/cluster-wallets';
import { knownTag } from '@/lib/known-accounts';

const entityName = (labelFor, address) => labelFor?.(address)?.entity ?? '';
const tagOf = address => knownTag(address);

// Everything the brief and the JSON snapshot need, read from the trace that is
// already on screen. Nothing here fetches or publishes anything.
export function buildGrokContext({ view, findings, entries = [], hops = [], labelFor, name, partial, crossChain, tokenSymbols = null }) {
  let funding = null;
  for (const [address, flows] of findings.peers) {
    for (const dir of ['in', 'out']) {
      for (const item of flows[dir]) {
        if (dir !== 'in' || !(item.t.time > 0)) continue;
        if (!funding || item.t.time < funding.time) {
          funding = {
            address,
            label: entityName(labelFor, address),
            tag: tagOf(address),
            time: item.t.time,
            at: stampUtc(item.t.time),
            amount: `${formatUnits(item.units, item.decimals)} ${tokenName(item.token)}`,
          };
        }
      }
    }
  }

  // The token the wallet actually traded: the busiest mint that is not SOL,
  // wrapped SOL or a stablecoin.
  const tokenCA = tradedMints(findings.peers, 1)[0] ?? '';

  // Service and protocol accounts are reported separately: they are never part
  // of the cluster of wallets that could be linked to the subject.
  const { cluster: clusters, service: serviceAccounts } = clusterWallets({ view, peers: findings.peers, labelFor, hops, limit: 6 });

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
    walletTag: tagOf(view.root),
    tokenCA,
    tokenSymbol: tokenCA ? (typeof tokenSymbols?.[tokenCA] === 'string' ? tokenSymbols[tokenCA] : tokenSymbols?.[tokenCA]?.symbol) || tokenSymbol(tokenCA) || '' : '',
    serviceAccounts,
    url: grokWalletUrl(view.root),
    stats: {
      pages: view.pages,
      transactions: view.rows.length,
      partial: !!partial || view.remaining > 0,
    },
    funder: funding ? {
      address: funding.address,
      label: funding.label,
      tag: funding.tag,
      at: funding.at,
      amount: funding.amount,
      note: 'Earliest inflow observed within the fetched trace window, not the wallet history before it.',
    } : null,
    clusters,
    exits,
    flows,
  };
}