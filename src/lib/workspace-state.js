// The presentation state machine. Capture finishing is a data fact; leaving the
// investigation environment is the reader's decision, so COMPLETE never turns
// into EXPLORING on its own.
export const PRESENTATION = {
  READY: 'READY',
  INITIALIZING: 'INITIALIZING',
  CAPTURING: 'CAPTURING',
  PAUSED: 'PAUSED',
  COMPLETE: 'COMPLETE',
  EXPLORING: 'EXPLORING',
  DOCUMENT: 'DOCUMENT',
};

// stage: 'capture' (the environment), 'workspace' (modules) or 'document'.
export function presentationFor({ stage = 'capture', pages = 0, busy = false, stopped = false, remaining = 0 }) {
  if (stage === 'document') return PRESENTATION.DOCUMENT;
  if (stage === 'workspace') return PRESENTATION.EXPLORING;
  if (!pages) return busy ? PRESENTATION.INITIALIZING : PRESENTATION.READY;
  if (busy) return PRESENTATION.CAPTURING;
  if (stopped || remaining > 0) return PRESENTATION.PAUSED;
  return PRESENTATION.COMPLETE;
}

// True while the capture itself is still running. A completed run is settled:
// its figures are final and nothing is fabricated to look busy.
export const isLive = presentation => presentation === PRESENTATION.INITIALIZING || presentation === PRESENTATION.CAPTURING;

// What TRACE says when capture stops. Every figure is a real count, and the
// sentence never claims more than the retrieved pages support. Movement is
// called movement: a transfer is not a trade, and an association is not
// ownership.
export function completionIntro(metrics) {
  const { pages = 0, transactions = 0, counterparties = 0, assets = 0 } = metrics ?? {};
  if (!pages) return 'I have no page to work from yet.';
  const opening = `Transactions analyzed: ${transactions} across ${pages} retrieved ${pages === 1 ? 'page' : 'pages'}.`;
  const middle = counterparties
    ? `${counterparties} ${counterparties === 1 ? 'counterparty exchanged' : 'counterparties exchanged'} transfers with this wallet directly, in ${assets} ${assets === 1 ? 'asset' : 'assets'}.`
    : 'No direct counterparty appears in the pages read, so there is no relationship to follow yet.';
  return `${opening} ${middle} Let’s explore how value moved through this wallet.`;
}

// The completed investigation: the strongest observation the retrieved pages
// support, then only the actions that observation makes possible. An action is
// offered because its evidence exists, never to fill the panel.
export function completionBriefing({ metrics = {}, priced = null } = {}) {
  const m = metrics ?? {};
  const pages = m.pages ?? 0;
  const lines = [];
  if (m.repeated) lines.push(`${m.repeated} ${m.repeated === 1 ? 'counterparty appears' : 'counterparties appear'} in more than one transfer, which is where a pattern starts to show.`);
  if (m.bridgeTransfers) {
    const resolved = m.bridgeResolved;
    const destinations = resolved == null ? 'open Bridges to check destinations' : `${resolved} ${resolved === 1 ? 'destination was' : 'destinations were'} identified`;
    lines.push(`${m.bridgeTransfers} bridge ${m.bridgeTransfers === 1 ? 'transfer was' : 'transfers were'} detected; ${destinations}. An initiation is not proof of arrival on the other chain.`);
  }
  if (priced?.totals || priced?.summary) lines.push('Historical pricing covers these transfers, so the value figures are the ones the money module prints.');
  const actions = [
    { id: 'walk', label: 'Walk me through the findings', module: 'overview' },
    (m.counterparties ?? 0) > 0 ? { id: 'network', label: 'Explore the wallet network', module: 'network' } : null,
    priced?.totals || priced?.summary ? { id: 'money', label: 'Follow the money', module: 'money' } : null,
    (m.transactions ?? 0) > 0 ? { id: 'transactions', label: 'Inspect the transactions', module: 'transactions' } : null,
    (m.bridgeTransfers ?? 0) > 0 ? { id: 'bridges', label: 'Review bridge destinations', module: 'crosschain' } : null,
    priced?.summary?.pricedCount ? { id: 'pricing', label: 'Review historical pricing', module: 'money' } : null,
    { id: 'unknown', label: 'Show what remains unknown', module: 'signals' },
    { id: 'report', label: 'Open full report', module: 'document' },
  ].filter(Boolean);
  return { headline: completionIntro(m), lines: pages ? lines : [], actions: pages ? actions : [] };
}

// Where the reader starts. A reopened investigation opens in the workspace, but a
// new run always begins in the capture environment: the saved route also reports
// saved=true for a run it has just created.
export function initialStage({ fresh = false, saved = false } = {}) {
  return !fresh && saved ? 'workspace' : 'capture';
}

// Capture facts only, so the status reads the same whichever module is open and
// never depends on where the reader is looking.
export function captureStatus({ busy = false, wait = false, stopped = false, remaining = 0, pages = 0 } = {}) {
  if (busy) return { state: 'capturing', label: wait ? 'Waiting on a rate limit' : 'Retrieving pages' };
  if (stopped) return { state: 'stopped', label: 'Stopped' };
  if (remaining > 0) return { state: 'paused', label: 'Paused' };
  if (pages > 0) return { state: 'complete', label: 'Complete' };
  return { state: 'ready', label: 'Ready' };
}

const countPages = n => `${n} ${n === 1 ? 'page' : 'pages'}`;

// The checkpoint states what was confirmed written to the investigation, never
// what was merely retrieved.
export function checkpointFor({ retrieved = 0, saved = 0, pending = null, failed = false } = {}) {
  if (failed) return { state: 'failed', text: `${countPages(retrieved)} retrieved, the last save failed.` };
  if (pending !== null) return { state: 'saving', text: `${countPages(retrieved)} retrieved, saving ${countPages(pending)}…` };
  if (!saved) return { state: 'empty', text: retrieved ? `${countPages(retrieved)} retrieved, none saved yet.` : 'No checkpoint yet.' };
  if (saved < retrieved) return { state: 'partial', text: `${countPages(saved)} saved, ${countPages(retrieved)} retrieved.` };
  return { state: 'saved', text: `${countPages(saved)} saved to this investigation.` };
}

// Two published contexts are the same when they serialise the same. The report
// republishes on every render, and only a real evidence change may reach TRACE.
export const sameContext = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);