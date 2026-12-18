import { useMemo, useState } from 'react';
import { MarkerType } from '@xyflow/react';
import TraceInstrument from '@/components/trace/TraceInstrument';
import { walletFlowGraph } from '@/lib/trace-flow-map';
import { validWallet } from '@/lib/trace-model';
import { categoryTone } from '@/lib/entity-labels';
import { knownTag } from '@/lib/known-accounts';
import { bridges } from '@/lib/bridges';
import { formatUsd } from '@/lib/trace-insights';
import { PRICE_ATTRIBUTION } from '@/lib/value-moved-config';
import '@/components/trace/value-moved.css';

const TOP = 15;

// Counterparty network with the bridge exits and, when a destination resolves,
// the EVM wallet that received the funds. Groups of five or more exits to the
// same bridge, chain and address collapse into one edge with a count.
export default function TraceCounterparties({ view, peers, bridged = [], labelFor, address, filament, onAddress, onFilament, onEvmWallet, priced, lookalikes = [], zone = 'utc' }) {
  const [labelMode, setLabelMode] = useState('top');
  // Programs and token mints sit in the trace as infrastructure, not as
  // counterparties, so the graph leaves them out until asked for them.
  const [showInfra, setShowInfra] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const infra = useMemo(() => {
    const programs = new Set(bridges.flatMap(bridge => bridge.programs ?? []));
    const mints = new Set();
    for (const row of view.rows) {
      for (const program of row.programs ?? []) programs.add(program);
      for (const flow of row.transfers) if (flow.token && flow.token !== 'SOL') mints.add(flow.token);
    }
    return { programs, mints };
  }, [view.rows]);
  const lookalikeSet = useMemo(() => new Set(lookalikes), [lookalikes]);
  const visiblePeers = useMemo(() => {
    const out = new Map();
    for (const [peer, flows] of peers) {
      // Programs and token mints are drawn by the instrument itself when the
      // toggle is on, so they never also become counterparty nodes.
      if (infra.mints.has(peer) || infra.programs.has(peer)) continue;
      if (!showInfra) {
        const category = labelFor?.(peer)?.category;
        if (category === 'protocol' || category === 'dex_pool') continue;
      }
      out.set(peer, flows);
    }
    return out;
  }, [peers, infra, showInfra, labelFor]);
  // Value moved decides which counterparties are worth a node; transfer count
  // stands in while the trace is unpriced.
  const rank = useMemo(() => {
    const totals = priced?.edgeTotals;
    if (!totals) return null;
    const byAddress = new Map();
    for (const [key, entry] of Object.entries(totals)) {
      const peer = key.slice(key.indexOf(':') + 1);
      byAddress.set(peer, (byAddress.get(peer) ?? 0) + (entry.usd ?? 0));
    }
    return peer => byAddress.get(peer) ?? 0;
  }, [priced]);
  const limit = showAll ? Math.max(1, visiblePeers.size) : TOP;
  const graph = useMemo(() => {
    const base = walletFlowGraph(view.root, visiblePeers, view.root, limit, rank);
    const nodes = base.nodes.map(node => {
      const label = labelFor?.(node.data.address);
      const tag = knownTag(node.data.address);
      const lookalike = lookalikeSet.has(node.data.address);
      if (!label && !tag && !lookalike) return node;
      const name = label ? `${label.entity} · ` : tag ? `${tag} · ` : '';
      return {
        ...node,
        data: {
          ...node.data,
          calloutLabel: `${lookalike ? 'Lookalike · ' : ''}${name}${node.data.calloutLabel}`,
          labelTone: lookalike ? 'gray' : label ? categoryTone(label.category) : 'gray',
          muted: lookalike || node.data.muted,
        },
        className: lookalike ? 'xc-node-muted' : node.className,
        ariaLabel: `${lookalike ? 'Lookalike address. ' : ''}${name}${node.ariaLabel}`,
      };
    });
    const edges = [...base.edges];
    const seen = new Set();
    for (const item of bridged) {
      // One bridge node per chain, so each hop has its own exit or entry.
      const inbound = item.direction === 'in';
      const chain = inbound
        ? (item.sourceChain || '')
        : (item.crossChain?.dest?.chainName || item.destChain || item.order?.chainName || '');
      const id = chain ? `bridge:${item.bridge.id}:${chain}` : `bridge:${item.bridge.id}`;
      const edgeId = `bridge-path:${id}:${inbound ? 'in' : 'out'}`;
      if (seen.has(edgeId)) continue;
      seen.add(edgeId);
      const name = chain
        ? inbound ? `${chain} → ${item.bridge.name}` : `${item.bridge.name} → ${chain}`
        : item.bridge.name;
      if (!nodes.some(node => node.id === id)) {
        nodes.push({
          id,
          data: { address: id, type: 'program', label: name, calloutLabel: `Bridge · ${name}`, labelTone: 'violet' },
          position: { x: 0, y: 0 },
          ariaLabel: name,
        });
      }
      const color = inbound ? '#1f8a52' : '#9945ff';
      edges.push({
        id: edgeId,
        source: inbound ? id : view.root,
        target: inbound ? view.root : id,
        color,
        type: 'funds',
        interactionWidth: 0,
        selectable: false,
        focusable: false,
        data: { transfers: [] },
        markerEnd: { type: MarkerType.ArrowClosed, color },
        ariaLabel: inbound ? `Bridge transfer received from ${name}` : `Bridged out through ${name}`,
      });
    }

    // Destination wallets, grouped by bridge + chain + address.
    const groups = new Map();
    for (const item of bridged) {
      const extra = item.crossChain;
      if (!extra?.dest) continue;
      const key = extra.groupKey || `${item.bridge.id}:${extra.dest.chainId}:${extra.dest.address}`;
      if (!groups.has(key)) groups.set(key, { extra, bridge: item.bridge, count: 0, confidence: extra.resolution?.confidence });
      groups.get(key).count += 1;
    }
    for (const group of groups.values()) {
      const { extra, bridge, count } = group;
      const chain = extra.dest.chainName;
      const bridgeNodeId = `bridge:${bridge.id}:${chain}`;
      const walletId = `evm:${extra.dest.chainId}:${extra.dest.address}`;
      if (!nodes.some(node => node.id === walletId)) {
        nodes.push({
          id: walletId,
          data: {
            address: extra.dest.address,
            type: 'program',
            label: `${chain} · ${extra.dest.addressShort}`,
            calloutLabel: `${chain} · ${extra.dest.addressShort}${count > 1 ? ` · ${count} exits` : ''}`,
            labelTone: 'cyan',
            muted: extra.dest.isContract === true,
          },
          className: extra.dest.isContract === true ? 'xc-node-muted' : undefined,
          position: { x: 0, y: 0 },
          ariaLabel: `Destination wallet on ${chain} ${extra.dest.address}`,
        });
      }
      const likely = group.confidence !== 'resolved';
      const label = count >= 5 ? `${bridge.name} → ${chain} · ${count} exits` : `${bridge.name} → ${chain}`;
      edges.push({
        id: `bridge-evm:${walletId}:${bridge.id}`,
        source: nodes.some(node => node.id === bridgeNodeId) ? bridgeNodeId : view.root,
        target: walletId,
        color: '#38bdf8',
        type: 'funds',
        label,
        interactionWidth: 0,
        selectable: false,
        focusable: false,
        style: likely ? { strokeDasharray: '6 4' } : undefined,
        data: { transfers: [], count },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#38bdf8' },
        ariaLabel: `${label}${likely ? '. Destination confidence: likely or unverified.' : ''}`,
      });
    }
    // Value moved rides as a second label line on each direct edge. Exact is a
    // solid filament, nearest dashed, unpriced dotted.
    const totals = priced?.edgeTotals;
    const ranked = totals
      ? Object.entries(totals).filter(([, entry]) => entry.usd != null).sort((a, b) => b[1].usd - a[1].usd)
      : [];
    const topIds = new Set(ranked.slice(0, 15).map(([key]) => `path:${key}`));
    const maxUsd = ranked[0]?.[1].usd || 1;
    const valueLabels = {};
    const decorated = edges.map(item => {
      const entry = item.id.startsWith('path:') ? totals?.[item.id.slice(5)] : null;
      if (!entry) return item;
      const valueText = entry.usd == null ? 'unpriced' : formatUsd(entry.usd);
      const labelled = labelMode === 'all' || (labelMode === 'top' && topIds.has(item.id));
      if (labelled) valueLabels[item.id] = valueText;
      const dash = entry.confidence === 'nearest' ? '6 4' : entry.confidence === 'unpriced' ? '2 4' : null;
      return {
        ...item,
        weight: entry.usd == null ? 0 : Math.min(1, entry.usd / maxUsd),
        style: { ...item.style, ...(dash ? { strokeDasharray: dash } : {}) },
        ariaLabel: `${item.ariaLabel}. Value moved ${valueText}, ${entry.confidence} price.`,
      };
    });
    return { nodes, edges: decorated, valueLabels: Object.keys(valueLabels).length ? valueLabels : null };
  }, [view.root, visiblePeers, bridged, labelFor, priced, labelMode, limit, rank, lookalikeSet]);

  if (!graph.edges.length) return <p className="doc-line">No direct transfers were found to map.</p>;
  return <div className="doc-graph vm-graph">
    <div className="vm-graph-tools">
      {/* How many counterparties this graph draws out of the ones read, so the
          count on the canvas never reads as the whole population. */}
      <span className="doc-count">{Math.min(visiblePeers.size, limit)} of {visiblePeers.size} counterparties drawn</span>
      <span className="vm-sort" role="group" aria-label="Counterparties shown">
        <button type="button" className="st-btn-quiet" aria-pressed={!showAll} onClick={() => setShowAll(false)}>Top {TOP}</button>
        <button type="button" className="st-btn-quiet" aria-pressed={showAll} onClick={() => setShowAll(true)}>Show all</button>
        <button type="button" className="st-btn-quiet" aria-pressed={showInfra} onClick={() => setShowInfra(value => !value)}>Show programs &amp; tokens</button>
      </span>
      {priced?.summary && <>
        <span className="vm-note">Labels</span>
        <span className="vm-sort" role="group" aria-label="Value labels">
          {[['top', 'Top 15'], ['all', 'All'], ['off', 'Off']].map(([value, label]) => <button
            key={value}
            type="button"
            className="st-btn-quiet"
            aria-pressed={labelMode === value}
            onClick={() => setLabelMode(value)}
          >{label}</button>)}
        </span>
        <span className="vm-legend" aria-label="Price confidence">
          <span><i aria-hidden="true"/>exact</span>
          <span><i className="nearest" aria-hidden="true"/>nearest</span>
          <span><i className="unpriced" aria-hidden="true"/>unpriced</span>
        </span>
        <a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{PRICE_ATTRIBUTION.label}</a>
      </>}
    </div>
    <TraceInstrument base={graph} view={view} label="Counterparty network" className="neuron-inline" valueLabels={graph.valueLabels}
      selectedNode={address} selectedEdge={filament} labelsOnHover zone={zone} showInfra={showInfra}
      onWallet={(event, node) => {
        if (node.id.startsWith('evm:')) {
          const [, chainId, evmAddress] = node.id.split(':');
          onEvmWallet?.({ chainId: Number(chainId), address: evmAddress });
          return;
        }
        const next = node.data.address ?? node.id;
        if (next !== view.root && validWallet(next)) onAddress(next);
      }}
      onRoute={(event, edge) => onFilament(edge.id)}/>
  </div>;
}