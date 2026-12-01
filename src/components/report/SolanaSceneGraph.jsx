import NeuronGraph from '@/components/neuron/NeuronGraph';
import { caseConnections, caseRows } from '@/lib/share-case';

const nodes = caseRows.map(([label], index) => ({ id: String(index), data: { label } }));
const edges = caseConnections.map(([source, target]) => ({ id: `${source}-${target}`, source: String(source), target: String(target) }));

export default function SolanaSceneGraph({ scope, onOpen, onInit, mode }) {
  return <NeuronGraph label="Reported Solana transfer network" caption="Transfer Network · Reported Solana fund flows · 29 Oct 2026"
    nodes={nodes} edges={edges} rootId="0" mode={mode} onInit={onInit}
    selectedNode={scope?.kind === 'node' ? scope.id : null} selectedEdge={scope?.kind === 'route' ? scope.id : null}
    onNode={(event, node) => onOpen({ kind: 'node', id: node.id }, event.currentTarget)}
    onEdge={(event, edge) => onOpen({ kind: 'route', id: edge.id }, event.currentTarget)} />;
}