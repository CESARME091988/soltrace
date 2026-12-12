import { Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { short } from '@/lib/trace-model';
import { toNumber, tokenText } from '@/lib/cross-chain-analysis';
import { explorerAddressUrl, explorerTxUrl, infrastructureLabel, isInfrastructure } from '@/lib/cross-chain-config';

const stampFull = seconds => (seconds ? `${new Date(seconds * 1000).toISOString().replace('T', ' ').slice(0, 16)} UTC` : '—');

async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success('Address copied.');
  } catch {
    toast.error('Could not copy automatically. Select the text to copy it.');
  }
}

// Full readable amount in the row, exact precision on hover.
function amountCell(hop) {
  const full = tokenText(hop.units, hop.decimals, hop.token);
  const value = toNumber(hop.units, hop.decimals);
  const digits = value >= 0.01 ? 4 : 8;
  return { full, text: `${value.toLocaleString('en-US', { maximumFractionDigits: digits })} ${hop.token}` };
}

// One card per outbound hop: movement, amount and time on the first line, the
// counterparty, transaction and Follow action on the second.
export default function EvmHopTable({ wallet, onFollow, canFollow }) {
  if (!wallet?.historyAvailable) return null;
  if (!wallet.hops?.length) return <p className="xc-meta">No outbound transfers were found after the first bridge inflow.</p>;
  return <div className="xc-hops">
    <ul className="xc-hop-list">
      {wallet.hops.map(hop => {
        const blocked = hop.contract || isInfrastructure(hop.to);
        const amount = amountCell(hop);
        const tag = hop.contract ? 'Contract · ' : isInfrastructure(hop.to) ? `${infrastructureLabel(hop.to)} · ` : '';
        return <li key={hop.key} className="xc-hop">
          <div className="xc-hop-top">
            <span className="xc-hop-badge">{hop.label || 'Transfer'}</span>
            <span className="xc-hop-amount mono" title={amount.full}>{amount.text}</span>
            <time className="xc-hop-time mono" dateTime={new Date(hop.time * 1000).toISOString()}>{stampFull(hop.time)}</time>
          </div>
          <div className="xc-hop-bottom">
            <span className="xc-hop-peer" title={hop.to}>
              {tag && <small>{tag}</small>}
              <a className="mono" href={explorerAddressUrl(wallet.chainId, hop.to)} target="_blank" rel="noreferrer">{short(hop.to)}</a>
              <button type="button" className="xc-icon" aria-label="Copy counterparty address" onClick={() => copy(hop.to)}><Copy size={10} aria-hidden="true"/></button>
            </span>
            <a className="xc-hop-tx mono" href={explorerTxUrl(wallet.chainId, hop.hash)} target="_blank" rel="noreferrer" title={hop.hash}>tx {short(hop.hash)} <ExternalLink size={10} aria-hidden="true"/></a>
            {canFollow && !blocked && <button type="button" className="xc-follow" onClick={() => onFollow(hop)}>Follow</button>}
          </div>
        </li>;
      })}
    </ul>
    {wallet.moreHops > 0 && <p className="xc-meta">{wallet.moreHops} more hop{wallet.moreHops === 1 ? '' : 's'} not shown.</p>}
    {wallet.stops?.length > 0 && <p className="xc-meta">Stopped at: {wallet.stops.map(reason => reason.replaceAll('_', ' ')).join(', ')}.</p>}
    <p className="xc-meta">Movements after the first bridge inflow, within 7 days of it.</p>
  </div>;
}