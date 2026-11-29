import { useMemo } from 'react';
import Address from '@/components/Address';
import Amount from '@/components/Amount';
import TraceEdgePanel from '@/components/trace/TraceEdgePanel';
import TracePanel from '@/components/trace/TracePanel';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { tokenName, totals } from '@/lib/trace-model';

function describe(transfers) {
  return { count: transfers.length, transactions: new Set(transfers.map(f => f.t.sig)).size, amounts: totals(transfers) };
}

export default function TraceFlowInspector({ wallet, path, view, peers, onClose, onCloseAutoFocus }) {
  const root = view.root;
  const summary = useMemo(() => {
    if (path) return { Route: describe(path.data.transfers) };
    if (!wallet) return {};
    if (wallet === root) {
      const all = [...peers.values()];
      return { Received: describe(all.flatMap(p => p.in)), Sent: describe(all.flatMap(p => p.out)) };
    }
    const peer = peers.get(wallet);
    return { 'Received from traced wallet': describe(peer.out), 'Sent to traced wallet': describe(peer.in) };
  }, [wallet, path, peers, root]);
  const transfer = path?.data.transfers[0];
  return <Dialog open={Boolean(wallet || path)} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-3xl min-w-0 overflow-y-auto [&_.trace-panel]:!max-h-none [&_.trace-panel]:!w-full [&_.trace-panel]:!overflow-visible [&_.trace-panel_a]:text-primary [&_.trace-panel_a]:underline" onCloseAutoFocus={onCloseAutoFocus}>
      <DialogHeader className="pr-7 text-left">
        <DialogTitle>{path ? 'Transfer path details' : wallet === root ? 'Traced wallet details' : 'Counterparty wallet details'}</DialogTitle>
        <DialogDescription>Only activity in this trace is shown, not a live balance or the counterparty’s complete history.</DialogDescription>
      </DialogHeader>
      {transfer && <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {[['From', transfer.a], ['To', transfer.b]].map(([label, address]) => <div key={label} className="min-w-0 font-mono text-xs [overflow-wrap:anywhere] [&_.address]:text-primary [&_.address_svg]:inline-block"><small className="block text-muted-foreground">{label}</small><Address address={address} /></div>)}
      </div>}
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {Object.entries(summary).map(([label, group]) => <div key={label} className="min-w-0 rounded-md border bg-card p-3">
          <h3 className="text-sm font-semibold">{label}</h3>
          <p className="mb-1 text-xs text-muted-foreground">{group.count} {group.count === 1 ? 'transfer' : 'transfers'} in {group.transactions} {group.transactions === 1 ? 'transaction' : 'transactions'}</p>
          {group.amounts.map(amount => <div key={amount.token} title={amount.token} className="font-mono text-xs [overflow-wrap:anywhere]"><Amount {...amount} symbol={tokenName(amount.token)} /></div>)}
        </div>)}
      </div>
      {path && <TraceEdgePanel key={path.id} transfers={path.data.transfers} />}
      {wallet && <TracePanel key={wallet} members={[wallet]} view={view} />}
    </DialogContent>
  </Dialog>;
}