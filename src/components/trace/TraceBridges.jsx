import { Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { short, utc } from '@/lib/trace-model';
import { formatUnits } from '@/components/Amount';
import { amountText } from '@/lib/trace-insights';

async function copy(value, message) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(message);
  } catch {
    toast.error('Could not copy automatically. Select the text to copy it.');
  }
}

export default function TraceBridges({ bridged, totals, destinations, onDestination }) {
  if (!bridged.length) return <p className="doc-line">No transfers to a known bridge program were found in the retrieved pages. Bridges are matched on the program invoked, so a bridge missing from the table is not shown here.</p>;
  return <>
    <div className="bridge-totals">
      {totals.map(total => <article key={`${total.bridge.id}:${total.token}`}>
        <small>Bridged out · {total.bridge.name}</small>
        <strong className="mono">{amountText(total.units.toString(), total.decimals, total.token)}</strong>
        <span>{total.count} transfer{total.count === 1 ? '' : 's'}</span>
      </article>)}
    </div>
    <ul className="bridge-list">
      {bridged.map(item => {
        const destination = destinations[item.key] ?? '';
        return <li key={item.key}>
          <div className="bridge-head">
            <span className="bridge-name">{item.bridge.name}</span>
            <time dateTime={new Date(item.time * 1000).toISOString()}>{utc(item.time).replace(' UTC', '')}</time>
          </div>
          <p className="bridge-amount mono">Sent {amountText(item.units, item.decimals, item.token)}</p>
          {item.order && (item.order.takeAmount
            ? <p className="bridge-amount mono">Received {item.order.takeMeta ? `${formatUnits(item.order.takeAmount, item.order.takeMeta.decimals)} ${item.order.takeMeta.symbol}` : `${item.order.takeAmount} base units`} <span className="bridge-meta">after fees</span></p>
            : <p className="bridge-meta">The received amount is not stored in this saved trace. Re-run the trace to read it from the order.</p>)}
          <p className="bridge-meta">Destination chains: {item.bridge.destinations}</p>
          {item.parsedDestination && <p className="bridge-meta">Order destination: <span className="mono">{item.parsedDestination}</span></p>}
          <div className="bridge-destination">
            <label>
              <span>Destination address</span>
              <input value={destination} placeholder={item.parsedDestination ? 'Parsed from the order. Edit to note a different address.' : 'Not parsed in this saved trace. Re-run the trace, or paste it from the bridge explorer.'} spellCheck={false}
                onChange={event => onDestination(item.key, event.target.value.trim())}/>
            </label>
            <button type="button" className="st-btn-quiet" disabled={!destination} onClick={() => copy(destination, 'Destination address copied.')}>
              <Copy size={13} aria-hidden="true"/> Copy destination
            </button>
          </div>
          <div className="bridge-links">
            <span className="mono" title={item.signature}>Order / tx {short(item.signature)}</span>
            <a href={item.bridge.explorer(item.signature)} target="_blank" rel="noreferrer">
              {item.bridge.explorerName} <ExternalLink size={12} aria-hidden="true"/>
            </a>
            <a href={`https://solscan.io/tx/${item.signature}`} target="_blank" rel="noreferrer">Solscan <ExternalLink size={12} aria-hidden="true"/></a>
          </div>
        </li>;
      })}
    </ul>
  </>;
}