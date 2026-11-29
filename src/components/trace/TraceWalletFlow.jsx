import { useMemo, useState } from 'react';
import { Controls, MarkerType, Position, ReactFlow, applyNodeChanges } from '@xyflow/react';
import SolanaFundEdge from '@/components/report/SolanaFundEdge';
import TraceEdgePanel from '@/components/trace/TraceEdgePanel';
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
      nodes.push({ id, data: { label: short(address) }, ariaLabel: address, position: { x: inbound ? -300 : 300, y: (i - (ranked.length - 1) / 2) * 72 }, sourcePosition: Position.Right, targetPosition: Position.Left });
      const transfers = p[direction];
      edges.push({ id, source: inbound ? id : root, target: inbound ? root : id, type: 'funds', data: { transfers, phase: i % 5 }, markerEnd: { type: MarkerType.ArrowClosed, color: 'hsl(var(--primary) / .7)' }, ariaLabel: `${transfers.length} ${inbound ? 'incoming' : 'outgoing'} transfers, ${address}` });
    });
  }
  return { nodes, edges };
}

export default function TraceWalletFlow({ root, peers }) {
  const graph = useMemo(() => walletGraph(root, peers), [root, peers]);
  const [changes, setChanges] = useState([]);
  const [selected, select] = useState(null);
  const active = graph.edges.find(e => e.id === selected);
  return <section aria-labelledby="wallet-flow-title">
    <small>DIRECT SOLANA TRANSFERS</small><h2 id="wallet-flow-title">Wallet flow map</h2>
    <p>Incoming transfers are on the left, outgoing on the right. The map shows up to six counterparties per direction, ranked by transfer count. Select a path to inspect its transactions.</p>
    {!graph.edges.length ? <p>No direct transfers were found to map.</p> : <>
      <div className="solana-scene-graph mt-3 h-[26rem] !min-h-0" onKeyDownCapture={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const edge = event.target.closest('.react-flow__edge[data-id]');
        if (edge) { event.preventDefault(); event.stopPropagation(); select(edge.dataset.id); }
      }}><ReactFlow key={graph.nodes.map(node => node.id).join(',')} aria-label="Animated wallet transfer map" nodes={applyNodeChanges(changes, graph.nodes)} edges={graph.edges} edgeTypes={edgeTypes} fitView fitViewOptions={fit} colorMode="dark" minZoom={.15} maxZoom={2.6} nodesConnectable={false} deleteKeyCode={null} zoomOnScroll={false} onNodesChange={edits => setChanges(previous => {
        const moved = edits.filter(edit => edit.type === 'position');
        return moved.length ? [...previous.filter(edit => !moved.some(next => next.id === edit.id)), ...moved] : previous;
      })} onEdgeClick={(_, edge) => select(edge.id)}><Controls showInteractive={false}/></ReactFlow></div>
      {active && <div className="mt-3"><TraceEdgePanel key={active.id} transfers={active.data.transfers} onClose={() => select(null)}/></div>}
    </>}
  </section>;
}