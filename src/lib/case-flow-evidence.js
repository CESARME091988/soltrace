import { wallet } from '@/components/report/data';
import { caseConnections, caseRows } from '@/lib/share-case';
import { binanceHotWallet, caseSolanaTransactions, detourWallet } from '@/lib/case-solana-transactions';
import { formatUnits } from '@/components/Amount';

const knownAccounts = { 0: binanceHotWallet, 1: wallet, 10: detourWallet };

export const mainCaseNode = '1';
export const firstCaseRoute = '0-1';
export const caseNodes = caseRows.map(([label, note, x, y], index) => ({ id: String(index), label, note, x, y, address: knownAccounts[index] ?? '' }));
export const caseRoutes = caseConnections.map(([from, to]) => ({ id: `${from}-${to}`, from: String(from), to: String(to) }));

export const caseBalances = [
  { id: 'balance-1', label: 'Listed wallet', amount: '466700', address: wallet },
  { id: 'balance-2', label: 'Eze8…DrrD', amount: '485000' },
  { id: 'balance-3', label: '7SDu…Q2fK', amount: '4473', address: detourWallet },
];

export function caseFlowScope(scope) {
  const route = caseRoutes.find(item => item.id === scope.id);
  const routes = scope.kind === 'overview' ? caseRoutes : scope.kind === 'route' ? [route] : caseRoutes.filter(item => item.from === scope.id || item.to === scope.id);
  const ids = new Set(routes.flatMap(item => [item.from, item.to]));
  const nodes = caseNodes.filter(node => ids.has(node.id));
  const routeIds = new Set(routes.map(item => item.id));
  return { nodes, routes, transfers: caseSolanaTransactions.filter(tx => routeIds.has(tx.routeId)), balances: scope.kind === 'overview' || (scope.kind === 'node' && scope.id === mainCaseNode) || scope.id === firstCaseRoute ? caseBalances : [] };
}

export function caseFlowCsv(scope, { nodes, routes, transfers, balances }) {
  const label = id => caseNodes[Number(id)].label;
  return {
    columns: ['record_type', 'map_scope', 'label', 'from', 'to', 'wallet_address', 'asset', 'amount', 'date_or_time_utc', 'notes', 'signature', 'from_wallet', 'to_wallet', 'solscan_url'],
    rows: [
      ...nodes.map(node => ['node', scope.id, node.label, '', '', node.address, '', '', '', node.note, '']),
      ...routes.map(route => ['route', scope.id, '', label(route.from), label(route.to), '', '', '', '', caseNodes[Number(route.to)].note, '']),
      ...transfers.map(tx => {
        const [from, to] = tx.routeId.split('-');
        return ['transfer', scope.id, '', label(from), label(to), '', 'SOL', formatUnits(tx.lamports).replaceAll(',', ''), tx.time, 'Finalized Solana transaction.', tx.signature, tx.from, tx.to, `https://solscan.io/tx/${tx.signature}`];
      }),
      ...balances.map(balance => ['balance_snapshot', scope.id, balance.label, '', '', balance.address, 'SOL', balance.amount, '2026-11-01', 'Approximate reported holdings, not a live balance.', '']),
    ].map(row => [...row, ...Array(14 - row.length).fill('')]),
  };
}