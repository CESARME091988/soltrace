import { useState } from 'react';
import { Controls, MarkerType, Position, ReactFlow, applyNodeChanges } from '@xyflow/react';
import SolanaFundEdge from '@/components/report/SolanaFundEdge';
import { caseConnections, caseRows } from '@/lib/share-case';
import '@xyflow/react/dist/style.css';

const edgeTypes = { funds: SolanaFundEdge };
const fit = { padding: .12, maxZoom: 1.15 };
const edges = caseConnections.map(([source, target]) => ({ id: `${source}-${target}`, source: String(source), target: String(target), type: 'funds', interactionWidth: 28, markerEnd: { type: MarkerType.ArrowClosed, color: 'hsl(var(--primary) / .7)' }, ariaLabel: `${caseRows[source][0]} to ${caseRows[target][0]}` }));
const initialNodes = caseRows.map(([name, , x, y], index) => ({
  id: String(index), data: { label: name }, ariaLabel: name,
  position: { x: x * 250, y: y * 115 + (x % 2 ? 28 : 0) },
  sourcePosition: Position.Right, targetPosition: Position.Left,
  className: index === 1 ? 'solana-key-node' : undefined,
}));

export default function SolanaSceneGraph({ selected, onSelect, onRoute }) {
  const [nodes, setNodes] = useState(initialNodes);
  function activateNode(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const item = event.target.closest('.react-flow__node[data-id], .react-flow__edge[data-id]');
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    if (item.classList.contains('react-flow__node')) onSelect(Number(item.dataset.id), item);
    else onRoute(item.dataset.id, item);
  }
  return <div className="size-full [&_.react-flow__node]:cursor-pointer [&_.react-flow__edge-interaction]:[pointer-events:stroke] [&_.react-flow__edge:is(:hover,:focus-visible)_.solana-fund-edge]:![stroke:hsl(var(--primary))]" onKeyDownCapture={activateNode}>
    <ReactFlow aria-label="Reported Solana transfer network" nodes={nodes.map(node => ({ ...node, selected: Number(node.id) === selected }))} edges={edges} edgeTypes={edgeTypes}
      onNodesChange={changes => setNodes(current => applyNodeChanges(changes.filter(change => change.type !== 'select' && change.type !== 'remove'), current))}
      onNodeClick={(event, node) => onSelect(Number(node.id), event.currentTarget)} onEdgeClick={(event, edge) => onRoute(edge.id, event.currentTarget)} fitView fitViewOptions={fit} minZoom={.18} maxZoom={2.6}
      nodesConnectable={false} deleteKeyCode={null} colorMode="dark" zoomOnScroll={false}>
      <Controls showInteractive={false} />
    </ReactFlow>
  </div>;
}