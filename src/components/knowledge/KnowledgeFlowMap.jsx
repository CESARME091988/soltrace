import ReactFlow from '@/components/workspace/SheetFlow';
import { Background, Controls, MarkerType, Position } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

const lanes = [[0, 90], [220, 90], [440, 0], [660, 90], [880, 180], [440, 235]];

export default function KnowledgeFlowMap({ topic, selected, onSelect, playing }) {
  const nodes = topic.nodes.map(([label], i) => ({ id: String(i), ariaLabel: label, data: { label },
    position: { x: lanes[i][0], y: lanes[i][1] }, selected: i === selected,
    sourcePosition: Position.Right, targetPosition: Position.Left }));
  const edges = topic.edges.map(([source, target]) => ({ id: `${source}-${target}`, source: String(source), target: String(target),
    animated: playing, markerEnd: { type: MarkerType.ArrowClosed, color: topic.color }, style: { stroke: topic.color, strokeWidth: 2 } }));
  return <div className="knowledge-viewport" onKeyDownCapture={event => {
    const node = event.target.closest('.react-flow__node[data-id]');
    if (!node || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation(); onSelect(Number(node.dataset.id));
  }}><ReactFlow aria-label={`${topic.name} lesson flow map`} nodes={nodes} edges={edges} fitView fitViewOptions={{ padding: .15 }} minZoom={.18}
    rootId="0" nodesConnectable={false} nodesDraggable={false} edgesFocusable={false} zoomOnScroll={false} onNodeClick={(_, node) => onSelect(Number(node.id))}>
    <Background/><Controls showInteractive={false}/>
  </ReactFlow></div>;
}