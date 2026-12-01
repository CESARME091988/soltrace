import { useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import TraceInstrument from '@/components/trace/TraceInstrument';
import TraceFlowInspector from '@/components/trace/TraceFlowInspector';
import { walletFlowGraph } from '@/lib/trace-flow-map';
import { downloadTraceFlowCsv, walletFlowScope } from '@/lib/trace-flow-csv';

export default function TraceWalletFlow({ view, peers }) {
  const { root } = view;
  const graph = useMemo(() => walletFlowGraph(root, peers), [root, peers]);
  const [selected, select] = useState(null);
  const opener = useRef(null);
  function inspect(target, element) {
    opener.current = element;
    select(target);
  }
  return <section aria-labelledby="wallet-flow-title" className="space-y-3">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><small>DIRECT SOLANA TRANSFERS</small><h2 id="wallet-flow-title">Wallet flow map</h2></div>
      <button data-command="export" type="button" className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm text-primary" onClick={() => downloadTraceFlowCsv({ ...walletFlowScope(view, root, peers), root, wallet: root, partial: Boolean(view.remaining) })}><Download size={16} aria-hidden="true" /> Export CSV</button>
    </div>
    <p>Arrowheads show the direction of transfers. Select a wallet or path to explore it. The CSV includes all loaded activity for this wallet, not just the six top counterparties per direction shown on the map.</p>
    {!graph.edges.length ? <p>No direct transfers were found to map.</p> : <>
      <div className="relative h-[clamp(16rem,44dvh,26rem)]"><TraceInstrument base={graph} view={view} label="Wallet transfer map" onWallet={(e,n)=>inspect({wallet:n.data.address},e.currentTarget)} onRoute={(e,edge)=>inspect({transfers:edge.data.transfers},e.currentTarget)}/></div>
      <TraceFlowInspector selection={selected} view={view} peers={peers} onClose={() => select(null)} onCloseAutoFocus={event => {
        if (opener.current?.isConnected) { event.preventDefault(); opener.current.focus({ preventScroll: true }); }
      }} />
    </>}
  </section>;
}