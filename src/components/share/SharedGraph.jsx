import { useState } from 'react';
import SheetFlow from '@/components/workspace/SheetFlow';
import Address from '@/components/Address';
import { exchangeGroupLabel } from '@/lib/exchange-wallets';
import { utc } from '@/lib/trace-model';

const nodeLabel = node => exchangeGroupLabel(node.label, node.members);

// One short label per edge, so labels never collide: the amount, or how many
// transfers it stands for. The timestamp lives in the hover title and in the
// line under the graph, which a tap fills in too.
export default function SharedGraph({ graph, wallet }) {
  const root = graph.nodes.find(n => n.members.includes(wallet))?.id;
  const [selected, select] = useState(root ?? graph.nodes[0]?.id);
  const [route, setRoute] = useState(null);
  const node = graph.nodes.find(n => n.id === selected);
  const nodes = graph.nodes.map(n => ({ id: n.id, position: { x: n.x, y: n.y }, data: { label: nodeLabel(n) } }));
  const edges = graph.edges.map((edge, index) => {
    const count = edge.count ?? 1;
    const label = count > 1 ? `${count} transfers` : (edge.amount ?? edge.label);
    const time = edge.time ? utc(edge.time) : '';
    return {
      ...edge,
      id: String(index),
      label,
      ariaLabel: `${label}${time ? ` · ${time}` : ''} from ${edge.source} to ${edge.target}`,
      labelStyle: { fontSize: 10 },
      markerEnd: { type: 'arrowclosed' },
    };
  });
  const active = route ? graph.edges[Number(route.id)] : null;
  return <div className="sc-graph">
    <div className="sc-graph-canvas">
      <SheetFlow aria-label="Shared transfer network" nodes={nodes} edges={edges} rootId={root} selectedNode={selected}
        onNodeClick={(_, n) => select(n.id)} onEdgeClick={(_, edge) => setRoute(edge)}/>
    </div>
    {active && <p className="sc-edge-note" role="status">
      {(active.count ?? 1) > 1 ? `${active.count} transfers` : active.amount ?? active.label}
      {active.time ? ` · latest ${utc(active.time)}` : ''}
    </p>}
    <label className="sc-inspect">Inspect node <select value={selected} onChange={event => select(event.target.value)}>{graph.nodes.map(n => <option key={n.id} value={n.id}>{nodeLabel(n)}</option>)}</select></label>
    {node && <div className="sc-node-addresses">{node.members.map(address => <Address address={address} key={address}/>)}</div>}
  </div>;
}