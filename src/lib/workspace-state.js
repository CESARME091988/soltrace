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
// sentence never claims more than the retrieved pages support.
export function completionIntro(metrics) {
  const { pages = 0, transactions = 0, counterparties = 0, assets = 0 } = metrics ?? {};
  if (!pages) return 'I have no page to work from yet.';
  const opening = `I’ve finished examining the available history. I found ${transactions} ${transactions === 1 ? 'transaction' : 'transactions'} across ${pages} retrieved ${pages === 1 ? 'page' : 'pages'}.`;
  const middle = counterparties
    ? `${counterparties} ${counterparties === 1 ? 'wallet traded' : 'wallets traded'} with this one directly, in ${assets} ${assets === 1 ? 'asset' : 'assets'}.`
    : 'No direct counterparty appears in the pages read, so there is no relationship to follow yet.';
  return `${opening} ${middle} Let’s explore how value moved through this wallet.`;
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