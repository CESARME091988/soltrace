import { useMemo, useState } from 'react';
import Address from '@/components/Address';
import { poisonLine } from '@/lib/trace-insights';
import { timeText, zoneLabel } from '@/lib/trace-time';
import LabelBadge from '@/components/trace/LabelBadge';
import AddressPair from '@/components/trace/AddressPair';

const confidenceNote = {
  high: 'Almost the whole inflow left for one labeled exchange hot wallet, with at most two counterparties.',
  medium: 'Most of the inflow left for a labeled exchange hot wallet within six hours.',
  low: 'The pattern is consistent with a deposit address but the ratio or timing are looser.',
};

export default function TraceSignals({ deposits, poisoning, labelFor, zone = 'utc' }) {
  const [showAll, setShowAll] = useState(false);
  // One row per lookalike address, with how many dust transfers it sent.
  const groups = useMemo(() => {
    const map = new Map();
    for (const attempt of poisoning.attempts) {
      const entry = map.get(attempt.lookalike) ?? { lookalike: attempt.lookalike, real: attempt.real, count: 0, time: attempt.time };
      entry.count += 1;
      if (!entry.time || attempt.time < entry.time) entry.time = attempt.time;
      map.set(attempt.lookalike, entry);
    }
    return [...map.values()];
  }, [poisoning.attempts]);
  const shown = showAll ? groups : groups.slice(0, 3);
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
        <span className="signal-confidence">{groups.length} {groups.length === 1 ? 'address' : 'addresses'}</span>
      </header>
      <p>{line || 'No lookalike dust transfers were found in the retrieved pages.'}</p>
      {shown.length > 0 && <div>
        {shown.map(group => <div key={group.lookalike}>
          <AddressPair lookalike={group.lookalike} real={group.real}/>
          <p className="signal-meta">{group.count} dust {group.count === 1 ? 'transfer' : 'transfers'} · first {timeText(group.time, zone)}</p>
        </div>)}
        {groups.length > 3 && <p className="signal-meta">
          Showing {shown.length} of {groups.length}{' '}
          <button type="button" className="underline" onClick={() => setShowAll(value => !value)}>{showAll ? 'Show fewer' : 'Show all'}</button>
        </p>}
      </div>}
      {groups.length > 0 && <p className="signal-meta">Times are read in {zoneLabel(zone)}.</p>}
    </article>
  </div>;
}