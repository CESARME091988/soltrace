import { useState } from 'react';
import { amountText } from '@/lib/trace-insights';
import BridgeHopItem from '@/components/trace/BridgeHopItem';
import CrossChainSummary from '@/components/trace/CrossChainSummary';

// High-volume wallets list hundreds of hops; the newest page renders first so
// the document never stalls building every row at once.
const PAGE = 25;

function HopGroup({ title, hops, destinations, onDestination, onOpenWallet, onHint, status, zone }) {
  const [shown, setShown] = useState(PAGE);
  return <>
    <h4 className="bridge-group">{title} · {hops.length} transaction{hops.length === 1 ? '' : 's'}</h4>
    <ul className="bridge-list">
      {hops.slice(0, shown).map(hop => <BridgeHopItem key={hop.key} hop={hop} destination={destinations[hop.key] ?? ''} onDestination={onDestination} onOpenWallet={onOpenWallet} onHint={onHint} status={status[hop.key]} zone={zone}/>)}
    </ul>
    {hops.length > shown && <button type="button" className="st-btn-quiet" onClick={() => setShown(count => count + PAGE)}>
      Show {Math.min(PAGE, hops.length - shown)} more
    </button>}
  </>;
}

export default function TraceBridges({ hops = [], totals = [], destinations = {}, onDestination, enriching = false, olderPending = false, onResolveOlder, crossChain = {}, onOpenWallet, onHint, zone = 'utc' }) {
  const outbound = hops.filter(hop => hop.direction !== 'in');
  const inbound = hops.filter(hop => hop.direction === 'in');
  if (!hops.length) return <p className="doc-line">No transfers to a known bridge program were found in the retrieved pages. Bridges are matched on the program invoked, so a bridge missing from the table is not shown here.</p>;
  return <>
    {totals.length > 0 && <div className="bridge-totals">
      {totals.map(total => <article key={`${total.bridge.id}:${total.token}`}>
        <small>Bridged out · {total.bridge.name}</small>
        <strong className="mono">{amountText(total.units.toString(), total.decimals, total.token)}</strong>
        <span>{total.count} transaction{total.count === 1 ? '' : 's'}</span>
      </article>)}
    </div>}
    {outbound.length > 0 && <CrossChainSummary hops={outbound} wallets={crossChain.wallets} pending={crossChain.pending ?? 0}/>}
    {outbound.length > 0 && <HopGroup title="Bridges out" hops={outbound} destinations={destinations} onDestination={onDestination} onOpenWallet={onOpenWallet} onHint={onHint} status={crossChain.status ?? {}} zone={zone}/>}
    {inbound.length > 0 && <HopGroup title="Bridges in" hops={inbound} destinations={{}} onDestination={onDestination} onOpenWallet={onOpenWallet} onHint={onHint} status={{}} zone={zone}/>}
    {(enriching || olderPending) && <div className="bridge-more">
      <p className="bridge-meta">{enriching ? 'Resolving destination details for the newest transfers.' : 'Older transfers have not been resolved yet.'}</p>
      {olderPending && <button type="button" className="st-btn-quiet" onClick={onResolveOlder}>Resolve older transfers</button>}
    </div>}
  </>;
}