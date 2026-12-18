import { useState } from 'react';
import { amountText } from '@/lib/trace-insights';
import { timeText } from '@/lib/trace-time';
import BridgeHopItem from '@/components/trace/BridgeHopItem';
import BridgeVerifyForm from '@/components/trace/BridgeVerifyForm';
import CrossChainSummary from '@/components/trace/CrossChainSummary';
import { destinationIdentified } from '@/lib/bridge-destination';
import { crossChainExits, exitKey } from '@/lib/cross-chain';

// High-volume wallets list hundreds of hops; the newest page renders first so
// the document never stalls building every row at once.
const PAGE = 25;

// A compact row answers the three questions a reader has first: which bridge,
// how much, and whether a destination is known. Everything else is one
// disclosure away, so a hundred exits stay scannable.
const statusText = hop => {
  if (destinationIdentified(hop)) return 'identified';
  if (hop.enrichment === 'pending') return 'resolving';
  if (hop.enrichment === 'unavailable') return 'unavailable';
  return 'not identified';
};

function HopTable({ title, hops, destinations, onDestination, onOpenWallet, onHint, status, zone }) {
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState(null);
  return <>
    <h4 className="bridge-group">{title} · {hops.length} transaction{hops.length === 1 ? '' : 's'}</h4>
    <div style={{ overflowX: 'auto' }}>
      <table className="w-full border-collapse text-left text-[12px]">
        <thead>
          <tr className="font-mono text-[10px] uppercase tracking-wider opacity-70">
            <th className="border-b border-border/60 p-2">Bridge</th>
            <th className="border-b border-border/60 p-2">Amount</th>
            <th className="border-b border-border/60 p-2">Time</th>
            <th className="border-b border-border/60 p-2">Destination</th>
            <th className="border-b border-border/60 p-2"/>
          </tr>
        </thead>
        <tbody>
          {hops.slice(0, shown).map(hop => {
            const expanded = open === hop.key;
            return [
              <tr key={hop.key} className="align-top">
                <td className="border-b border-border/40 p-2">{hop.bridgeName} · {hop.direction === 'in' ? 'in' : 'out'}</td>
                <td className="border-b border-border/40 p-2 mono">{amountText(hop.units, hop.decimals, hop.token)}</td>
                <td className="border-b border-border/40 p-2 mono">{timeText(hop.time, zone)}</td>
                <td className="border-b border-border/40 p-2">{statusText(hop)}</td>
                <td className="border-b border-border/40 p-2 text-right">
                  <button type="button" className="st-btn-quiet" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : hop.key)}>
                    {expanded ? 'Hide' : 'Details'}
                  </button>
                </td>
              </tr>,
              expanded ? <tr key={`${hop.key}:detail`}>
                <td colSpan={5} className="p-0">
                  <ul className="bridge-list">
                    <BridgeHopItem hop={hop} destination={destinations[hop.key] ?? ''} onDestination={onDestination} onOpenWallet={onOpenWallet} onHint={onHint} status={status[hop.key]} zone={zone}/>
                  </ul>
                </td>
              </tr> : null,
            ];
          })}
        </tbody>
      </table>
    </div>
    {hops.length > shown && <button type="button" className="st-btn-quiet" onClick={() => setShown(count => count + PAGE)}>
      Show {Math.min(PAGE, hops.length - shown)} more
    </button>}
  </>;
}

export default function TraceBridges({ hops = [], bridgeSummary, totals = [], destinations = {}, onDestination, enriching = false, olderPending = false, onResolveOlder, crossChain = {}, onOpenWallet, onHint, zone = 'utc' }) {
  const outbound = hops.filter(hop => hop.direction !== 'in');
  const inbound = hops.filter(hop => hop.direction === 'in');
  const supportedKeys = new Set(crossChainExits(outbound).map(exit => exit.key));
  const verifiable = outbound.filter(hop => supportedKeys.has(exitKey(hop))).map(hop => ({ ...hop, verificationKey: exitKey(hop) }));
  if (!hops.length) return <p className="doc-line">No transfers to a known bridge program were found in the retrieved pages. Bridges are matched on the program invoked, so a bridge missing from the table is not shown here.</p>;
  return <>
    {totals.length > 0 && <div className="bridge-totals">
      {totals.map(total => <article key={`${total.bridge.id}:${total.token}`}>
        <small>Bridged out · {total.bridge.name}</small>
        <strong className="mono">{amountText(total.units.toString(), total.decimals, total.token)}</strong>
        <span>{total.count} transaction{total.count === 1 ? '' : 's'}</span>
      </article>)}
    </div>}
    {outbound.length > 0 && <CrossChainSummary hops={outbound} bridgeSummary={bridgeSummary} wallets={crossChain.wallets} pending={crossChain.pending ?? 0}/>}
    {verifiable.length > 0 && onHint && <BridgeVerifyForm hops={verifiable} onVerify={onHint} status={crossChain.status} zone={zone}/>}
    {outbound.length > 0 && <HopTable title="Bridges out" hops={outbound} destinations={destinations} onDestination={onDestination} onOpenWallet={onOpenWallet} status={crossChain.status ?? {}} zone={zone}/>}
    {inbound.length > 0 && <HopTable title="Bridges in" hops={inbound} destinations={{}} onDestination={onDestination} onOpenWallet={onOpenWallet} onHint={onHint} status={{}} zone={zone}/>}
    {(enriching || olderPending) && <div className="bridge-more">
      <p className="bridge-meta">{enriching ? 'Resolving destination details for the newest transfers.' : 'Older transfers have not been resolved yet.'}</p>
      {olderPending && <button type="button" className="st-btn-quiet" onClick={onResolveOlder}>Resolve older transfers</button>}
    </div>}
  </>;
}