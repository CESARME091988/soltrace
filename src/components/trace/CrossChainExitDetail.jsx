import { Copy, ExternalLink, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { EVM_CHAINS, explorerTxUrl } from '@/lib/cross-chain-config';
import { canonicalReceived, confidenceLabel, exitReconciliationText } from '@/lib/cross-chain';
import { short } from '@/lib/trace-model';
import RelayDestination from '@/components/trace/RelayDestination';

async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success('Address copied.');
  } catch {
    toast.error('Could not copy automatically. Select the text to copy it.');
  }
}

// The exit inputs the drawer reconciles against, so its inflow row is not empty.
function exitInput(hop) {
  const reconciliation = hop.crossChain?.reconciliation;
  if (!reconciliation) return [];
  return [{
    key: hop.key,
    time: hop.time,
    sentUnits: reconciliation.sentUnits || undefined,
    sentDecimals: reconciliation.sentDecimals ?? undefined,
    sentToken: reconciliation.sentToken || undefined,
    apiSent: reconciliation.apiSent || undefined,
    apiReceived: reconciliation.apiReceived || undefined,
    apiReceivedToken: reconciliation.apiReceivedToken || undefined,
  }];
}

// Destination and reconciliation lines for one outbound bridge hop. Renders
// nothing at all until a destination resolves, so a Solana-only hop is unchanged.
export default function CrossChainExitDetail({ hop, onOpenWallet, onHint, status }) {
  const extra = hop.crossChain;
  if (!extra) return null;
  const dest = extra.dest;
  const chain = dest ? EVM_CHAINS[dest.chainId] : null;
  const received = canonicalReceived(extra);
  const destHash = extra.receivedTxHash || extra.destTxHash;
  const destTxHref = dest && destHash ? explorerTxUrl(dest.chainId, destHash) : '';
  return <div className="xc-exit">
    {dest ? <>
      <p className="xc-line">
        <span className="xc-chip">{chain?.badge}</span>
        <span>{extra.resolution.confidence === 'resolved' ? 'Destination' : confidenceLabel(extra.resolution)}</span>
        <span className="mono xc-address">{dest.address}</span>
        <button type="button" className="xc-icon" aria-label="Copy destination address" onClick={() => copy(dest.address)}><Copy size={12} aria-hidden="true"/></button>
        <span className="xc-tag" data-confidence={extra.resolution.confidence}>{confidenceLabel(extra.resolution)}</span>
      </p>
      <p className="xc-meta">
        {chain?.name} · {dest.isContract === true ? 'Contract' : dest.isContract === false ? 'Wallet' : 'Address'}
        {received ? ` · received ${received}` : ''}
        {extra.status ? ` · ${extra.status}` : ''}
      </p>
      {extra.reconciliation && <p className="xc-meta xc-recon">Reconciliation: {exitReconciliationText(extra.reconciliation)}</p>}
      {extra.reconciliation?.status === 'mismatch' && <p className="xc-warn">{extra.reconciliation.note}</p>}
      {extra.resolution.note && <p className="xc-meta">{extra.resolution.note}</p>}
      <div className="xc-actions">
        <button type="button" className="st-btn-quiet" onClick={() => onOpenWallet?.({ chainId: dest.chainId, address: dest.address, firstInflow: hop.time, exits: exitInput(hop) })}>
          <Wallet size={13} aria-hidden="true"/> Open destination wallet
        </button>
        {destHash && <a className="xc-link" href={destTxHref || extra.destTxUrl} target="_blank" rel="noreferrer">
          Destination tx {short(destHash)} <ExternalLink size={11} aria-hidden="true"/>
        </a>}
      </div>
    </> : <>
      <p className="xc-meta">{extra.fallback || (extra.destChainName ? `${extra.destChainName} · no EVM follow-up` : 'Destination details unavailable.')}</p>
      {extra.relay && <>
        <a className="xc-link" href={`https://relay.link/transaction/${hop.signature}`} target="_blank" rel="noreferrer">View on Relay Explorer <ExternalLink size={11} aria-hidden="true"/></a>
        {onHint && <RelayDestination hop={hop} onVerify={onHint} status={status}/>}
      </>}
    </>}
  </div>;
}