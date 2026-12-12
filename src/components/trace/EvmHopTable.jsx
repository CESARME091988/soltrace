import { ExternalLink } from 'lucide-react';
import { short } from '@/lib/trace-model';
import { toNumber, tokenText } from '@/lib/cross-chain-analysis';
import { explorerTxUrl, infrastructureLabel, isInfrastructure } from '@/lib/cross-chain-config';

const stamp = seconds => (seconds ? new Date(seconds * 1000).toISOString().replace('T', ' ').slice(5, 16) : '—');
const stampFull = seconds => (seconds ? `${new Date(seconds * 1000).toISOString().replace('T', ' ').slice(0, 16)} UTC` : '—');

// Short amounts in the cell, full precision on hover, so the drawer never
// scrolls sideways to reach the transaction link.
function amountCell(hop) {
  const full = tokenText(hop.units, hop.decimals, hop.token);
  const value = toNumber(hop.units, hop.decimals);
  const shortText = `${value.toLocaleString('en-US', { maximumFractionDigits: value >= 1 ? 4 : 6 })} ${hop.token}`;
  return { full, shortText };
}

// Outbound hops from a destination wallet. Contract and infrastructure targets
// are labelled and cannot be followed further.
export default function EvmHopTable({ wallet, onFollow, canFollow }) {
  if (!wallet?.historyAvailable) return null;
  if (!wallet.hops?.length) return <p className="xc-meta">No outbound transfers were found after the first bridge inflow.</p>;
  return <div className="xc-hops">
    <table>
      <thead>
        <tr><th>Time</th><th>Movement</th><th>Amount</th><th>Counterparty</th><th>Tx</th><th/></tr>
      </thead>
      <tbody>
        {wallet.hops.map(hop => {
          const blocked = hop.contract || isInfrastructure(hop.to);
          const amount = amountCell(hop);
          const counterparty = `${hop.contract ? 'Contract · ' : isInfrastructure(hop.to) ? `${infrastructureLabel(hop.to)} · ` : ''}${short(hop.to)}`;
          return <tr key={hop.key}>
            <td className="mono" title={stampFull(hop.time)}>{stamp(hop.time)}</td>
            <td title={hop.label || 'Forward'}>{hop.label || 'Forward'}</td>
            <td className="mono" title={amount.full}>{amount.shortText}</td>
            <td className="mono" title={hop.to}>{counterparty}</td>
            <td><a href={explorerTxUrl(wallet.chainId, hop.hash)} target="_blank" rel="noreferrer" title={hop.hash}>{short(hop.hash)} <ExternalLink size={10} aria-hidden="true"/></a></td>
            <td>{canFollow && !blocked && <button type="button" className="xc-follow" onClick={() => onFollow(hop)}>Follow</button>}</td>
          </tr>;
        })}
      </tbody>
    </table>
    {wallet.moreHops > 0 && <p className="xc-meta">{wallet.moreHops} more hop{wallet.moreHops === 1 ? '' : 's'} not shown.</p>}
    {wallet.stops?.length > 0 && <p className="xc-meta">Stopped at: {wallet.stops.map(reason => reason.replaceAll('_', ' ')).join(', ')}.</p>}
    <p className="xc-meta">Movements after the first bridge inflow, within 7 days of it.</p>
  </div>;
}