import { useEffect, useState } from 'react';
import ReactFlow from '@/components/workspace/SheetFlow';
import { Controls, MarkerType, Position, applyNodeChanges } from '@xyflow/react';
import SolanaFundEdge from '@/components/report/SolanaFundEdge';
import { caseConnections, caseRows } from '@/lib/share-case';
import '@xyflow/react/dist/style.css';

const edgeTypes = { funds: SolanaFundEdge };
const fit = { padding: .1, maxZoom: 1.35 };
const compactPositions = [[1,0],[1,1],[0,2],[0,3],[0,4],[1,4],[0,5],[1,5],[0,6],[2,2],[2,3],[2,4]];
const edges = caseConnections.map(([source, target]) => ({ id: `${source}-${target}`, source: String(source), target: String(target), type: 'funds', interactionWidth: 28, markerEnd: { type: MarkerType.ArrowClosed, color: 'hsl(var(--primary) / .7)' }, ariaLabel: `${caseRows[source][0]} to ${caseRows[target][0]}` }));
const initialNodes = caseRows.map(([name, , x, y], index) => ({
  id: String(index), data: { label: name }, ariaLabel: name,
  position: { x: x * 250, y: y * 115 + (x % 2 ? 28 : 0) },
  sourcePosition: Position.Right, targetPosition: Position.Left,
  className: index === 1 ? 'solana-key-node' : undefined,
}));

const compactNodes = initialNodes.map((node, index) => ({ ...node,
  position: { x: compactPositions[index][0] * 196, y: compactPositions[index][1] * 120 },
  sourcePosition: Position.Bottom, targetPosition: Position.Top,
}));

export default function SolanaSceneGraph({ scope, onOpen, onInit }) {
  const [compact, setCompact] = useState(null);
  const [nodes, setNodes] = useState(initialNodes);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 700px)');
    const layout = () => { setCompact(media.matches); setNodes(media.matches ? compactNodes : initialNodes); };
    layout();
    media.addEventListener('change', layout);
    return () => media.removeEventListener('change', layout);
  }, []);
  function activateNode(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const item = event.target.closest('.react-flow__node[data-id], .react-flow__edge[data-id]');
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    onOpen({ kind: item.classList.contains('react-flow__node') ? 'node' : 'route', id: item.dataset.id }, item);
  }
  if (compact === null) return null;
  return <div className="size-full [&_.react-flow__node]:cursor-pointer [&_.react-flow__edge-interaction]:[pointer-events:stroke] [&_.react-flow__edge:is(:hover,:focus-visible)_.solana-fund-edge]:![stroke:hsl(var(--primary))]" onKeyDownCapture={activateNode}>
    <ReactFlow key={String(compact)} aria-label="Reported Solana transfer network" nodes={nodes.map(node => ({ ...node, selected: scope?.kind === 'node' && node.id === scope.id }))} edges={edges.map(edge => ({ ...edge, selected: scope?.kind === 'route' && edge.id === scope.id }))} edgeTypes={edgeTypes}
      onNodesChange={changes => setNodes(current => applyNodeChanges(changes.filter(change => change.type !== 'select' && change.type !== 'remove'), current))}
      onNodeClick={(event, node) => onOpen({ kind: 'node', id: node.id }, event.currentTarget)} onEdgeClick={(event, edge) => onOpen({ kind: 'route', id: edge.id }, event.currentTarget)} onInit={onInit} fitView fitViewOptions={fit} minZoom={.1} maxZoom={2.6}
      nodesConnectable={false} deleteKeyCode={null} rootId="0" zoomOnScroll={false} preventScrolling={false}>
      <Controls showInteractive={false} showFitView={false} />
    </ReactFlow>
  </div>;
}