import { useMemo, useState } from 'react';
import { MarkerType } from '@xyflow/react';
import TraceInstrument from '@/components/trace/TraceInstrument';
import { walletFlowGraph } from '@/lib/trace-flow-map';
import { validWallet } from '@/lib/trace-model';
import { categoryTone } from '@/lib/entity-labels';
import { formatUsd } from '@/lib/trace-insights';
import { PRICE_ATTRIBUTION } from '@/lib/value-moved-config';
import '@/components/trace/value-moved.css';

// Counterparty network with the bridge exits and, when a destination resolves,
// the EVM wallet that received the funds. Groups of five or more exits to the
// same bridge, chain and address collapse into one edge with a count.
export default function TraceCounterparties({ view, peers, bridged = [], labelFor, address, filament, onAddress, onFilament, onEvmWallet, priced }) {
  const [labelMode, setLabelMode] = useState('top');
  const graph = useMemo(() => {
    const base = walletFlowGraph(view.root, peers);
    const nodes = base.nodes.map(node => {
      const label = labelFor?.(node.data.address);
      if (!label) return node;
      return {
        ...node,
        data: { ...node.data, calloutLabel: `${label.entity} · ${node.data.calloutLabel}`, labelTone: categoryTone(label.category) },
        ariaLabel: `${label.entity} · ${node.ariaLabel}`,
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
  }, [view.root, peers, bridged, labelFor, priced, labelMode]);

  if (!graph.edges.length) return <p className="doc-line">No direct transfers were found to map.</p>;
  return <div className="doc-graph vm-graph">
    {priced?.summary && <div className="vm-graph-tools">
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
    </div>}
    <TraceInstrument base={graph} view={view} label="Counterparty network" className="neuron-inline" valueLabels={graph.valueLabels}
      selectedNode={address} selectedEdge={filament}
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