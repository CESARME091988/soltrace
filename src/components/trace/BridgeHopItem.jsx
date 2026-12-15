import { Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { timeText } from '@/lib/trace-time';
import { amountText } from '@/lib/trace-insights';
import { hopChain, hopAddress, hopReceived } from '@/lib/bridge-hops';
import { canonicalReceived } from '@/lib/cross-chain';
import { explorerTxUrl } from '@/lib/cross-chain-config';
import CrossChainExitDetail from '@/components/trace/CrossChainExitDetail';

// A transaction id is shown as first 6 + last 6, so a source-chain tx and the
// Solana tx can never look like the same string.
const txShort = value => {
  const text = String(value ?? '');
  return text.length > 12 ? `${text.slice(0, 6)}…${text.slice(-6)}` : text;
};

async function copy(value, message) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(message);
  } catch {
    toast.error('Could not copy automatically. Select the text to copy it.');
  }
}

function CopyTx({ value, label }) {
  return <button type="button" className="st-btn-quiet" aria-label={`Copy ${label}`} title={`Copy ${label}`} onClick={() => copy(value, `${label} copied.`)}><Copy size={11} aria-hidden="true"/></button>;
}

export default function BridgeHopItem({ hop, destination, onDestination, onOpenWallet, onHint, status, zone = 'utc' }) {
  const inbound = hop.direction === 'in';
  const chain = hopChain(hop);
  const address = hopAddress(hop);
  // A resolved exit has one canonical amount; the bridge's own figure is only
  // used when nothing resolved.
  const canonical = hop.crossChain ? canonicalReceived(hop.crossChain) : '';
  const received = canonical || hopReceived(hop);
  const destChainId = hop.crossChain?.dest?.chainId;
  const relayUnresolved = hop.crossChain?.relay && !hop.crossChain?.dest;
  const detail = inbound ? 'Source' : hop.bridgeId === 'cctp' ? 'Mint recipient' : 'Destination';
  const addressLabel = detail === 'Mint recipient' ? 'Mint recipient' : `${detail} address`;
  // On an inbound hop only a genuine other-chain hash counts as the source tx;
  // when the bridge returns nothing else, the Solana hash is not repeated.
  const otherTx = hop.sourceTxHash || hop.destTxHash;
  const sourceTx = otherTx && otherTx !== hop.signature ? otherTx : null;
  const sourceTxUrl = sourceTx ? (destChainId ? explorerTxUrl(destChainId, sourceTx) : null) : null;
  const solscan = `https://solscan.io/tx/${encodeURIComponent(hop.signature)}`;
  return <li>
    <div className="bridge-head">
      <span className="bridge-name">
        {hop.bridgeName}
        {chain ? ` · ${chain}` : ''}
        <span className="bridge-direction">{inbound ? 'in' : 'out'}</span>
      </span>
      <time dateTime={new Date(hop.time * 1000).toISOString()}>{timeText(hop.time, zone)}</time>
    </div>
    <p className="bridge-amount mono">
      {inbound ? 'Received' : 'Sent'} {amountText(hop.units, hop.decimals, hop.token)}
      {!inbound && received && <span className="bridge-meta"> · received {received}{canonical ? '' : ' after fees'}</span>}
      {hop.status && <span className="bridge-meta"> · {hop.status}</span>}
    </p>
    {inbound && !hop.receivedFormatted && received && <p className="bridge-meta">Received {received} after fees.</p>}
    <p className="bridge-meta">
      {hop.bridge.destinations ? `Supported chains: ${hop.bridge.destinations}` : ''}
      {hop.viaRail && ` · via ${hop.viaRail === 'cctp' ? 'Circle CCTP' : 'Wormhole'} as the underlying rail`}
      {hop.routedVia && ` · routed through ${hop.routedVia}`}
    </p>
    {hop.bridgeOrderId && <p className="bridge-meta">Order id <span className="mono">{hop.bridgeOrderId}</span></p>}
    {address && !inbound && <p className="bridge-meta">{addressLabel}: <span className="mono">{address}</span></p>}
    {inbound && <p className="bridge-meta">
      Source chain {chain || 'not available'}
      {' · '}{address ? <>source sender <span className="mono">{address}</span></> : 'Source address not available'}
    </p>}
    {hop.enrichment === 'pending' && <p className="bridge-meta">{detail} details are still resolving.</p>}
    {hop.enrichment === 'unavailable' && <p className="bridge-meta">{detail} details unavailable. View on {hop.explorerName}.</p>}
    {!inbound && hop.crossChain && <CrossChainExitDetail hop={hop} onOpenWallet={onOpenWallet} onHint={onHint} status={status}/>}
    {!inbound && (
      <div className="bridge-destination">
        <label>
          <span>{addressLabel}</span>
          <input value={destination} placeholder={relayUnresolved ? 'Paste an EVM destination address to verify and inspect its hops' : hop.destAddress || hop.parsedDestination ? 'Parsed from the bridge. Edit to note a different address.' : 'Not parsed in this saved trace. Re-run the trace, or paste it from the bridge explorer.'} spellCheck={false}
            onChange={event => onDestination(hop.key, event.target.value.trim())}/>
        </label>
        <button type="button" className="st-btn-quiet" disabled={!destination} onClick={() => copy(destination, 'Destination address copied.')}>
          <Copy size={13} aria-hidden="true"/> Copy destination
        </button>
      </div>
    )}
    <div className="bridge-links">
      {inbound ? <>
        {sourceTx
          ? <span className="mono" title={sourceTx}>
            {sourceTxUrl
              ? <a href={sourceTxUrl} target="_blank" rel="noreferrer">Source tx {txShort(sourceTx)} <ExternalLink size={12} aria-hidden="true"/></a>
              : <>Source tx {txShort(sourceTx)}</>}
            <CopyTx value={sourceTx} label="source transaction id"/>
          </span>
          : <span className="bridge-meta">Source tx not available</span>}
        <span className="mono" title={hop.signature}>
          <a href={solscan} target="_blank" rel="noreferrer">Solana tx {txShort(hop.signature)} <ExternalLink size={12} aria-hidden="true"/></a>
          <CopyTx value={hop.signature} label="Solana transaction id"/>
        </span>
      </> : <>
        <span className="mono" title={hop.signature}>Tx {txShort(hop.signature)}<CopyTx value={hop.signature} label="Solana transaction id"/></span>
        <a href={hop.explorerUrl} target="_blank" rel="noreferrer">
          {hop.explorerName} <ExternalLink size={12} aria-hidden="true"/>
        </a>
        {hop.destTxHash && <span className="mono" title={hop.destTxHash}>
          <a href={destChainId ? explorerTxUrl(destChainId, hop.destTxHash) : hop.explorerUrl} target="_blank" rel="noreferrer">Destination tx {txShort(hop.destTxHash)} <ExternalLink size={12} aria-hidden="true"/></a>
          <CopyTx value={hop.destTxHash} label="destination transaction id"/>
        </span>}
        {hop.explorerName !== 'Solscan' && <a href={solscan} target="_blank" rel="noreferrer">Solscan <ExternalLink size={12} aria-hidden="true"/></a>}
      </>}
    </div>
  </li>;
}