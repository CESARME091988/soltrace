import ReactFlow from '@/components/workspace/SheetFlow';
import { Background, Controls, Position } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { caseConnections as connections } from '@/lib/share-case';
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
    <ReactFlow aria-label="Reported Solana transfer network" nodes={nodes} edges={edges} fitView minZoom={0.23} fitViewOptions={{ padding: .09 }} nodesDraggable={false} nodesConnectable={false} edgesFocusable={false} rootId="0" zoomOnScroll={false} onNodeClick={(_, node) => onSelect(Number(node.id))}>
      <Background/><Controls showInteractive={false}/>
    </ReactFlow>
  </div>;
}