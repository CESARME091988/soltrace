import { useEffect, useMemo, useRef, useState } from 'react';
import TraceFlowCanvas from '@/components/trace/TraceFlowCanvas';
import TraceEdgePanel from '@/components/trace/TraceEdgePanel';
import { groupPathTransactions, pathFlowGraph, walletFlowGraph } from '@/lib/trace-flow-map';
import { walletFlowScope } from '@/lib/trace-flow-csv';

const PAGE_SIZE = 5;

export default function TraceFlowDetailMap({ view, peers, wallet, route, onWallet, onRoute }) {
  const [page, setPage] = useState(0);
  const [selected, select] = useState(null);
  const scope = useMemo(() => wallet ? walletFlowScope(view, wallet, wallet === view.root ? peers : undefined) : null, [view, wallet, peers]);
  const groups = useMemo(() => route ? groupPathTransactions(route.transfers) : [], [route]);
  const pages = Math.ceil(groups.length / PAGE_SIZE);
  const graph = useMemo(() => route
    ? pathFlowGraph(route.from, route.to, groups.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE), view.root)
    : walletFlowGraph(wallet, scope.peers, view.root), [groups, page, route, scope, view.root, wallet]);
  const evidence = selected ? groups.find(group => group[0].t.sig === selected) : null;
  const evidenceRef = useRef(null);
  useEffect(() => { if (selected) evidenceRef.current?.scrollIntoView({ block: 'nearest' }); }, [selected]);
  const count = route ? route.transfers.length : scope.transfers.length;
  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">{count} loaded {count === 1 ? 'transfer' : 'transfers'}. {route ? `${groups.length} transactions on this route. Pick a transaction or its path for evidence, or pick an endpoint to explore that wallet.` : 'Pick a wallet to explore it, or select an arrow to see the transactions on that route. Up to six counterparties are shown per direction.'}</p>
    <TraceFlowCanvas graph={graph} label={route ? 'Transfer route map' : 'Selected wallet flow map'} onNode={node => {
      if (node.data.address) onWallet(node.data.address);
      else select(node.data.transfers[0].t.sig);
    }} onEdge={edge => {
      if (route) select(edge.data.transfers[0].t.sig);
      else onRoute(edge.data.transfers);
    }} />
    {pages > 1 && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <button type="button" className="text-primary disabled:text-muted-foreground" disabled={page === 0} onClick={() => { setPage(page - 1); select(null); }}>Previous transactions</button>
      <span>Page {page + 1} of {pages}</span>
      <button type="button" className="text-primary disabled:text-muted-foreground" disabled={page + 1 === pages} onClick={() => { setPage(page + 1); select(null); }}>Next transactions</button>
    </div>}
    {evidence && <div ref={evidenceRef} className="[&_.trace-panel]:!w-full [&_.trace-panel_a]:text-primary [&_.trace-panel_a]:underline" aria-live="polite"><TraceEdgePanel key={selected} transfers={evidence} onClose={() => select(null)} /></div>}
  </div>;
}