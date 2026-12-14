import { Copy, Crosshair } from 'lucide-react';
import { toast } from 'sonner';
import { formatUsd } from '@/lib/trace-insights';
import { shortAddress } from '@/lib/value-moved-analytics';
import { compactUsd } from '@/lib/money-flow';

// The counterparties that carried the most value, with the two actions that
// matter next: copy the address, or focus the network graph on it.
export default function TopWallets({ analytics, onFocus }) {
  const wallets = analytics?.topWallets ?? [];
  if (!wallets.length) return null;

  async function copy(address) {
    try {
      await navigator.clipboard.writeText(address);
      toast.success('Address copied.');
    } catch {
      toast.error('The address could not be copied.');
    }
  }

  return <section className="vm-panel-card">
    <header className="vm-panel-head">
      <h4>Top wallets</h4>
      <span className="vm-note">Largest counterparties by value</span>
    </header>
    <div className="vm-wallets">
      {wallets.map(wallet => <article key={wallet.address} className="vm-wallet">
        <div className="vm-wallet-head">
          <code title={wallet.address}>{shortAddress(wallet.address)}</code>
          {wallet.label && <span className="vm-wallet-label">{wallet.label}</span>}
        </div>
        <dl className="vm-wallet-figs">
          <div><dt>Net out</dt><dd title={formatUsd(wallet.outUsd)}>{compactUsd(wallet.outUsd)}</dd></div>
          <div><dt>Net in</dt><dd title={formatUsd(wallet.inUsd)}>{compactUsd(wallet.inUsd)}</dd></div>
          <div><dt>Transfers</dt><dd title={`${wallet.count} transfers`}>{wallet.count}</dd></div>
        </dl>
        <div className="vm-wallet-actions">
          <button type="button" className="st-btn-quiet" onClick={() => copy(wallet.address)}>
            <Copy size={12} aria-hidden="true" /> Copy
          </button>
          <button type="button" className="st-btn-quiet" onClick={() => onFocus?.(wallet.address)}>
            <Crosshair size={12} aria-hidden="true" /> Focus on graph
          </button>
        </div>
      </article>)}
    </div>
  </section>;
}