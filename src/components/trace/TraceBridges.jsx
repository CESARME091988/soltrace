import { Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { short, utc } from '@/lib/trace-model';
import { formatUnits } from '@/components/Amount';
import { amountText } from '@/lib/trace-insights';
import { hopChain, hopAddress, hopReceived } from '@/lib/bridge-hops';

async function copy(value, message) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(message);
  } catch {
    toast.error('Could not copy automatically. Select the text to copy it.');
  }
}

function HopItem({ hop, destination, onDestination }) {
  const inbound = hop.direction === 'in';
  const chain = hopChain(hop);
  const address = hopAddress(hop);
  const received = hopReceived(hop);
  const detail = inbound ? 'Source' : hop.bridgeId === 'cctp' ? 'Mint recipient' : 'Destination';
  const addressLabel = detail === 'Mint recipient' ? 'Mint recipient' : `${detail} address`;
  return <li>
    <div className="bridge-head">
      <span className="bridge-name">
        {hop.bridgeName}
        {chain ? ` · ${chain}` : ''}
        <span className="bridge-direction">{inbound ? 'in' : 'out'}</span>
      </span>
      <time dateTime={new Date(hop.time * 1000).toISOString()}>{utc(hop.time).replace(' UTC', '')}</time>
    </div>
    <p className="bridge-amount mono">
      {inbound ? 'Received' : 'Sent'} {amountText(hop.units, hop.decimals, hop.token)}
      {!inbound && received && <span className="bridge-meta"> · received {received} after fees</span>}
      {hop.status && <span className="bridge-meta"> · {hop.status}</span>}
    </p>
    {inbound && !hop.receivedFormatted && received && <p className="bridge-meta">Received {received} after fees.</p>}
    <p className="bridge-meta">
      {hop.bridge.destinations ? `Supported chains: ${hop.bridge.destinations}` : ''}
      {hop.viaRail && ` · via ${hop.viaRail === 'cctp' ? 'Circle CCTP' : 'Wormhole'} as the underlying rail`}
      {hop.routedVia && ` · routed through ${hop.routedVia}`}
    </p>
    {hop.bridgeOrderId && <p className="bridge-meta">Order id <span className="mono">{hop.bridgeOrderId}</span></p>}
    {address && <p className="bridge-meta">{addressLabel}: <span className="mono">{address}</span></p>}
    {hop.enrichment === 'pending' && <p className="bridge-meta">{detail} details are still resolving.</p>}
    {hop.enrichment === 'unavailable' && <p className="bridge-meta">{detail} details unavailable. View on {hop.explorerName}.</p>}
    {!inbound && (
      <div className="bridge-destination">
        <label>
          <span>{detail} address</span>
          <input value={destination} placeholder={hop.destAddress || hop.parsedDestination ? 'Parsed from the bridge. Edit to note a different address.' : 'Not parsed in this saved trace. Re-run the trace, or paste it from the bridge explorer.'} spellCheck={false}
            onChange={event => onDestination(hop.key, event.target.value.trim())}/>
        </label>
        <button type="button" className="st-btn-quiet" disabled={!destination} onClick={() => copy(destination, 'Destination address copied.')}>
          <Copy size={13} aria-hidden="true"/> Copy destination
        </button>
      </div>
    )}
    <div className="bridge-links">
      <span className="mono" title={hop.signature}>Tx {short(hop.signature)}</span>
      <a href={hop.explorerUrl} target="_blank" rel="noreferrer">
        {hop.explorerName} <ExternalLink size={12} aria-hidden="true"/>
      </a>
      {hop.destTxHash && <a href={hop.explorerUrl} target="_blank" rel="noreferrer">Destination tx {short(hop.destTxHash)} <ExternalLink size={12} aria-hidden="true"/></a>}
      {hop.explorerName !== 'Solscan' && <a href={`https://solscan.io/tx/${hop.signature}`} target="_blank" rel="noreferrer">Solscan <ExternalLink size={12} aria-hidden="true"/></a>}
    </div>
  </li>;
}

export default function TraceBridges({ hops = [], totals = [], destinations = {}, onDestination }) {
  const outbound = hops.filter(hop => hop.direction !== 'in');
  const inbound = hops.filter(hop => hop.direction === 'in');
  if (!hops.length) return <p className="doc-line">No transfers to a known bridge program were found in the retrieved pages. Bridges are matched on the program invoked, so a bridge missing from the table is not shown here.</p>;
  return <>
    {totals.length > 0 && <div className="bridge-totals">
      {totals.map(total => <article key={`${total.bridge.id}:${total.token}`}>
        <small>Bridged out · {total.bridge.name}</small>
        <strong className="mono">{amountText(total.units.toString(), total.decimals, total.token)}</strong>
        <span>{total.count} transfer{total.count === 1 ? '' : 's'}</span>
      </article>)}
    </div>}
    {outbound.length > 0 && <>
      <h4 className="bridge-group">Bridges out</h4>
      <ul className="bridge-list">
        {outbound.map(hop => <HopItem key={hop.key} hop={hop} destination={destinations[hop.key] ?? ''} onDestination={onDestination}/>)}
      </ul>
    </>}
    {inbound.length > 0 && <>
      <h4 className="bridge-group">Bridges in</h4>
      <ul className="bridge-list">
        {inbound.map(hop => <HopItem key={hop.key} hop={hop} destination="" onDestination={onDestination}/>)}
      </ul>
    </>}
  </>;
}