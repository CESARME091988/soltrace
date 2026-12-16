import { ArrowUpRight } from 'lucide-react';
import { DIRECTION_LABELS, money } from '@/lib/overview-model';
import { count } from '@/lib/count-format';

const short = address => (address && address.length > 18 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address ?? '');

// A peer with no priced leg has no dollar figure; it is never printed as $0.
const valueText = row => (row.valued ? money(row.usd) : 'not valued');

// Ranked direct counterparties. The share is a share of the priced value this
// wallet moved, and a token amount is printed in its own unit only. Direction is
// the evidence's own (who sent to whom), never inferred from a dollar figure.
export default function CounterpartyBars({ rows, other, scope, onWallet, onEvidence, onViewAll }) {
  const basis = scope?.basis === 'historical' ? 'historical' : scope?.basis === 'estimate' ? 'estimated' : 'priced';
  return <section className="ov-panel ov-peers" aria-label="Counterparty concentration">
    <header>
      <h3>Counterparty concentration</h3>
      <p>{scope?.stateLabel ?? 'Share of priced value moved'}</p>
    </header>
    <ol className="ov-peer-list">
      {rows.map(row => <li key={row.address}>
        <button type="button" className="ov-peer" onClick={() => onWallet(row.address)} title="Select this counterparty in TRACE">
          <span className="ov-peer-top">
            <span className="ov-peer-name">{row.label ?? short(row.address)}</span>
            <span className="ov-peer-dir" data-dir={row.direction} title={DIRECTION_LABELS[row.direction]}>{DIRECTION_LABELS[row.direction]}</span>
            <span className="ov-peer-value mono">{valueText(row)}</span>
          </span>
          <span className="ov-peer-track" aria-hidden="true"><i data-dir={row.direction} style={{ width: `${Math.max(row.share ?? 0, 2)}%` }}/></span>
          <span className="ov-peer-meta">
            <span>{row.share === null ? 'no comparable total' : `${row.share}% of ${basis} value`}</span>
            <span>{count(row.inCount)} in · {count(row.outCount)} out</span>
            {row.direction === 'both' && <span>value moved each way</span>}
            {row.tokens[0] && <span className="mono">{row.tokens[0].amount} {row.tokens[0].symbol}</span>}
          </span>
        </button>
        <button type="button" className="ov-peer-open" onClick={() => onEvidence(row.address)} title="Open this counterparty's transfers" aria-label={`Open transfers for ${row.label ?? row.address}`}>
          <ArrowUpRight size={12} aria-hidden="true"/>
        </button>
      </li>)}
    </ol>
    {other && <button type="button" className="ov-peer ov-peer-other" onClick={onViewAll} title="Show every counterparty">
      <span className="ov-peer-top">
        <span className="ov-peer-name">Other {count(other.peers)} counterpart{other.peers === 1 ? 'y' : 'ies'}</span>
        <span className="ov-peer-value mono">{other.valued ? money(other.usd) : 'not valued'}</span>
      </span>
      <span className="ov-peer-meta">
        <span>{other.share === null ? 'no comparable total' : `${other.share}% of ${basis} value`}</span>
        <span>{count(other.count)} transfer{other.count === 1 ? '' : 's'}</span>
      </span>
    </button>}
    <footer className="ov-peer-foot">
      <span>{scope?.displayedShare === null || scope?.displayedShare === undefined ? 'no comparable total' : `${scope.displayedShare}% of ${basis} value shown`}</span>
      {/* Three separate populations, so a display limit can never be read as the
          investigation's total. */}
      <span>{count(scope?.total ?? rows.length)} counterparties</span>
      <span>{count(scope?.displayed ?? rows.length)} shown</span>
      <span>{count(scope?.remaining ?? 0)} more</span>
      <span>{count(scope?.pricedPeers ?? 0)} with pricing</span>
      <span>{count(scope?.unpricedPeers ?? 0)} without</span>
      <button type="button" onClick={onViewAll}>View all counterparties</button>
    </footer>
  </section>;
}