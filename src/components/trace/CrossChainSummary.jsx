import { useMemo, useState } from 'react';
import { mutedSummary } from '@/lib/cross-chain';
import { EVM_CHAINS } from '@/lib/cross-chain-config';
import { toNumber } from '@/lib/cross-chain-analysis';

// Summary strip above the exit list, plus the single muted-transfers line that
// expands to the rule and the address each muted item imitates.
export default function CrossChainSummary({ hops, bridgeSummary, wallets, pending }) {
  const [open, setOpen] = useState(false);
  const exits = useMemo(() => hops.filter(hop => hop.crossChain), [hops]);
  const resolved = exits.filter(hop => hop.crossChain.dest);
  const walletCount = new Set(resolved.map(hop => hop.crossChain.groupKey));
  const chains = [...new Set(resolved.map(hop => EVM_CHAINS[hop.crossChain.dest.chainId]?.name).filter(Boolean))];
  const muted = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const wallet of Object.values(wallets ?? {})) {
      if (!wallet?.address || seen.has(`${wallet.chainId}:${wallet.address}`)) continue;
      seen.add(`${wallet.chainId}:${wallet.address}`);
      for (const item of wallet.muted ?? []) list.push({ ...item, chain: wallet.chainName });
    }
    return list;
  }, [wallets]);

  const walletGroups = useMemo(() => {
    const map = new Map();
    for (const hop of resolved) {
      const key = hop.crossChain.groupKey;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(hop);
    }
    return [...map.entries()].map(([key, list]) => {
      const matched = list.filter(hop => hop.crossChain.receivedUnits).length;
      const sameToken = new Set(list.map(hop => hop.crossChain.reconciliation?.sentToken)).size === 1;
      const sent = list.reduce((sum, hop) => sum + toNumber(hop.crossChain.reconciliation?.sentUnits, hop.crossChain.reconciliation?.sentDecimals), 0);
      const received = list.reduce((sum, hop) => sum + toNumber(hop.crossChain.receivedUnits, hop.crossChain.receivedDecimals), 0);
      return { key, count: list.length, matched, chain: list[0].crossChain.dest.chainName, address: list[0].crossChain.dest.addressShort, sameToken, sent, received, token: list[0].crossChain.reconciliation?.sentToken ?? '' };
    });
  }, [resolved]);

  if (!exits.length && !pending && !bridgeSummary?.detected) return null;
  return <div className="xc-summary">
    <div className="xc-summary-row">
      {/* A detected bridge request is not an exit. The request count, the count
          with a destination identified, and the resolved count are three
          different things and are named as such. */}
      <span><strong>{bridgeSummary?.detected ?? exits.length}</strong> bridge requests detected</span>
      <span><strong>{bridgeSummary?.resolved ?? resolved.length}</strong> with a destination identified</span>
      <span><strong>{walletCount.size}</strong> destination wallet{walletCount.size === 1 ? '' : 's'}</span>
      {chains.length > 0 && <span>{chains.join(' · ')}</span>}
      {pending > 0 && <span className="xc-pending">Resolving {pending} destination{pending === 1 ? '' : 's'}…</span>}
    </div>
    {walletGroups.length > 0 && <ul className="xc-groups">
      {walletGroups.map(group => <li key={group.key}>
        <span className="xc-chip">{group.chain}</span>
        <span className="mono">{group.address}</span>
        <span>{group.count} request{group.count === 1 ? '' : 's'} · {group.matched}/{group.count} matched{group.matched < group.count ? ` · ${group.count - group.matched} unmatched` : ''}</span>
        <span className="mono">
          {group.sameToken ? `sent ${group.sent.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${group.token}` : 'multiple tokens sent'}
          {group.received > 0 ? ` · received ${group.received.toLocaleString('en-US', { maximumFractionDigits: 6 })}` : ''}
        </span>
      </li>)}
    </ul>}
    {muted.length > 0 && <>
      <p className="xc-muted-line">
        {muted.length} transfer{muted.length === 1 ? '' : 's'} hidden as likely address poisoning or fake tokens
        <button type="button" className="xc-review" onClick={() => setOpen(value => !value)}>{open ? 'Hide' : 'Review'}</button>
      </p>
      {open && <ul className="xc-muted-list">
        {muted.slice(0, 30).map((item, index) => <li key={`${item.rule}:${index}`}>
          <span className="xc-tag" data-confidence="unavailable">{item.rule.replaceAll('_', ' ')}</span>
          <span>{item.detail}</span>
          {item.matchedTo && <span className="mono">imitates {item.matchedTo}</span>}
        </li>)}
      </ul>}
      <p className="xc-meta">{mutedSummary(muted.length)}</p>
    </>}
  </div>;
}