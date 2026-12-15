import { useState } from 'react';
import Address from '@/components/Address';
import { amountText, poisonLine } from '@/lib/trace-insights';
import LabelBadge from '@/components/trace/LabelBadge';
import AddressPair from '@/components/trace/AddressPair';

const confidenceNote = {
  high: 'Almost the whole inflow left for one labeled exchange hot wallet, with at most two counterparties.',
  medium: 'Most of the inflow left for a labeled exchange hot wallet within six hours.',
  low: 'The pattern is consistent with a deposit address but the ratio or timing are looser.',
};

export default function TraceSignals({ deposits, poisoning, labelFor }) {
  const [showAll, setShowAll] = useState(false);
  const examples = showAll ? poisoning.attempts : poisoning.attempts.slice(0, 3);
  const line = poisonLine(poisoning);
  return <div className="signal-grid">
    {deposits.map(deposit => <article key={deposit.address} className={`signal-card signal-card--${deposit.confidence}`}>
      <header>
        <span>Likely exchange deposit address</span>
        <span className="signal-confidence">{deposit.confidence} confidence</span>
      </header>
      <Address address={deposit.address}/>
      {labelFor(deposit.address) && <LabelBadge label={labelFor(deposit.address)} withCategory/>}
      <p>{deposit.reason}</p>
      <p className="signal-meta">{confidenceNote[deposit.confidence]}</p>
    </article>)}
    {!deposits.length && <article className="signal-card signal-card--quiet">
      <header><span>Likely exchange deposit address</span><span className="signal-confidence">none found</span></header>
      <p>No wallet here receives funds and forwards about 90% of them to a labeled exchange hot wallet within six hours.</p>
    </article>}
    <article className="signal-card signal-card--warn">
      <header>
        <span>Address poisoning <span className="signal-help" title="Dust (under $1 or zero-value) transfers from an address whose first four and last four characters copy a real counterparty. Wallets show the lookalike in history to trick a later copy-paste payment.">?</span></span>
        <span className="signal-confidence">{poisoning.lookalikes.length} {poisoning.lookalikes.length === 1 ? 'address' : 'addresses'}</span>
      </header>
      <p>{line || 'No lookalike dust transfers were found in the retrieved pages.'}</p>
      {examples.length > 0 && <div>
        {examples.map(attempt => <div key={attempt.signature}>
          <AddressPair lookalike={attempt.lookalike} real={attempt.real}/>
          <p className="signal-meta">{amountText(attempt.units, attempt.decimals, attempt.token)} · {poisoning.attempts.filter(other => other.lookalike === attempt.lookalike).length} dust {poisoning.attempts.filter(other => other.lookalike === attempt.lookalike).length === 1 ? 'transfer' : 'transfers'}</p>
        </div>)}
        {poisoning.attempts.length > 3 && <p className="signal-meta">
          Showing {examples.length} of {poisoning.attempts.length}{' '}
          <button type="button" className="underline" onClick={() => setShowAll(value => !value)}>{showAll ? 'Show fewer' : 'Show all'}</button>
        </p>}
      </div>}
    </article>
  </div>;
}