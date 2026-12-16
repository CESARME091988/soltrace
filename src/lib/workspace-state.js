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