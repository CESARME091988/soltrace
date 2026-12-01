import { useState } from 'react';
import ReactFlow from '@/components/workspace/SheetFlow';
import { Background, Controls } from '@xyflow/react';
import Address from '@/components/Address';
import { exchangeGroupLabel } from '@/lib/exchange-wallets';

const nodeLabel = node => exchangeGroupLabel(node.label, node.members);
import '@xyflow/react/dist/style.css';

export default function SharedGraph({ graph, wallet }) {
  const [selected, select] = useState(graph.nodes.find(n => n.members.includes(wallet))?.id ?? graph.nodes[0]?.id);
  const node = graph.nodes.find(n => n.id === selected);
  const nodes = graph.nodes.map(n => ({ id: n.id, position: { x: n.x, y: n.y }, data: { label: nodeLabel(n) } }));
  const edges = graph.edges.map((e, i) => ({ ...e, id: String(i), labelStyle: { fontSize: 8 }, markerEnd: { type: 'arrowclosed' } }));
  return <section aria-label="Shared transfer graph">
    <h2>Transfer network</h2>
    <div className="trace-canvas relative" onKeyDownCapture={event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const item = event.target.closest('.react-flow__node[data-id]');
      if (!item) return;
      event.preventDefault();
      event.stopPropagation();
      select(item.getAttribute('data-id'));
    }}>
      <ReactFlow nodes={nodes} edges={edges} fitView minZoom={.05} nodesDraggable={false} nodesConnectable={false} edgesFocusable={false} rootId={graph.nodes.find(n => n.members.includes(wallet))?.id} onNodeClick={(_, n) => select(n.id)}>
        <Background/><Controls showInteractive={false}/>
      </ReactFlow>
    </div>
    <label className="mt-3 flex flex-wrap items-center gap-2">Inspect node <select value={selected} onChange={e => select(e.target.value)} className="max-w-full rounded border bg-card p-2">{graph.nodes.map(n => <option key={n.id} value={n.id}>{nodeLabel(n)}</option>)}</select></label>
    {node && <div className="mt-2 flex flex-wrap gap-2" aria-label="Node wallet addresses">{node.members.map(a => <Address address={a} key={a}/>)}</div>}
  </section>;
}