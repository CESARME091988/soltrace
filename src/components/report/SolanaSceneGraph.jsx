import { useState } from 'react';
import { BaseEdge, Controls, Position, ReactFlow, applyNodeChanges, getBezierPath } from '@xyflow/react';
import { caseConnections, caseRows } from '@/lib/share-case';
import '@xyflow/react/dist/style.css';

function FlowEdge({ id, ...geometry }) {
  const [path] = getBezierPath(geometry);
  return <>
    <BaseEdge id={id} path={path} className="solana-fund-edge" />
    <circle r="3" className="solana-fund-particle" aria-hidden="true">
      <animateMotion path={path} dur="5s" begin={`${-(Number(id.split('-')[1]) % 5)}s`} repeatCount="indefinite" />
    </circle>
  </>;
}

const edgeTypes = { funds: FlowEdge };
const fit = { padding: .12, maxZoom: 1.15 };
const edges = caseConnections.map(([source, target]) => ({ id: `${source}-${target}`, source: String(source), target: String(target), type: 'funds' }));
const initialNodes = caseRows.map(([name, , x, y], index) => ({
  id: String(index), data: { label: name }, ariaLabel: name,
  position: { x: x * 250, y: y * 115 + (x % 2 ? 28 : 0) },
  sourcePosition: Position.Right, targetPosition: Position.Left,
  className: index === 1 ? 'solana-key-node' : undefined,
}));

export default function SolanaSceneGraph({ selected, onSelect }) {
  const [nodes, setNodes] = useState(initialNodes);
  function activateNode(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const node = event.target.closest('.react-flow__node[data-id]');
    if (!node) return;
    event.preventDefault();
    event.stopPropagation();
    onSelect(Number(node.dataset.id));
  }
  return <div className="size-full" onKeyDownCapture={activateNode}>
    <ReactFlow aria-label="Reported Solana transfer network" nodes={nodes.map(node => ({ ...node, selected: Number(node.id) === selected }))} edges={edges} edgeTypes={edgeTypes}
      onNodesChange={changes => setNodes(current => applyNodeChanges(changes.filter(change => change.type !== 'select' && change.type !== 'remove'), current))}
      onNodeClick={(_, node) => onSelect(Number(node.id))} fitView fitViewOptions={fit} minZoom={.18} maxZoom={2.6}
      nodesConnectable={false} edgesFocusable={false} deleteKeyCode={null} colorMode="dark" zoomOnScroll={false}>
      <Controls showInteractive={false} />
    </ReactFlow>
  </div>;
}