import { useMemo } from 'react';
import { MarkerType } from '@xyflow/react';
import TraceInstrument from '@/components/trace/TraceInstrument';
import { walletFlowGraph } from '@/lib/trace-flow-map';
import { validWallet } from '@/lib/trace-model';
import { categoryTone } from '@/lib/entity-labels';

// Counterparty network with the bridge exits and, when a destination resolves,
// the EVM wallet that received the funds. Groups of five or more exits to the
// same bridge, chain and address collapse into one edge with a count.
export default function TraceCounterparties({ view, peers, bridged = [], labelFor, address, filament, onAddress, onFilament, onEvmWallet }) {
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
    return { nodes, edges };
  }, [view.root, peers, bridged, labelFor]);

  if (!graph.edges.length) return <p className="doc-line">No direct transfers were found to map.</p>;
  return <div className="doc-graph">
    <TraceInstrument base={graph} view={view} label="Counterparty network" className="neuron-inline"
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