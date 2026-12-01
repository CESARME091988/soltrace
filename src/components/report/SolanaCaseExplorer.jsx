import { lazy, Suspense, useEffect, useRef } from 'react';
import { CornerUpLeft, Download, X } from 'lucide-react';
import Address from '@/components/Address';
import Amount from '@/components/Amount';
import WalletBalances from '@/components/WalletBalances';
import SolanaSceneInspector from '@/components/report/SolanaSceneInspector';
import CaseFilm from '@/components/report/CaseFilm';
import { useWalletBalances } from '@/hooks/useWalletBalances';
import { caseFlowScope, caseFlowCsv, caseNodes, mainCaseNode } from '@/lib/case-flow-evidence';
import { downloadFlowCsv } from '@/lib/trace-flow-csv';
import { short } from '@/lib/trace-model';

const SolanaCaseDetailMap = lazy(() => import('@/components/report/SolanaCaseDetailMap'));

export default function SolanaCaseExplorer({ scope, onOpen, onClose, showSummary }) {
  const data = caseFlowScope(scope);
  const route = scope.kind === 'route' ? data.routes[0] : null;
  const active = caseNodes[Number(route?.to ?? scope.id)];
  const main = caseNodes[Number(mainCaseNode)];
  const isMain = active.id === mainCaseNode;
  const balances = useWalletBalances({ shareId: 'case-001', enabled: isMain });
  const close = useRef(null);
  useEffect(() => { close.current?.focus({ preventScroll: true }); }, []);
  return <aside className="solana-network-panel" aria-labelledby="solana-network-panel-title" onKeyDown={event => {
    if (event.key === 'Escape' && !event.target.closest?.('[role="dialog"]')) { event.stopPropagation(); onClose(); }
  }}>
    <div className="solana-network-panel-heading">
      <div><small>TRANSFER EVIDENCE</small><h3 id="solana-network-panel-title">{route ? `${caseNodes[Number(route.from)].label} → ${active.label}` : active.label}</h3></div>
      <button ref={close} type="button" aria-label="Close evidence panel" onClick={onClose}><X size={18} /></button>
    </div>
    <div className="solana-network-panel-body">
      {showSummary && <CaseFilm/>}
      <p>{active.note}</p>
      {active.address && <Address address={active.address} />}
      {isMain && <div className="solana-scene-metric"><small>REPORTED INFLOW</small><strong><Amount units="970521000000000" /></strong></div>}
      {!isMain && <button type="button" className="solana-evidence-trigger inline-flex flex-wrap items-center gap-1.5" title={main.address} onClick={() => onOpen({ kind: 'node', id: mainCaseNode })}><CornerUpLeft size={14} aria-hidden="true" /> Main wallet <span className="font-mono">{short(main.address)}</span></button>}
      {isMain && <WalletBalances query={balances}/>}
      <SolanaSceneInspector selected={Number(active.id)} onSelect={id => onOpen({ kind: 'node', id: String(id) })} onRoute={id => onOpen({ kind: 'route', id })} />
      <div className="space-y-2 border-t pt-3">
        <p>Reported totals are not independently established by the individual transactions shown here.</p>
        <button data-command="export" type="button" className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs text-primary" onClick={() => {
          const { columns, rows } = caseFlowCsv(scope, data);
          downloadFlowCsv(`soltrace-solana-case-${scope.kind}-${scope.id}.csv`, columns, rows);
        }}><Download size={14} aria-hidden="true" /> Export selected evidence</button>
        <Suspense fallback={<p role="status">Loading evidence map…</p>}><SolanaCaseDetailMap key={`${scope.kind}:${scope.id}`} scope={scope} data={data} onOpen={onOpen} /></Suspense>
        {!data.transfers.length && <p>No individual on-chain transactions are linked to this view. Reported details are shown for context.</p>}
        {data.nodes.some(node => node.address) && <div className="flex flex-wrap gap-3 text-xs" aria-label="Wallet evidence on Solscan">{data.nodes.filter(node => node.address).map(node => <a key={node.id} className="text-primary underline" href={`https://solscan.io/account/${node.address}`} target="_blank" rel="noreferrer">{node.label} on Solscan ↗</a>)}</div>}
      </div>
    </div>
  </aside>;
}