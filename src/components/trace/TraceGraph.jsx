import {useMemo,useState} from 'react';
import ReactFlow from '@/components/workspace/SheetFlow';
import {Background,Controls} from '@xyflow/react';import '@xyflow/react/dist/style.css';
import { layout } from '@/lib/trace-layout';
import TracePanel from '@/components/trace/TracePanel';
import TraceEdgePanel from '@/components/trace/TraceEdgePanel';

export default function TraceGraph({ view, onTrace, tier, merged, merge, readOnly }) {
  const [selected, select] = useState(null);
  const graph = useMemo(() => layout(view.rows, view.root, merged), [view.rows, view.root, merged]);
  const activeEdge = selected?.kind === 'edge' ? graph.edges.find(e => e.id === selected.id) : null;
  const activeNode = selected?.kind === 'node' ? graph.nodes.find(n => n.id === selected.id) : null;
  const close = () => select(null);

  function inspectWithKeyboard(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const item = event.target.closest('.react-flow__node[data-id], .react-flow__edge[data-id]');
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    select({ kind: item.classList.contains('react-flow__node') ? 'node' : 'edge', id: item.getAttribute('data-id') });
  }

  return <section className={tier === 'full' ? 'transfer-network-full' : undefined} aria-labelledby="transfer-network-title">
    <div className="panel-title"><h2 id="transfer-network-title">Transfer network</h2><label><input type="checkbox" checked={merged} onChange={e => { merge(e.target.checked); close(); }}/> Group associations</label></div>
    <p>{graph.nodes.length} of {graph.total} nodes shown, ranked by transfer count. Addresses in a group appeared together in transactions; that does not establish common ownership.</p>
    <div className="trace-grid">
      <div className="trace-canvas" onKeyDownCapture={inspectWithKeyboard}>
        <ReactFlow key={view.root + merged + graph.nodes.length} nodes={graph.nodes} edges={selected?.kind === 'edge' ? graph.edges.map(edge => ({ ...edge, selected: edge.id === selected.id })) : graph.edges} fitView minZoom={.05} style={{ position: 'absolute' }} nodesDraggable={false} nodesConnectable={false} nodesFocusable edgesFocusable rootId={view.root}
          onNodeClick={(_, node) => select({ kind: 'node', id: node.id })} onEdgeClick={(_, edge) => select({ kind: 'edge', id: edge.id })}>
          <Background/><Controls showInteractive={false}/>
        </ReactFlow>
      </div>
      {activeNode && <TracePanel key={activeNode.id} members={activeNode.data.members} label={activeNode.data.label} nodeId={activeNode.id} graph={graph} view={view} tier={tier} merged={merged} onTrace={onTrace} onClose={close} readOnly={readOnly}/>}
      {activeEdge && <TraceEdgePanel key={activeEdge.id} transfers={activeEdge.data.transfers} onClose={close}/>}
    </div>
    <p>Select an arrow to inspect each loaded transfer on that route, or a node for its loaded history. Use Tab to reach a node or arrow and Enter to inspect it. Turn off grouping to see transfers between addresses inside a group.</p>
    <p>Node size reflects relative volume within each asset, not dollar value. A deposit-like label means five or more senders and one outgoing counterparty, not a confirmed exchange identity.</p>
  </section>;
}