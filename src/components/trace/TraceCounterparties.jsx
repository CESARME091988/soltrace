import { useMemo } from 'react';
import TraceInstrument from '@/components/trace/TraceInstrument';
import { walletFlowGraph } from '@/lib/trace-flow-map';

export default function TraceCounterparties({ view, peers, address, filament, onAddress, onFilament }) {
  const graph = useMemo(() => walletFlowGraph(view.root, peers), [view.root, peers]);
  if (!graph.edges.length) return <p className="doc-line">No direct transfers were found to map.</p>;
  return <div className="doc-graph">
    <TraceInstrument base={graph} view={view} label="Counterparty network" className="neuron-inline"
      selectedNode={address} selectedEdge={filament}
      onWallet={(event, node) => { const next = node.data.address ?? node.id; if (next !== view.root) onAddress(next); }}
      onRoute={(event, edge) => onFilament(edge.id)}/>
  </div>;
}