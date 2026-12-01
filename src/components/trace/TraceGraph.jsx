import {useMemo,useState} from 'react';
import SheetFlow from '@/components/workspace/SheetFlow';
import { layout } from '@/lib/trace-layout';
import TracePanel from '@/components/trace/TracePanel';
import TraceEdgePanel from '@/components/trace/TraceEdgePanel';

export default function TraceGraph({ view, onTrace, tier, merged, merge, readOnly }) {
  const [selected, select] = useState(null);
  const graph = useMemo(() => layout(view.rows, view.root, merged), [view.rows, view.root, merged]);
  const activeEdge = selected?.kind === 'edge' ? graph.edges.find(e => e.id === selected.id) : null;
  const activeNode = selected?.kind === 'node' ? graph.nodes.find(n => n.id === selected.id) : null;
  const close = () => select(null);


  return <section className={tier === 'full' ? 'transfer-network-full' : undefined} aria-labelledby="transfer-network-title">
    <div className="panel-title"><h2 id="transfer-network-title">Transfer network</h2><label><input type="checkbox" checked={merged} onChange={e => { merge(e.target.checked); close(); }}/> Group associations</label></div>
    <p>{graph.nodes.length} of {graph.total} nodes shown, ranked by transfer count. Addresses in a group appeared together in transactions; that does not establish common ownership.</p>
    <div className="trace-grid">
      <div className="trace-canvas">
        <SheetFlow key={view.root + merged} aria-label="Transfer network" nodes={graph.nodes} edges={graph.edges} rootId={graph.nodes.find(n => n.data.members.includes(view.root))?.id}
          selectedNode={activeNode?.id ?? null} selectedEdge={activeEdge?.id ?? null} onNodeClick={(_, node) => select({ kind: 'node', id: node.id })} onEdgeClick={(_, edge) => select({ kind: 'edge', id: edge.id })}/>
      </div>
      {activeNode && <TracePanel key={activeNode.id} members={activeNode.data.members} label={activeNode.data.label} nodeId={activeNode.id} graph={graph} view={view} tier={tier} merged={merged} onTrace={onTrace} onClose={close} readOnly={readOnly}/>}
      {activeEdge && <TraceEdgePanel key={activeEdge.id} transfers={activeEdge.data.transfers} onClose={close}/>}
    </div>
    <p>Select a filament to inspect each loaded transfer on that route, or a soma for its loaded history. Use Tab to reach either one and Enter to inspect it. Turn off grouping to see transfers between addresses inside a group.</p>
    <p>Soma colors distinguish the starting wallet, hubs and leaves. A deposit-like label means five or more senders and one outgoing counterparty, not a confirmed exchange identity.</p>
  </section>;
}