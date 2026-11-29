import { wallet } from '@/components/report/data';
import { caseConnections, caseRows } from '@/lib/share-case';

export const mainCaseNode = '1';
export const firstCaseRoute = '0-1';
export const caseNodes = caseRows.map(([label, note, x, y], index) => ({ id: String(index), label, note, x, y, address: index === 1 ? wallet : '' }));
export const caseRoutes = caseConnections.map(([from, to]) => ({ id: `${from}-${to}`, from: String(from), to: String(to) }));
export const caseTransfers = ['20:10:18', '20:10:19', '20:26:20', '20:28:16', '20:33:29'].map((time, index) => ({ id: `tx-${index}`, time: `2026-10-29T${time}Z`, amount: index ? '1266.7' : '965455', label: `${time} UTC` }));
export const caseBalances = [
  { id: 'balance-1', label: 'Listed wallet', amount: '466700', address: wallet },
  { id: 'balance-2', label: 'Eze8…DrrD', amount: '485000' },
  { id: 'balance-3', label: '7SDu…Q2fK', amount: '4473' },
];

export function caseFlowScope(scope) {
  const route = caseRoutes.find(item => item.id === scope.id);
  const routes = scope.kind === 'overview' ? caseRoutes : scope.kind === 'route' ? [route] : caseRoutes.filter(item => item.from === scope.id || item.to === scope.id);
  const ids = new Set(routes.flatMap(item => [item.from, item.to]));
  const nodes = caseNodes.filter(node => ids.has(node.id));
  return { nodes, routes, transfers: routes.some(item => item.id === firstCaseRoute) ? caseTransfers : [], balances: scope.kind === 'overview' || (scope.kind === 'node' && scope.id === mainCaseNode) || scope.id === firstCaseRoute ? caseBalances : [] };
}

export function caseFlowCsv(scope, { nodes, routes, transfers, balances }) {
  const label = id => caseNodes[Number(id)].label;
  return {
    columns: ['record_type', 'map_scope', 'label', 'from', 'to', 'wallet_address', 'asset', 'reported_amount', 'date_or_time_utc', 'notes', 'signature'],
    rows: [
      ...nodes.map(node => ['node', scope.id, node.label, '', '', node.address, '', '', '', node.note, '']),
      ...routes.map(route => ['route', scope.id, '', label(route.from), label(route.to), '', '', '', '', caseNodes[Number(route.to)].note, '']),
      ...transfers.map(transfer => ['transfer', scope.id, '', label('0'), label('1'), wallet, 'SOL', transfer.amount, transfer.time, 'Reported transfer amount. Signature not supplied.', '']),
      ...balances.map(balance => ['balance_snapshot', scope.id, balance.label, '', '', balance.address, 'SOL', balance.amount, '2026-11-01', 'Approximate reported holdings, not a live balance.', '']),
    ],
  };
}