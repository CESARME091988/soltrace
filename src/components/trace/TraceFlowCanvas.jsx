import SheetFlow from '@/components/workspace/SheetFlow';
import '@/components/report/solana-scene.css';

export default function TraceFlowCanvas({ graph, label, onNode, onEdge }) {
  return <div className="cad-transfer-graphic solana-scene-graph h-[clamp(14rem,44dvh,26rem)] !min-h-0">
    <SheetFlow aria-label={label} nodes={graph.nodes} edges={graph.edges} rootId={graph.nodes.find(n => n.className === 'solana-key-node')?.id}
      onNodeClick={onNode ? (event, node) => onNode(node, event.currentTarget) : undefined} onEdgeClick={onEdge ? (event, edge) => onEdge(edge, event.currentTarget) : undefined} />
  </div>;
}