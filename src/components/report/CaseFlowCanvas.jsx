import { ReactFlow, Background, Controls, Position } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

const connections = [[0, 1], [1, 2], [2, 3], ...[4, 5, 6, 7, 8].map(i => [3, i]), [1, 9], [1, 10], [10, 11]];
const edges = connections.map(([a, b]) => ({ id: `${a}-${b}`, source: String(a), target: String(b), style: { stroke: '#79b68a' } }));

export default function CaseFlowCanvas({ rows, onSelect }) {
  const nodes = rows.map(([label, , x, y], i) => ({ id: String(i), ariaLabel: label, data: { label }, position: { x: x * 190, y: y * 74 }, sourcePosition: Position.Right, targetPosition: Position.Left }));
  return <div className="size-full" onKeyDownCapture={event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const node = event.target.closest('.react-flow__node[data-id]');
    if (!node) return;
    event.preventDefault();
    event.stopPropagation();
    onSelect(Number(node.getAttribute('data-id')));
  }}>
    <ReactFlow aria-label="Reported Solana transfer network" nodes={nodes} edges={edges} fitView minZoom={0.23} fitViewOptions={{ padding: .09 }} nodesDraggable={false} nodesConnectable={false} edgesFocusable={false} colorMode="dark" zoomOnScroll={false} onNodeClick={(_, node) => onSelect(Number(node.id))}>
      <Background/><Controls showInteractive={false}/>
    </ReactFlow>
  </div>;
}