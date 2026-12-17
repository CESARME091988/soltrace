import { useEffect, useState } from 'react';
import { ChevronRight, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { directionText, evidenceRows } from '@/lib/network-graph';

// Every retrieved relationship, as text. The canvas can only show what fits; this
// list is the complete record, reachable by keyboard, and each wallet appears
// exactly once whether it is drawn individually or grouped. The full address is
// printed and can be copied, so a label never hides the identity behind it.

const PAGE = 200;

function copyAddress(address) {
  navigator.clipboard?.writeText(address)
    .then(() => toast.success('Address copied', { duration: 1600 }))
    .catch(() => toast.error('Clipboard unavailable. Select the address to copy it.'));
}

function Row({ node, selected, onSelect }) {
  const current = selected === node.id;
  return <li data-current={current || undefined}>
    <button type="button" className="ns-entry" aria-current={current ? 'true' : undefined} onClick={() => onSelect(node.id)}>
      <span className="ns-entry-label">{node.label ?? 'Unlabelled wallet'}</span>
      <code className="ns-entry-address">{node.address}</code>
      <span className="ns-entry-meta">{node.inCount} in · {node.outCount} out · {directionText(node.direction)}</span>
    </button>
    <button type="button" className="ns-entry-copy" onClick={() => copyAddress(node.address)}
      aria-label={`Copy address ${node.address}`} title="Copy address"><Copy size={13} aria-hidden="true"/></button>
  </li>;
}

export default function NetworkEvidenceList({ shown = [], clusters = [], all = [], selected, openCluster = null, onCluster, onSelect }) {
  // Two readings of one population: every counterparty the trace retrieved, or the
  // ones the canvas is drawing now. A display filter or a wallet limit can change
  // the second, never the first, and each wallet appears exactly once.
  const visibleRows = evidenceRows({ shown, clusters });
  const completeRows = all?.length ? all.map(node => ({ node, clusterId: null })) : visibleRows;
  const [scope, setScope] = useState('all');
  const rows = scope === 'visible' ? visibleRows : completeRows;
  const grouped = visibleRows.filter(row => row.clusterId).length;
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(() => new Set());
  const [limit, setLimit] = useState(PAGE);
  const selectedRow = rows.find(row => row.node.id === selected) ?? null;

  // A selection that sits inside a group opens that group, so the highlighted row
  // is never hidden behind a collapsed header.
  useEffect(() => {
    const clusterId = selectedRow?.clusterId;
    if (!clusterId) return;
    setOpen(true);
    setExpanded(current => new Set(current).add(clusterId));
  }, [selectedRow?.clusterId]);

  const isOpen = cluster => expanded.has(cluster.id) || openCluster === cluster.id;
  const toggle = cluster => {
    if (openCluster === cluster.id) onCluster?.(null);
    setExpanded(current => {
      const next = new Set(current);
      if (next.has(cluster.id)) next.delete(cluster.id); else next.add(cluster.id);
      return next;
    });
  };

  return <details className="ns-list" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>All retrieved relationships ({completeRows.length})</summary>
    {open && <div className="ns-list-body">
      <div className="ns-scope" role="group" aria-label="Evidence scope">
        <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>All retrieved ({completeRows.length})</button>
        <button type="button" aria-pressed={scope === 'visible'} onClick={() => setScope('visible')}>Currently visible ({visibleRows.length})</button>
      </div>
      {scope === 'visible' && clusters.length > 0 && <section>
        <p className="ns-group-heading">Grouped wallets ({grouped})</p>
        {clusters.map(cluster => <div key={cluster.id} className="ns-group" data-open={isOpen(cluster) || undefined}>
          <button type="button" className="ns-group-toggle" aria-expanded={isOpen(cluster)} onClick={() => toggle(cluster)}>
            <ChevronRight size={12} aria-hidden="true"/>
            <span>{cluster.members.length} grouped wallets</span>
            <span className="ns-group-meta">{cluster.count} transfers</span>
          </button>
          {isOpen(cluster) && <ul>
            {cluster.nodes.map(node => <Row key={node.id} node={node} selected={selected} onSelect={onSelect}/>)}
          </ul>}
        </div>)}
      </section>}
      <section>
        <p className="ns-group-heading">{scope === 'all' ? `Every retrieved counterparty (${completeRows.length})` : `Shown individually (${shown.length})`}</p>
        <ul>{rows.slice(0, limit).map(row => <Row key={row.node.id} node={row.node} selected={selected} onSelect={onSelect}/>)}</ul>
        {rows.length > limit && <button type="button" className="ns-more" onClick={() => setLimit(value => value + PAGE)}>
          Show {Math.min(PAGE, rows.length - limit)} more
        </button>}
      </section>
    </div>}
  </details>;
}