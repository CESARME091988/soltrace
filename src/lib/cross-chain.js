// Client glue: turn detected Solana bridge hops into exit requests, merge the
// resolved CrossChainBridgeExit records back onto the hops (existing hop fields
// untouched, new optional fields only) and group exits for the graph.
import { crossChain, EVM_CHAINS, chainIdFor, shortAddress } from '@/lib/cross-chain-config';
import { tokenText } from '@/lib/cross-chain-analysis';

export const LOOKUP_BRIDGES = new Set(['debridge', 'wormhole', 'mayan', 'relay', 'cctp']);

export const exitKey = hop => `${hop.bridgeId}:${hop.signature}`;

export function crossChainExits(hops, hints = {}) {
  if (!crossChain.enabled) return [];
  const seen = new Set();
  const out = [];
  for (const hop of hops) {
    if (hop.direction === 'in') continue;
    if (!LOOKUP_BRIDGES.has(hop.bridgeId)) continue;
    const key = exitKey(hop);
    if (seen.has(key)) continue;
    seen.add(key);
    const hint = hints[hop.key] ?? hints[key] ?? null;
    out.push({
      key,
      bridge: hop.bridgeId,
      signature: hop.signature,
      time: hop.time,
      sentUnits: hop.units,
      sentDecimals: hop.decimals,
      sentToken: hop.token,
      destChain: hop.destChain || hop.order?.chainName || '',
      destAddress: hop.destAddress || hop.order?.receiver || '',
      apiSent: hop.order?.giveAmount ? String(hop.order.giveAmount) : '',
      apiReceived: hop.order?.takeAmount ? String(hop.order.takeAmount) : '',
      apiReceivedToken: hop.order?.takeMeta?.symbol ?? '',
      order: hop.order
        ? { receiver: hop.order.receiver, chainName: hop.order.chainName, takeAmount: hop.order.takeAmount, takeMeta: hop.order.takeMeta }
        : undefined,
      ...(hint?.address ? { hint: hint.address, hintChain: hint.chainName } : {}),
    });
  }
  return out;
}

// Merges resolved destination data onto hops. A hop with no destination keeps
// exactly its previous shape.
export function applyCrossChain(hops, rows, wallets) {
  if (!rows || !Object.keys(rows).length) return hops;
  return hops.map(hop => {
    const extra = rows[exitKey(hop)];
    if (!extra) return hop;
    // An unresolved exit still carries its fallback line, so the Relay input can
    // appear; a hop with nothing new keeps exactly its previous shape.
    if (!extra.dest && !extra.fallback && !extra.destChainName && !extra.relay) return hop;
    const wallet = extra.dest ? wallets?.[`${extra.dest.chainId}:${extra.dest.address}`] : null;
    return {
      ...hop,
      crossChain: {
        ...extra,
        dest: extra.dest ? { ...extra.dest, isContract: wallet?.isContract ?? extra.dest.isContract } : null,
      },
    };
  });
}

export const exitsOf = hops => hops.filter(hop => hop.crossChain?.dest);

export function groupCrossChainExits(hops) {
  const groups = new Map();
  for (const hop of exitsOf(hops)) {
    const key = hop.crossChain.groupKey || `${hop.bridgeId}:${hop.crossChain.dest.chainId}:${hop.crossChain.dest.address}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(hop);
  }
  return groups;
}

export const chainBadge = chainId => EVM_CHAINS[chainId]?.badge ?? '';

export const confidenceLabel = resolution => {
  const confidence = resolution?.confidence ?? 'unavailable';
  if (confidence === 'resolved') return 'Reported by the bridge';
  if (confidence === 'likely') return 'Likely destination';
  if (confidence === 'unverified') return 'Unverified';
  return 'Destination unavailable';
};

export const walletKey = (chainId, address) => `${chainId}:${address}`;

// One canonical destination amount everywhere: the matched on-chain inflow, else
// the bridge's fulfilled output. The bridge's own "after fees" figure on the hop
// is never used once a resolved exit exists, so headline and inner card agree.
export function canonicalReceived(extra) {
  if (!extra) return '';
  if (extra.reconciliation?.receivedText) return extra.reconciliation.receivedText;
  const amount = String(extra.receivedAmount ?? '').trim();
  if (!amount) return '';
  const token = String(extra.receivedToken ?? '').trim();
  return token && !amount.toUpperCase().includes(token.toUpperCase()) ? `${amount} ${token}` : amount;
}

// One line per exit for the Bridged out panel and the case report.
export function exitDestinationText(hop) {
  const extra = hop.crossChain;
  if (!extra) return '';
  if (extra.dest) {
    return `${extra.dest.chainName} · ${extra.dest.address}`;
  }
  if (extra.destChainName) return `${extra.destChainName} · no EVM follow-up`;
  return extra.fallback || 'Destination details unavailable.';
}

export function exitReconciliationText(reconciliation) {
  if (!reconciliation) return '';
  const parts = [`sent ${reconciliation.sentText}`];
  if (reconciliation.receivedText) parts.push(`received ${reconciliation.receivedText}`);
  if (reconciliation.sameAsset && reconciliation.feeDeltaText) parts.push(`fee ${reconciliation.feeDeltaText}${reconciliation.feePercent ? ` (${reconciliation.feePercent})` : ''}`);
  if (!reconciliation.sameAsset && reconciliation.impliedRateText) parts.push(`implied ${reconciliation.impliedRateText}`);
  if (reconciliation.status === 'mismatch') parts.push('amounts differ');
  return parts.join(' · ');
}

// One sentence for the reports: muted items never enter totals or counts.
export const mutedSummary = count => count > 0
  ? `${count} transfer${count === 1 ? '' : 's'} on the destination chains were hidden as likely address poisoning or fake tokens.`
  : '';

export function crossChainTimelineEntries(hops, wallets) {
  const entries = [];
  for (const hop of hops) {
    const extra = hop.crossChain;
    if (!extra?.dest) continue;
    if (extra.receivedUnits) {
      entries.push({
        key: `evm-in:${exitKey(hop)}`,
        kind: 'received',
        time: Number(extra.receivedTime) || hop.time + 1,
        chainId: extra.dest.chainId,
        chainName: extra.dest.chainName,
        address: extra.dest.address,
        amount: extra.reconciliation?.receivedText ?? '',
        hash: extra.receivedTxHash || extra.destTxHash,
        bridge: hop.bridgeName,
      });
    }
    const wallet = wallets?.[walletKey(extra.dest.chainId, extra.dest.address)];
    for (const next of wallet?.hops ?? []) {
      entries.push({
        key: `evm-out:${next.key}`,
        kind: 'sent',
        time: next.time,
        chainId: extra.dest.chainId,
        chainName: extra.dest.chainName,
        address: extra.dest.address,
        to: next.to,
        from: next.from,
        amount: tokenText(next.units, next.decimals, next.token),
        label: next.label,
        hash: next.hash,
      });
    }
  }
  return entries.sort((a, b) => b.time - a.time);
}

export { chainIdFor, shortAddress };