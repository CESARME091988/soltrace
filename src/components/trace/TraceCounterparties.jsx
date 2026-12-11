import { useMemo } from 'react';
import { MarkerType } from '@xyflow/react';
import TraceInstrument from '@/components/trace/TraceInstrument';
import { walletFlowGraph } from '@/lib/trace-flow-map';
import { validWallet } from '@/lib/trace-model';
import { categoryTone } from '@/lib/entity-labels';

export default function TraceCounterparties({ view, peers, bridged = [], labelFor, address, filament, onAddress, onFilament }) {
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
      const chain = inbound ? (item.sourceChain || '') : (item.destChain || item.order?.chainName || '');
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
    return { nodes, edges };
  }, [view.root, peers, bridged, labelFor]);

  if (!graph.edges.length) return <p className="doc-line">No direct transfers were found to map.</p>;
  return <div className="doc-graph">
    <TraceInstrument base={graph} view={view} label="Counterparty network" className="neuron-inline"
      selectedNode={address} selectedEdge={filament}
      onWallet={(event, node) => { const next = node.data.address ?? node.id; if (next !== view.root && validWallet(next)) onAddress(next); }}
      onRoute={(event, edge) => onFilament(edge.id)}/>
  </div>;
}