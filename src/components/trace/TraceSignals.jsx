import Address from '@/components/Address';
import { amountText } from '@/lib/trace-insights';
import LabelBadge from '@/components/trace/LabelBadge';

const confidenceNote = {
  high: 'Almost the whole inflow left for one labeled exchange hot wallet, with at most two counterparties.',
  medium: 'Most of the inflow left for a labeled exchange hot wallet within the hour.',
  low: 'The pattern is consistent with a deposit address but the ratio or timing is looser.',
};

export default function TraceSignals({ deposits, poisoning, labelFor }) {
  return <div className="signal-grid">
    {deposits.map(deposit => <article key={deposit.address} className={`signal-card signal-card--${deposit.confidence}`}>
      <header>
        <span>Likely exchange deposit address</span>
        <span className="signal-confidence">{deposit.confidence} confidence</span>
      </header>
      <Address address={deposit.address}/>
      {labelFor(deposit.address) && <LabelBadge label={labelFor(deposit.address)} withCategory/>}
      <p>{deposit.reason}</p>
      <p className="signal-meta">{confidenceNote[deposit.confidence]} Forwarded {amountText(deposit.forwarded, deposit.decimals, deposit.token)} in {deposit.minutes} min.</p>
    </article>)}
    {!deposits.length && <article className="signal-card signal-card--quiet">
      <header><span>Likely exchange deposit address</span><span className="signal-confidence">none found</span></header>
      <p>No wallet here receives funds and forwards about 95% of them to a labeled exchange hot wallet within 60 minutes.</p>
    </article>}
    <article className="signal-card signal-card--warn">
      <header>
        <span>Address poisoning <span className="signal-help" title="Dust (under $1 or zero-value) transfers from an address whose first four and last four characters copy a real counterparty. Wallets show the lookalike in history to trick a later copy-paste payment.">?</span></span>
        <span className="signal-confidence">{poisoning.attempts.length} attempt{poisoning.attempts.length === 1 ? '' : 's'}</span>
      </header>
      <p>{poisoning.attempts.length ? 'Lookalike dust transfers are hidden from the transfers table and marked with a warning when shown.' : 'No lookalike dust transfers were found in the retrieved pages.'}</p>
      {poisoning.attempts.slice(0, 3).map(attempt => <p key={attempt.signature} className="signal-meta">
        <span className="mono">{attempt.lookalike.slice(0, 4)}…{attempt.lookalike.slice(-4)}</span> copies <span className="mono">{attempt.real.slice(0, 4)}…{attempt.real.slice(-4)}</span> · {amountText(attempt.units, attempt.decimals, attempt.token)}
      </p>)}
    </article>
  </div>;
}