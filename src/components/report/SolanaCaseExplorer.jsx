import { lazy, Suspense } from 'react';
import { CornerUpLeft, Download } from 'lucide-react';
import Address from '@/components/Address';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { caseFlowScope, caseFlowCsv, caseNodes, mainCaseNode } from '@/lib/case-flow-evidence';
import { downloadFlowCsv } from '@/lib/trace-flow-csv';
import { short } from '@/lib/trace-model';

const SolanaCaseDetailMap = lazy(() => import('@/components/report/SolanaCaseDetailMap'));

export default function SolanaCaseExplorer({ scope, onOpen, onClose, opener }) {
  const data = scope ? caseFlowScope(scope) : null;
  const route = scope?.kind === 'route' ? data.routes[0] : null;
  const active = route ? caseNodes[Number(route.to)] : caseNodes[Number(scope?.id)];
  const main = caseNodes[Number(mainCaseNode)];
  return <Dialog open={Boolean(scope)} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent overlayClassName="z-[80]" className="z-[81] flex max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-5xl flex-col gap-3 overflow-hidden" onCloseAutoFocus={event => {
      if (opener.current?.isConnected) { event.preventDefault(); opener.current.focus({ preventScroll: true }); }
    }}>
      {scope && <>
        <DialogHeader className="shrink-0 pr-7 text-left">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <DialogTitle>{route ? `${caseNodes[Number(route.from)].label} → ${active.label}` : active.label}</DialogTitle>
            <button type="button" title={main.address} className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-primary/50 bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary" onClick={onClose}><CornerUpLeft size={14} aria-hidden="true" /> Main wallet <span className="font-mono">{short(main.address)}</span></button>
          </div>
          <DialogDescription>Explore finalized Solana transactions alongside reported case summaries. Reported totals are not independently established by the individual transactions shown here.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-3 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><p className="text-sm">{active.note}</p>{active.address && <Address address={active.address} />}</div>
            <button type="button" className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm text-primary" onClick={() => {
              const { columns, rows } = caseFlowCsv(scope, data);
              downloadFlowCsv(`soltrace-solana-case-${scope.kind}-${scope.id}.csv`, columns, rows);
            }}><Download size={16} aria-hidden="true" /> Export CSV</button>
          </div>
          <Suspense fallback={<p role="status">Loading evidence map…</p>}><SolanaCaseDetailMap key={`${scope.kind}:${scope.id}`} scope={scope} data={data} onOpen={onOpen} /></Suspense>
          {!data.transfers.length && <p className="text-sm text-muted-foreground">No individual on-chain transactions are linked to this view. Reported details are shown for context.</p>}
          {data.nodes.some(node => node.address) && <div className="flex flex-wrap gap-3 text-xs" aria-label="Wallet evidence on Solscan">{data.nodes.filter(node => node.address).map(node => <a key={node.id} className="text-primary underline" href={`https://solscan.io/account/${node.address}`} target="_blank" rel="noreferrer">{node.label} on Solscan ↗</a>)}</div>}
        </div>
      </>}
    </DialogContent>
  </Dialog>;
}