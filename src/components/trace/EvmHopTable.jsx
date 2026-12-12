import { ExternalLink } from 'lucide-react';
import { short } from '@/lib/trace-model';
import { tokenText } from '@/lib/cross-chain-analysis';
import { explorerTxUrl, infrastructureLabel, isInfrastructure } from '@/lib/cross-chain-config';

const stamp = seconds => (seconds ? new Date(seconds * 1000).toISOString().replace('T', ' ').slice(0, 16) : '—');

// Outbound hops from a destination wallet. Contract and infrastructure targets
// are labelled and cannot be followed further.
export default function EvmHopTable({ wallet, onFollow, canFollow }) {
  if (!wallet?.historyAvailable) return null;
  if (!wallet.hops?.length) return <p className="xc-meta">No outbound transfers were found after the first bridge inflow.</p>;
  return <div className="xc-hops">
    <table>
      <thead>
        <tr><th>Time (UTC)</th><th>Movement</th><th>Amount</th><th>Counterparty</th><th>Tx</th><th/></tr>
      </thead>
      <tbody>
        {wallet.hops.map(hop => {
          const blocked = hop.contract || isInfrastructure(hop.to);
          return <tr key={hop.key}>
            <td className="mono">{stamp(hop.time)}</td>
            <td>{hop.label || 'Forward'}</td>
            <td className="mono">{tokenText(hop.units, hop.decimals, hop.token)}</td>
            <td className="mono" title={hop.to}>{hop.contract ? 'Contract · ' : isInfrastructure(hop.to) ? `${infrastructureLabel(hop.to)} · ` : ''}{short(hop.to)}</td>
            <td><a href={explorerTxUrl(wallet.chainId, hop.hash)} target="_blank" rel="noreferrer">{short(hop.hash)} <ExternalLink size={10} aria-hidden="true"/></a></td>
            <td>{canFollow && !blocked && <button type="button" className="xc-follow" onClick={() => onFollow(hop)}>Follow next hop</button>}</td>
          </tr>;
        })}
      </tbody>
    </table>
    {wallet.moreHops > 0 && <p className="xc-meta">{wallet.moreHops} more hop{wallet.moreHops === 1 ? '' : 's'} not shown.</p>}
    {wallet.stops?.length > 0 && <p className="xc-meta">Stopped at: {wallet.stops.map(reason => reason.replaceAll('_', ' ')).join(', ')}.</p>}
    <p className="xc-meta">Movements after the first bridge inflow, within 7 days of it.</p>
  </div>;
}