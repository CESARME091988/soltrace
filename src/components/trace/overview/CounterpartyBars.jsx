import { ArrowUpRight } from 'lucide-react';
import { money } from '@/lib/overview-model';

const short = address => (address && address.length > 18 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address ?? '');

// Ranked direct counterparties. The share is a share of the priced value this
// wallet moved, and a token amount is printed in its own unit only.
export default function CounterpartyBars({ rows, onWallet, onEvidence }) {
  return <section className="ov-panel ov-peers" aria-label="Counterparty concentration">
    <header>
      <h3>Counterparty concentration</h3>
      <p>Share of priced value moved</p>
    </header>
    <ol className="ov-peer-list">
      {rows.map(row => <li key={row.address}>
        <button type="button" className="ov-peer" onClick={() => onWallet(row.address)} title="Select this counterparty in TRACE">
          <span className="ov-peer-top">
            <span className="ov-peer-name">{row.label ?? short(row.address)}</span>
            <span className="ov-peer-dir" data-dir={row.direction}>{row.direction === 'out' ? 'Out' : 'In'}</span>
            <span className="ov-peer-value mono">{row.usd > 0 ? money(row.usd) : 'unpriced'}</span>
          </span>
          <span className="ov-peer-track" aria-hidden="true"><i data-dir={row.direction} style={{ width: `${Math.max(row.share ?? 0, 2)}%` }}/></span>
          <span className="ov-peer-meta">
            <span>{row.share === null ? 'no comparable total' : `${row.share}% of priced value`}</span>
            <span>{row.count} transfer{row.count === 1 ? '' : 's'}</span>
            {row.tokens[0] && <span className="mono">{row.tokens[0].amount} {row.tokens[0].symbol}</span>}
          </span>
        </button>
        <button type="button" className="ov-peer-open" onClick={() => onEvidence(row.address)} title="Open this counterparty's transfers" aria-label={`Open transfers for ${row.label ?? row.address}`}>
          <ArrowUpRight size={12} aria-hidden="true"/>
        </button>
      </li>)}
    </ol>
  </section>;
}