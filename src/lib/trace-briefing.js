// The short brief TRACE presents once capture stops. A headline with the counts,
// three sentences about what the retrieved pages show, and two next steps. Each
// statement is labelled with what kind of statement it is; no ownership or
// intent is ever asserted, and a transfer with no usable amount says so instead
// of printing a number.
import { amountText } from '@/lib/transfer-amount';
import { short } from '@/lib/trace-model';
import { formatUsd } from '@/lib/trace-insights';

export const KINDS = {
  observed: 'OBSERVED',
  possible: 'POSSIBLE EXPLANATION',
  alternative: 'ALTERNATIVE EXPLANATION',
  unknown: 'UNKNOWN',
  next: 'RECOMMENDED NEXT CHECK',
};

const walletAction = (label, address) => ({ label, wallet: address });
const sectionAction = (label, section) => ({ label, section });
const plural = (value, one, many) => `${value} ${value === 1 ? one : many}`;

export function buildBriefing(input) {
  const {
    view, findings, entries = [], largest, deposits = [], bridged = [], priced,
    poisoned, partial, concentration,
  } = input;
  // One transfer, never the list it may have arrived as.
  const top = Array.isArray(largest) ? largest[0] ?? null : largest;
  const peers = [...findings.peers.entries()];
  const txns = new Set(view.rows.map(row => row.sig)).size;
  const inbound = entries.filter(entry => entry.inbound).sort((a, b) => a.time - b.time);
  const outbound = entries.filter(entry => !entry.inbound);

  const headline = view.pages || txns
    ? [plural(view.pages, 'page', 'pages') + ' read', plural(txns, 'transaction', 'transactions'), plural(peers.length, 'counterparty', 'counterparties'), partial ? `${plural(view.remaining, 'wallet', 'wallets')} still queued` : null].filter(Boolean).join(' · ')
    : 'Nothing read yet';

  const summary = [];

  // 1 — what the money did.
  if (top) {
    summary.push({
      kind: 'observed',
      text: `Largest single movement: ${amountText(top)}, ${top.inbound ? 'in from' : 'out to'} ${short(top.counterparty)}${top.usd != null ? `, about ${formatUsd(top.usd)} at the time` : ''}.`,
      actions: [walletAction(`Focus ${short(top.counterparty)}`, top.counterparty)],
    });
  } else if (inbound.length) {
    const first = inbound[0];
    summary.push({
      kind: 'observed',
      text: `Earliest inbound transfer: ${amountText(first)} from ${short(first.counterparty)}.`,
      actions: [walletAction(`Focus ${short(first.counterparty)}`, first.counterparty)],
    });
  } else {
    summary.push({
      kind: 'unknown',
      text: 'No inbound transfer appears in the pages read, so this report cannot say where the funds came from.',
      actions: [sectionAction('Open transfers', 'transfers')],
    });
  }

  // 2 — where the value went.
  if (bridged.length) {
    const names = [...new Set(bridged.map(item => item.bridge?.name).filter(Boolean))];
    summary.push({
      kind: 'observed',
      text: `${plural(bridged.length, 'transfer invokes', 'transfers invoke')} a bridge${names.length ? ` (${names.join(', ')})` : ''}. An initiation is not proof of arrival on the other chain.`,
      actions: [sectionAction('Open bridged out', 'bridges')],
    });
  } else if (concentration) {
    summary.push({
      kind: 'observed',
      text: `Two counterparties account for ${concentration.share}% of the observed outgoing ${concentration.token} legs.`,
      actions: [sectionAction('Open counterparties', 'counterparties')],
    });
  } else if (outbound.length) {
    summary.push({
      kind: 'observed',
      text: `${plural(outbound.length, 'outbound leg', 'outbound legs')} went to ${plural(new Set(outbound.map(entry => entry.counterparty)).size, 'counterparty', 'counterparties')}.`,
      actions: [sectionAction('Open transfers', 'transfers')],
    });
  }

  // 3 — what this report cannot say.
  if (priced?.summary?.unpricedCount) {
    summary.push({
      kind: 'unknown',
      text: `${plural(priced.summary.unpricedCount, 'transfer has', 'transfers have')} no price point for their time, so their dollar value is unknown rather than zero.`,
      actions: [sectionAction('Open priced transfers', 'priced')],
    });
  } else if (partial) {
    summary.push({
      kind: 'unknown',
      text: `${plural(view.remaining, 'wallet is', 'wallets are')} still queued, so anything they hold is absent from this report rather than counted as zero.`,
      actions: [sectionAction('Open transfers', 'transfers')],
    });
  } else if (deposits.length) {
    summary.push({
      kind: 'possible',
      text: `${plural(deposits.length, 'address looks', 'addresses look')} like exchange deposit addresses. That is an interaction, not a conclusion about who withdrew.`,
      actions: [sectionAction('Open signals', 'signals')],
    });
  } else if (poisoned?.attempts?.length) {
    summary.push({
      kind: 'observed',
      text: `${plural(poisoned.attempts.length, 'lookalike dust transfer was', 'lookalike dust transfers were')} set aside as address poisoning and left out of the analysis.`,
      actions: [sectionAction('Open signals', 'signals')],
    });
  }

  // Two next steps, never a list of nine.
  const next = [{
    kind: 'next',
    text: 'Pin the wallets that matter to the case file so the report carries your reasoning.',
    actions: [sectionAction('Open case notes', 'case')],
  }];
  next.push(bridged.some(item => !item.crossChain?.dest)
    ? { kind: 'next', text: 'Confirm each bridge exit on the destination chain before treating the funds as moved.', actions: [sectionAction('Open bridged out', 'bridges')] }
    : { kind: 'next', text: 'Work through the largest counterparties one by one and record what each one is.', actions: [sectionAction('Open counterparties', 'counterparties')] });

  return { headline, summary, next, partial: !!partial };
}