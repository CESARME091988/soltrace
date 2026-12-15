import { MarkerType, Position } from '@xyflow/react';
import { short, tokenName, totals } from '@/lib/trace-model';
import { formatUnits } from '@/components/Amount';
import { transferFact } from '@/lib/transfer-fact';
import { exchangeMapLabel } from '@/lib/exchange-wallets';

// Filament colours for the counterparty band: inflows green, outflows red.
export const INFLOW = '#1f8a52';
export const OUTFLOW = '#9a3b3b';

function node(id, label, x, y, data, highlight = false) {
  return { id, data: { label: exchangeMapLabel(label, data.address), ...data }, ariaLabel: data.address ? exchangeMapLabel(data.address, data.address) : label, position: { x, y }, sourcePosition: Position.Right, targetPosition: Position.Left, className: highlight ? 'solana-key-node' : undefined };
}

function edge(id, source, target, transfers, phase, color, interactive = true) {
  return { id, source, target, color, label:transferFact(transfers), type: 'funds', interactionWidth: interactive ? 28 : 0, selectable: interactive, focusable: interactive, data: { transfers, phase }, markerEnd: { type: MarkerType.ArrowClosed, color: color ?? 'hsl(var(--primary) / .7)' }, ariaLabel: `${transfers.length} transfers from ${source} to ${target}` };
}

function amountLabel(transfers) {
  const [top] = totals(transfers);
  return top ? `${formatUnits(top.units, top.decimals)} ${tokenName(top.token)}` : '';
}

// rank(address) is the value a counterparty moved; when it is given the graph
// keeps the largest connections instead of the most frequent ones.
export function walletFlowGraph(wallet, peers, root = wallet, limit = 6, rank = null) {
  const nodes = [node(wallet, short(wallet), 0, 0, { address: wallet, calloutLabel: `Search wallet · ${short(wallet)}` }, true)];
  const edges = [];
  for (const direction of ['in', 'out']) {
    const inbound = direction === 'in';
    const ranked = [...peers].filter(([, p]) => p[direction].length)
      .sort((a, b) => rank
        ? (rank(b[0]) - rank(a[0]) || b[1][direction].length - a[1][direction].length)
        : b[1][direction].length - a[1][direction].length)
      .slice(0, limit);
    ranked.forEach(([address, p], i) => {
      const id=address;
      if(!nodes.some(n=>n.id===id))nodes.push(node(id, short(address), inbound ? -300 : 300, (i - (ranked.length - 1) / 2) * 72, { address, calloutLabel:`${short(address)} · ${amountLabel(p[direction])}` }, address === root));
      edges.push(edge(`path:${direction}:${id}`, inbound ? id : wallet, inbound ? wallet : id, p[direction], i % 5, inbound ? INFLOW : OUTFLOW));
    });
  }
  return { nodes, edges };
}

export function groupPathTransactions(transfers) {
  const groups = new Map();
  for (const f of transfers) {
    if (!groups.has(f.t.sig)) groups.set(f.t.sig, []);
    groups.get(f.t.sig).push(f);
  }
  return [...groups.values()].sort((a, b) => b[0].t.time - a[0].t.time);
}

export function pathFlowGraph(from, to, transactions, root) {
  const nodes = [node(from, short(from), -300, 0, { address: from }, from === root), node(to, short(to), 300, 0, { address: to }, to === root)];
  const edges = [];
  transactions.forEach((transfers, i) => {
    const sig = transfers[0].t.sig;
    nodes.push(node(sig, `TX ${short(sig)}`, 0, (i - (transactions.length - 1) / 2) * 72, { transfers }));
    edges.push(edge(`${from}:${sig}`, from, sig, transfers, i % 5), edge(`${sig}:${to}`, sig, to, transfers, i % 5));
  });
  return { nodes, edges };
}