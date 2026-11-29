import { useMemo, useRef, useState } from 'react';
import { Controls, MarkerType, Position, ReactFlow, applyNodeChanges } from '@xyflow/react';
import SolanaFundEdge from '@/components/report/SolanaFundEdge';
import TraceFlowInspector from '@/components/trace/TraceFlowInspector';
import { short } from '@/lib/trace-model';
import '@xyflow/react/dist/style.css';
import '@/components/report/solana-scene.css';

const edgeTypes = { funds: SolanaFundEdge };
const fit = { padding: .14, maxZoom: 1.15 };

function walletGraph(root, peers) {
  const nodes = [{ id: root, data: { label: short(root) }, ariaLabel: `Traced wallet ${root}`, position: { x: 0, y: 0 }, className: 'solana-key-node', sourcePosition: Position.Right, targetPosition: Position.Left }];
  const edges = [];
  for (const direction of ['in', 'out']) {
    const inbound = direction === 'in';
    const ranked = [...peers].filter(([, p]) => p[direction].length).sort((a, b) => b[1][direction].length - a[1][direction].length).slice(0, 6);
    ranked.forEach(([address, p], i) => {
      const id = `${direction}:${address}`;
      nodes.push({ id, data: { label: short(address), address }, ariaLabel: address, position: { x: inbound ? -300 : 300, y: (i - (ranked.length - 1) / 2) * 72 }, sourcePosition: Position.Right, targetPosition: Position.Left });
      const transfers = p[direction];
      edges.push({ id: `path:${id}`, source: inbound ? id : root, target: inbound ? root : id, type: 'funds', interactionWidth: 28, data: { transfers, phase: i % 5 }, markerEnd: { type: MarkerType.ArrowClosed, color: 'hsl(var(--primary) / .7)' }, ariaLabel: `${transfers.length} ${inbound ? 'incoming' : 'outgoing'} transfers, ${address}` });
    });
  }
  return { nodes, edges };
}

export default function TraceWalletFlow({ view, peers }) {
  const { root } = view;
  const graph = useMemo(() => walletGraph(root, peers), [root, peers]);
  const [changes, setChanges] = useState([]);
  const [selected, select] = useState(null);
  const opener = useRef(null);
  const wallet = selected?.kind === 'wallet' ? graph.nodes.find(n => n.id === selected.id) : null;
  const path = selected?.kind === 'path' ? graph.edges.find(e => e.id === selected.id) : null;
  function inspect(kind, id, element) {
    opener.current = element;
    select({ kind, id });
  }
  return <section aria-labelledby="wallet-flow-title">
    <small>DIRECT SOLANA TRANSFERS</small><h2 id="wallet-flow-title">Wallet flow map</h2>
    <p>Incoming transfers are on the left, outgoing on the right. The map shows up to six counterparties per direction, ranked by transfer count. Select a wallet or transfer path to see its details.</p>
    {!graph.edges.length ? <p>No direct transfers were found to map.</p> : <>
      <div className="solana-scene-graph mt-3 h-[26rem] !min-h-0 [&_.react-flow__node]:cursor-pointer [&_.react-flow__edge-interaction]:[pointer-events:stroke] [&_.react-flow__edge:is(:hover,:focus-visible)_.solana-fund-edge]:![stroke:hsl(var(--primary))]" onKeyDownCapture={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const item = event.target.closest('.react-flow__node[data-id], .react-flow__edge[data-id]');
        if (!item) return;
        event.preventDefault();
        event.stopPropagation();
        inspect(item.classList.contains('react-flow__node') ? 'wallet' : 'path', item.dataset.id, item);
      }}><ReactFlow key={graph.nodes.map(node => node.id).join(',')} aria-label="Animated wallet transfer map" nodes={applyNodeChanges(changes, graph.nodes)} edges={graph.edges} edgeTypes={edgeTypes} fitView fitViewOptions={fit} colorMode="dark" minZoom={.15} maxZoom={2.6} nodesConnectable={false} deleteKeyCode={null} zoomOnScroll={false} onNodesChange={edits => setChanges(previous => {
        const moved = edits.filter(edit => edit.type === 'position');
        return moved.length ? [...previous.filter(edit => !moved.some(next => next.id === edit.id)), ...moved] : previous;
      })} onNodeClick={(event, node) => inspect('wallet', node.id, event.currentTarget)} onEdgeClick={(event, edge) => inspect('path', edge.id, event.currentTarget)}><Controls showInteractive={false}/></ReactFlow></div>
      <TraceFlowInspector wallet={wallet?.data.address ?? wallet?.id} path={path} view={view} peers={peers} onClose={() => select(null)} onCloseAutoFocus={event => {
        if (opener.current?.isConnected) { event.preventDefault(); opener.current.focus({ preventScroll: true }); }
      }} />
    </>}
  </section>;
}