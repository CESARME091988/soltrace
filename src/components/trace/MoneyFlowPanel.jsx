import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Copy, Crosshair, Pin, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { getWalletTransfers } from '@/lib/money-flow-api';
import { ROLE_LABEL, compactUsd } from '@/lib/money-flow';

const when = seconds => (seconds ? new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ') : '—');
const amount = value => (Number(value) || 0).toLocaleString('en-US', { maximumFractionDigits: 4 });

// The focused wallet: what came in, what went out, and the transfers behind it.
export default function MoneyFlowPanel({ investigationId, node, onClear, onTrace, onPin, busy }) {
  const transfers = useServerFn(getWalletTransfers);
  const query = useQuery({
    queryKey: ['wallet-transfers', investigationId, node.address],
    queryFn: () => transfers({ data: { investigationId, address: node.address } }),
    enabled: !!investigationId && !!node.address,
    staleTime: 60000,
    retry: false,
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(node.address);
      toast.success('Address copied.');
    } catch {
      toast.error('The address could not be copied.');
    }
  }

  const inUsd = node.inUsd ?? 0;
  const outUsd = node.outUsd ?? 0;
  // A wallet that only received (or only sent) reads as a positive figure with
  // its direction; net is shown only when value went both ways.
  const figures = inUsd > 0 && outUsd > 0
    ? [
      ['Total in', compactUsd(inUsd)],
      ['Total out', compactUsd(outUsd)],
      [node.netUsd >= 0 ? 'Net out' : 'Net in', compactUsd(Math.abs(node.netUsd)), node.netUsd >= 0 ? 'out' : 'in'],
    ]
    : inUsd > 0
      ? [['Received', compactUsd(inUsd), 'in']]
      : outUsd > 0 ? [['Sent', compactUsd(outUsd), 'out']] : [];

  return <section className="mf-panel" aria-label={`Focused wallet ${node.address}`}>
    <header>
      <div>
        <span className="mf-role">{ROLE_LABEL[node.role] ?? 'Wallet'}</span>
        <h4 title={node.address}>{node.label}</h4>
        <code title={node.address}>{node.address}</code>
      </div>
      <button type="button" className="mf-close" onClick={onClear} aria-label="Clear focus"><X size={14} aria-hidden="true"/></button>
    </header>

    <dl className="mf-panel-figs">
      {figures.map(([label, value, tone]) => <div key={label}><dt>{label}</dt><dd data-tone={tone}>{value}</dd></div>)}
      <div><dt>First seen</dt><dd className="mf-when">{when(node.first)}</dd></div>
      <div><dt>Last seen</dt><dd className="mf-when">{when(node.last)}</dd></div>
      <div><dt>Transfers</dt><dd>{node.count}</dd></div>
    </dl>

    {node.loopCount > 0 && <p className="mf-loop">↺ {node.loopCount} round-trip leg{node.loopCount === 1 ? '' : 's'} collapsed ({compactUsd(node.loopUsd)})</p>}

    {node.tokens?.length > 0 && <p className="mf-tokens">
      {node.tokens.map(token => <span key={token.symbol}>{token.symbol} {compactUsd(token.usd)}</span>)}
    </p>}

    <div className="mf-panel-actions">
      <button type="button" className="st-btn-quiet" onClick={copy}><Copy size={12} aria-hidden="true"/> Copy address</button>
      {onTrace && <button type="button" className="st-btn-quiet" onClick={() => onTrace(node.address)} disabled={busy}><Crosshair size={12} aria-hidden="true"/> Trace this wallet</button>}
      {onPin && <button type="button" className="st-btn-quiet" onClick={() => onPin(node)} disabled={busy}><Pin size={12} aria-hidden="true"/> Pin to case</button>}
    </div>

    <div className="mf-transfers">
      {query.isPending ? <p className="mf-hint"><Loader2 size={12} className="inline animate-spin" aria-hidden="true"/> Loading transfers…</p>
        : query.isError ? <p className="mf-hint">The transfers could not be loaded.</p>
          : !query.data?.items?.length ? <p className="mf-hint">No priced transfers for this wallet.</p>
            : <ul>
              {query.data.items.map(item => <li key={item.id}>
                <span className="mf-t-time">{when(item.time)}</span>
                <span className="mf-t-dir" data-dir={item.direction}>{item.direction === 'out' ? '→' : '←'}</span>
                <span className="mf-t-amount">{amount(item.amount)} {item.symbol}</span>
                <span className="mf-t-usd">{item.usd == null ? 'unpriced' : compactUsd(item.usd)}</span>
                <a href={`https://solscan.io/tx/${encodeURIComponent(item.signature)}`} target="_blank" rel="noreferrer">tx ↗</a>
              </li>)}
            </ul>}
    </div>
  </section>;
}