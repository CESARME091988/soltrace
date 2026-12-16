// What TRACE says while an investigation is running. Two separate things:
// a live statistics line, always computed from the current authoritative state,
// and a milestone line, which is throttled so the same event is announced once.
// Milestones never repeat a live count, so they can never go stale.
const plural = (value, one, many) => `${value} ${value === 1 ? one : many}`;

// Always current. Recomputed on every render from the run's own state.
export function liveStats(state) {
  if (!state) return null;
  const parts = [];
  if (state.pages) parts.push(`${plural(state.pages, 'page', 'pages')} read`);
  if (state.txns) parts.push(plural(state.txns, 'transaction', 'transactions'));
  if (state.peers) parts.push(plural(state.peers, 'counterparty', 'counterparties'));
  if (state.assets) parts.push(plural(state.assets, 'asset', 'assets'));
  if (state.queued) parts.push(`${plural(state.queued, 'wallet', 'wallets')} queued`);
  // A budget is a ceiling on pages read, never a known total.
  if (state.budget) parts.push(`${state.budget}-page ceiling`);
  return parts.length ? parts.join(' · ') : null;
}

// The transition into a running state: a fresh read, or a reconnection to a run
// that already holds pages.
export function phaseMilestone({ busy, pages, wasBusy }) {
  if (!busy || wasBusy) return null;
  if (!pages) return { key: 'start', text: 'Reading the first page. Each page is one wallet’s history, newest first.' };
  return { key: `resumed:${pages}`, text: `Reconnected to the saved run at page ${pages}. Every page already read is still here.` };
}

// Every event that could be announced, in the order it matters. The first one
// not yet announced wins, so a completion announcement never blocks the pricing
// and enrichment updates that arrive after it.
export function milestoneFor(state, seen) {
  if (!state) return null;
  const candidates = [];
  if (state.wait) candidates.push(['wait', 'Helius is rate limiting reads. I am waiting for the window to pass and will retry the same page, so nothing is skipped.']);
  if (state.stopped) candidates.push(['stopped', 'You stopped this run. The pages already read are saved to this investigation.']);
  if (state.budgetReached) candidates.push(['budget', `The ${state.budget}-page ceiling is reached. The run is paused, not finished, and keeps its place if you raise the ceiling.`]);
  if (state.complete) candidates.push([`complete:${state.pages}:${state.txns}`, `Capture complete: ${plural(state.pages, 'page', 'pages')} read, ${plural(state.txns, 'transaction', 'transactions')} in this report.`]);
  if (state.priced) candidates.push([`priced:${state.priced.pricedCount}:${state.priced.unpricedCount}`, `Historical pricing covers ${plural(state.priced.pricedCount, 'transfer', 'transfers')}${state.priced.unpricedCount ? `; ${plural(state.priced.unpricedCount, 'transfer has', 'transfers have')} no price point for their time` : ''}.`]);
  if (state.enrichmentDone) candidates.push(['enrichment', 'Destination lookups have finished for the bridge transfers in this report.']);
  if (state.bridges) candidates.push(['bridges', 'A bridge program appears in the retrieved transactions. An initiation is not proof of arrival on the other chain.']);
  if (state.deposits) candidates.push(['deposits', 'At least one counterparty looks like an exchange deposit address. That is an interaction, not a conclusion about who withdrew.']);
  if (state.assets > 1) candidates.push([`assets:${state.assets}`, 'A new asset appears in the retrieved transfers. Each asset is counted in its own units.']);
  const next = candidates.find(([key]) => !seen.has(key));
  return next ? { key: next[0], text: next[1] } : null;
}