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
      // One bridge node per destination chain, so each exit has its own hop.
      const chain = item.order?.chainName ?? '';
      const id = chain ? `bridge:${item.bridge.id}:${chain}` : `bridge:${item.bridge.id}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const name = chain ? `${item.bridge.name} · ${chain}` : item.bridge.name;
      nodes.push({
        id,
        data: { address: id, type: 'program', label: name, calloutLabel: `Bridge · ${name}`, labelTone: 'violet' },
        position: { x: 0, y: 0 },
        ariaLabel: name,
      });
      edges.push({
        id: `bridge-path:${id}`,
        source: view.root,
        target: id,
        color: '#9945ff',
        type: 'funds',
        interactionWidth: 0,
        selectable: false,
        focusable: false,
        data: { transfers: [] },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#9945ff' },
        ariaLabel: `Bridged out through ${name}`,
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