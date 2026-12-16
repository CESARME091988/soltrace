// Narration for the investigation lifecycle. It reads state the report already
// holds, never starts a request, and only speaks when something meaningful has
// changed, so page-by-page progress does not repeat itself.
import { useEffect, useRef, useState } from 'react';

const bucket = (value, size) => Math.floor(value / size) * size;

function lifecycleLine(state, seen) {
  const say = (key, text) => {
    if (seen.has(key)) return null;
    seen.add(key);
    return { key, text };
  };
  if (state.wait) return say('wait', 'Helius is rate limiting reads. I am waiting for the window to pass and will retry the same page, so nothing is skipped.');
  if (state.stopped) return say('stopped', 'You stopped this run. The pages already read are saved to this investigation.');
  if (state.budgetReached) return say('budget', `The ${state.budget}-page budget is reached. The run is paused, not finished, and keeps its place if you raise the budget.`);
  if (state.complete) return say('complete', `Capture complete: ${state.pages} pages read, ${state.txns} transactions and ${state.peers} counterparties in this report.`);
  if (state.priced) return say(`priced:${state.priced.pricedCount}`, `Historical pricing is available for ${state.priced.pricedCount} transfers${state.priced.unpricedCount ? `; ${state.priced.unpricedCount} have no price point for their time` : ''}.`);
  if (state.enrichmentDone) return say('enrichment', 'Destination lookups have finished for the bridge transfers in this report.');
  if (state.bridges) return say(`bridges:${state.bridges}`, `Bridge activity detected: ${state.bridges} outbound ${state.bridges === 1 ? 'transfer invokes' : 'transfers invoke'} a bridge.`);
  if (state.deposits) return say(`deposits:${state.deposits}`, `${state.deposits} ${state.deposits === 1 ? 'address looks' : 'addresses look'} like exchange deposit addresses.`);
  if (state.peers >= 5) {
    const line = say(`peers:${bucket(state.peers, 5)}`, `I have identified ${state.peers} counterparties so far.${state.concentration ? ` Two of them account for ${state.concentration.share}% of the observed outgoing ${state.concentration.token} legs.` : ''}`);
    if (line) return line;
  }
  if (state.busy && state.pages) return say(`pages:${bucket(state.pages, 5)}`, `Reading history: ${state.pages} ${state.pages === 1 ? 'page' : 'pages'} so far${state.budget ? ` of a ${state.budget}-page budget` : ''}.`);
  return null;
}

export default function useLiveNarration(state) {
  const seen = useRef(new Set());
  const [line, setLine] = useState(null);
  useEffect(() => {
    const next = lifecycleLine(state, seen.current);
    if (next) setLine(next);
  }, [state]);
  return line;
}