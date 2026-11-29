import { useMemo, useState } from 'react';
import { Position, MarkerType } from '@xyflow/react';
import Address from '@/components/Address';
import Amount from '@/components/Amount';
import SolanaTransactionEvidence from '@/components/trace/SolanaTransactionEvidence';
import TraceFlowCanvas from '@/components/trace/TraceFlowCanvas';
import { caseNodes, mainCaseNode } from '@/lib/case-flow-evidence';

function detailGraph(scope, { nodes, routes, transfers, balances }) {
  const active = caseNodes[Number(scope.id)];
  const singleRoute = scope.kind === 'route' ? routes[0] : null;
  const node = (id, label, x, y, kind, highlight = false) => ({ id, position: { x, y }, data: { label, kind }, sourcePosition: Position.Right, targetPosition: Position.Left, className: highlight ? 'solana-key-node' : undefined });
  const edge = (source, target, data) => ({ id: `${source}:${target}`, source, target, type: 'funds', interactionWidth: 28, markerEnd: { type: MarkerType.ArrowClosed, color: 'hsl(var(--primary) / .7)' }, data });
  const left = routes.filter(route => route.to === scope.id).map(route => route.from);
  const right = routes.filter(route => route.from === scope.id).map(route => route.to);
  const graphNodes = nodes.map(item => {
    const group = left.includes(item.id) ? left : right;
    const x = singleRoute ? (item.id === singleRoute.from ? -285 : 285) : item.id === active.id ? 0 : group === left ? -285 : 285;
    const y = singleRoute || item.id === active.id ? 0 : (group.indexOf(item.id) - (group.length - 1) / 2) * 68;
    return node(item.id, item.label, x, y, 'node', item.id === mainCaseNode || item.id === active?.id);
  });
  const edges = routes.map(route => edge(route.from, route.to, { route: route.id }));
  if (singleRoute && transfers.length) {
    edges.length = 0;
    transfers.forEach((transfer, index) => {
      graphNodes.push(node(transfer.id, transfer.label, 0, (index - (transfers.length - 1) / 2) * 68, 'transfer'));
      edges.push(edge(singleRoute.from, transfer.id, { evidence: transfer.id }), edge(transfer.id, singleRoute.to, { evidence: transfer.id }));
    });
  }
  balances.forEach((balance, index) => graphNodes.push(node(balance.id, `${balance.label} · snapshot`, (index - 1) * 220, 260, 'balance')));
  const labels = new Map(graphNodes.map(item => [item.id, item.data.label]));
  return { nodes: graphNodes, edges: edges.map(item => ({ ...item, ariaLabel: `${labels.get(item.source)} to ${labels.get(item.target)}` })) };
}

export default function SolanaCaseDetailMap({ scope, data, onOpen }) {
  const [selected, select] = useState(null);
  const graph = useMemo(() => detailGraph(scope, data), [scope, data]);
  const transfer = data.transfers.find(item => item.id === selected);
  const balance = data.balances.find(item => item.id === selected);
  return <>
    <TraceFlowCanvas graph={graph} label="Reported Solana evidence map" onNode={node => node.data.kind === 'node' ? onOpen({ kind: 'node', id: node.id }) : select(node.id)} onEdge={edge => edge.data.evidence ? select(edge.data.evidence) : onOpen({ kind: 'route', id: edge.data.route })} />
    <div className="space-y-1 text-sm" aria-live="polite">
      {data.transfers.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Finalized transactions in this view">
        {data.transfers.map(item => <button type="button" key={item.id} aria-pressed={selected === item.id} className="rounded-md border px-2 py-1 font-mono text-xs text-primary aria-pressed:border-primary" onClick={() => select(item.id)}>{item.time.slice(5,10)} · {item.label} · <Amount units={item.lamports} /></button>)}
      </div>}
      {transfer && <SolanaTransactionEvidence key={transfer.signature} signature={transfer.signature} snapshot={transfer.details} />}
      {balance && <><p>{balance.label}: <span className="font-mono">{balance.amount} SOL</span> · Approximate reported balance on November 1, 2026.</p>{balance.address && <Address address={balance.address} />}</>}
    </div>
  </>;
}