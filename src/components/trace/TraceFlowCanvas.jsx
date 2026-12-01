import { useState } from 'react';
import ReactFlow from '@/components/workspace/SheetFlow';
import { Controls, applyNodeChanges } from '@xyflow/react';
import SolanaFundEdge from '@/components/report/SolanaFundEdge';
import '@xyflow/react/dist/style.css';
import '@/components/report/solana-scene.css';

const edgeTypes = { funds: SolanaFundEdge };
const fit = { padding: .14, maxZoom: 1.15 };

export default function TraceFlowCanvas({ graph, label, onNode, onEdge }) {
  const [positions, setPositions] = useState([]);
  function activate(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const item = event.target.closest('.react-flow__node[data-id], .react-flow__edge[data-id]');
    if (!item) return;
    const isNode = item.classList.contains('react-flow__node');
    const callback = isNode ? onNode : onEdge;
    const entry = (isNode ? graph.nodes : graph.edges).find(value => value.id === item.dataset.id);
    if (!callback || !entry) return;
    event.preventDefault();
    event.stopPropagation();
    callback(entry, item);
  }
  return <div className="cad-transfer-graphic solana-scene-graph h-[clamp(14rem,44dvh,26rem)] !min-h-0 [&_.react-flow__node]:cursor-pointer [&_.react-flow__edge-interaction]:[pointer-events:stroke] [&_.react-flow__edge:is(:hover,:focus-visible)_.solana-fund-edge]:![stroke:hsl(var(--primary))]" onKeyDownCapture={activate}>
    <ReactFlow key={graph.nodes.map(node => node.id).join(',')} style={{ position: 'absolute', inset: 0 }} aria-label={label} nodes={applyNodeChanges(positions, graph.nodes)} edges={graph.edges} edgeTypes={edgeTypes} fitView fitViewOptions={fit} rootId={graph.nodes.find(n => n.className === 'solana-key-node')?.id} minZoom={.1} maxZoom={2.6} nodesConnectable={false} deleteKeyCode={null} zoomOnScroll={false}
      onNodesChange={edits => setPositions(previous => {
        const moved = edits.filter(edit => edit.type === 'position');
        return moved.length ? [...previous.filter(edit => !moved.some(next => next.id === edit.id)), ...moved] : previous;
      })} onNodeClick={(event, node) => onNode?.(node, event.currentTarget)} onEdgeClick={onEdge ? (event, edge) => onEdge(edge, event.currentTarget) : undefined} edgesFocusable={Boolean(onEdge)}>
      <Controls showInteractive={false} />
    </ReactFlow>
  </div>;
}