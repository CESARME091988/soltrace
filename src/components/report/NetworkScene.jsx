import { useMemo } from 'react';
import NeuronGraph from '@/components/neuron/NeuronGraph';

export default function NetworkScene({ graph, caption, ribbon = false }) {
  const { nodes, edges } = useMemo(() => ({
    nodes: graph.nodes.map((node, i) => ({ id: String(i), data: { xyz:Number.isFinite(node.z)?[node.x,node.y,node.z]:undefined,label: node.label || (i === 0 ? 'Starting wallet' : `Example wallet ${i}`) } })),
    edges: graph.edges.map(([source,target],i) => ({ id: String(i), source: String(source), target: String(target) })),
  }), [graph]);
  return <NeuronGraph className="neuron-summary" label={caption} nodes={nodes} edges={edges} rootId="0" commands={ribbon} directed={!ribbon} />;
}