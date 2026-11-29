import { useState } from 'react';
import { CornerUpLeft, Download } from 'lucide-react';
import TraceFlowDetailMap from '@/components/trace/TraceFlowDetailMap';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { downloadTraceFlowCsv, walletFlowScope } from '@/lib/trace-flow-csv';
import { short } from '@/lib/trace-model';
import { exchangeMapLabel, exchangeWallet } from '@/lib/exchange-wallets';

const walletLabel = address => exchangeMapLabel(short(address), address);

export default function TraceFlowInspector({ selection, view, peers, onClose, onCloseAutoFocus }) {
  return <Dialog open={Boolean(selection)} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="flex max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-5xl flex-col gap-3 overflow-hidden" onCloseAutoFocus={onCloseAutoFocus}>
      {selection && <TraceFlowExplorer initial={selection} view={view} peers={peers} onClose={onClose} />}
    </DialogContent>
  </Dialog>;
}

function TraceFlowExplorer({ initial, view, peers, onClose }) {
  const [scope, setScope] = useState(initial);
  const { root } = view;
  const { wallet, transfers } = scope;
  const route = transfers ? { from: transfers[0].a, to: transfers[0].b, transfers } : null;
  const mapKey = route ? `${route.from}:${route.to}` : wallet;
  function exportScope() {
    const data = route ?? walletFlowScope(view, wallet, wallet === root ? peers : undefined);
    downloadTraceFlowCsv({ ...data, root, wallet, partial: Boolean(view.remaining) });
  }
  return <>
    <DialogHeader className="shrink-0 pr-7 text-left">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <DialogTitle>{route ? 'Transfer route map' : wallet === root ? 'Traced wallet map' : 'Counterparty wallet map'}</DialogTitle>
        <button type="button" title={root} className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-primary/50 bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary" onClick={onClose}><CornerUpLeft size={14} aria-hidden="true" /> Main wallet <span className="font-mono">{walletLabel(root)}</span></button>
      </div>
      <DialogDescription>Explore the activity retrieved in this trace. This is not a live balance or a complete counterparty history.</DialogDescription>
    </DialogHeader>
    <div className="min-h-0 space-y-3 overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-sm text-primary" title={route ? `${route.from} → ${route.to}` : wallet}>{route ? `${walletLabel(route.from)} → ${walletLabel(route.to)}` : walletLabel(wallet)}</p>
        <button type="button" title="Download all loaded records in this map, including those not shown on the canvas" className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm text-primary" onClick={exportScope}><Download size={16} aria-hidden="true" /> Export CSV</button>
      </div>
      {(route ? [route.from, route.to] : [wallet]).map(address => {
        const exchange = exchangeWallet(address);
        return exchange && <a key={address} className="mr-3 text-xs text-primary underline" href={exchange.source} target="_blank" rel="noreferrer">{exchange.name} attribution ({exchange.publisher})</a>;
      })}
      <TraceFlowDetailMap key={mapKey} view={view} peers={peers} wallet={wallet} route={route} onWallet={address => setScope({ wallet: address })} onRoute={records => setScope({ transfers: records })} />
    </div>
  </>;
}