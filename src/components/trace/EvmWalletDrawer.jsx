import { Copy, ExternalLink, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import EvmHopTable from '@/components/trace/EvmHopTable';

async function copyAddress(value) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success('Address copied.');
  } catch {
    toast.error('Could not copy automatically. Select the text to copy it.');
  }
}

const stamp = seconds => (seconds ? new Date(seconds * 1000).toISOString().replace('T', ' ').slice(0, 16) : '—');

// Right-hand drawer for one destination wallet: live balances, verified tokens,
// nonce, bridge inflow and outflow, the muted-token line and the hop table.
export default function EvmWalletDrawer({ state, onClose }) {
  if (!state?.open) return null;
  const wallet = state.wallet;
  // A failed read is never shown as a zero.
  const balanceKnown = !!wallet && wallet.nativeBalance !== '' && wallet.nativeBalance != null;
  const nonceKnown = !!wallet && wallet.nonce != null;
  return <>
    <div className="xc-scrim" role="presentation" onClick={onClose}/>
    <aside className="xc-drawer" aria-label="Destination wallet">
      <header className="xc-drawer-head">
        <div>
          <span className="xc-chip">{wallet?.badge ?? ''}</span>
          <strong>{wallet?.chainName ?? 'Destination wallet'}</strong>
          {state.depth > 1 && <span className="xc-tag" data-confidence="likely">hop {state.depth}</span>}
        </div>
        <button type="button" className="xc-icon" aria-label="Close destination wallet" onClick={onClose}><X size={16} aria-hidden="true"/></button>
      </header>

      {state.loading && <p className="xc-meta">Reading the destination wallet…</p>}
      {state.error && <p className="xc-warn">{state.error}</p>}

      {wallet && <>
        <p className="xc-address-line mono">{wallet.address}
          <button type="button" className="xc-icon" aria-label="Copy destination address" onClick={() => copyAddress(wallet.address)}><Copy size={11} aria-hidden="true"/></button>
        </p>
        <dl className="xc-card">
          <div><dt>Type</dt><dd>{wallet.isContract == null ? 'Unknown' : wallet.isContract ? 'Contract' : 'Wallet'}</dd></div>
          <div><dt>{wallet.nativeSymbol} balance</dt><dd className="mono">{balanceKnown ? wallet.nativeBalance : 'Unavailable'}</dd></div>
          {wallet.tokens?.map(token => <div key={token}><dt>Token</dt><dd className="mono">{token}</dd></div>)}
          <div><dt>Nonce</dt><dd>{nonceKnown ? `sent ${wallet.nonce} transaction${wallet.nonce === 1 ? '' : 's'}` : 'Unavailable'}</dd></div>
          <div><dt>{wallet.bridgedInLabel || 'Bridged in'}</dt><dd className="mono">{wallet.bridgedIn || '—'}</dd></div>
          <div><dt>Sent out</dt><dd className="mono">{wallet.sentOut || '—'}</dd></div>
          <div><dt>Last activity</dt><dd className="mono">{stamp(wallet.lastActivity)} UTC</dd></div>
          {wallet.hiddenTokenCount > 0 && <div><dt>Unverified tokens</dt><dd>{wallet.hiddenTokenCount} hidden</dd></div>}
        </dl>
        {(!balanceKnown || !nonceKnown) && <p className="xc-warn">
          The chain RPC did not answer, so {!balanceKnown && !nonceKnown ? 'the balance and nonce are' : !balanceKnown ? 'the balance is' : 'the nonce is'} unavailable. Use Refresh to retry.
        </p>}
        {wallet.balanceCheck && <p className="xc-meta">Balance check: {wallet.balanceCheck}</p>}
        {wallet.notice && <p className="xc-warn">{wallet.notice}. Balances are live from the chain; movements need an indexer.</p>}
        {wallet.notes?.map(note => <p key={note} className="xc-warn">{note}</p>)}
        {wallet.mutedCount > 0 && <p className="xc-meta">{wallet.mutedCount} transfer{wallet.mutedCount === 1 ? '' : 's'} hidden as likely address poisoning or fake tokens.</p>}

        <div className="xc-drawer-actions">
          <a className="xc-link" href={wallet.explorerUrl} target="_blank" rel="noreferrer">Open in explorer <ExternalLink size={11} aria-hidden="true"/></a>
          <button type="button" className="st-btn-quiet" onClick={state.refresh}><RefreshCw size={12} aria-hidden="true"/> Refresh</button>
        </div>
        <p className="xc-meta">Updated {stamp(Date.parse(wallet.updatedAt) / 1000)} UTC · refresh is limited to once every 15 seconds.</p>

        <h4 className="xc-drawer-title">Outbound hops</h4>
        <EvmHopTable wallet={wallet} onFollow={state.follow} canFollow={state.canFollow}/>
      </>}
    </aside>
  </>;
}