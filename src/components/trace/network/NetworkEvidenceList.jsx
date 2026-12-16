import { directionText } from '@/lib/network-graph';
import { shortAddress } from '@/components/trace/network/NetworkCanvas';

// Every retrieved relationship, as text. The canvas can only show what fits; this
// list is the complete record, reachable by keyboard, and it includes the members
// of every aggregated cluster.
export default function NetworkEvidenceList({ nodes = [], clusters = [], selected, onSelect }) {
  const total = nodes.length;
  return <details className="ns-list">
    <summary>All retrieved relationships ({total})</summary>
    <ul>
      {nodes.map(node => <li key={node.id}>
        <button type="button" aria-current={selected === node.id ? 'true' : undefined} onClick={() => onSelect(node.id)}>
          <span className="ns-address">{node.label ?? shortAddress(node.address)}</span>
          <span className="ns-counts-cell">{node.inCount} in · {node.outCount} out</span>
          <span className="ns-dir">{directionText(node.direction)}</span>
        </button>
      </li>)}
      {clusters.map(cluster => <li key={cluster.id}>
        <p className="ns-cluster-head">{cluster.members.length} grouped wallets · {cluster.count} transfers</p>
        <ul>
          {cluster.nodes.map(node => <li key={node.id}>
            <button type="button" aria-current={selected === node.id ? 'true' : undefined} onClick={() => onSelect(node.id)}>
              <span className="ns-address">{node.label ?? shortAddress(node.address)}</span>
              <span className="ns-counts-cell">{node.inCount} in · {node.outCount} out</span>
              <span className="ns-dir">{directionText(node.direction)}</span>
            </button>
          </li>)}
        </ul>
      </li>)}
    </ul>
  </details>;
}