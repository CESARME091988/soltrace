// The briefing TRACE presents automatically once capture stops. Every claim is
// built from figures the report already prints, and each one is labelled with
// what kind of statement it is: observed, a possible reading, an alternative,
// something unknown, or a next check. No ownership or intent is ever asserted.
import { formatUnits } from '@/components/Amount';
import { short, tokenName } from '@/lib/trace-model';
import { timeText } from '@/lib/trace-time';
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

function share(numerator, denominator) {
  return denominator ? Math.round((numerator / denominator) * 100) : 0;
}

export function buildBriefing(input) {
  const { view, findings, entries = [], largest, deposits = [], bridged = [], priced, poisoned, labelFor, range, zone = 'utc', partial, concentration } = input;
  const peers = [...findings.peers.entries()];
  const txns = new Set(view.rows.map(row => row.sig)).size;
  const legs = entries.length;
  const sections = [];

  // 01 — coverage
  const coverage = [{
    kind: 'observed',
    text: `${view.pages} ${view.pages === 1 ? 'page' : 'pages'} read${view.budget ? ` of a ${view.budget}-page budget` : ''}, yielding ${txns} ${txns === 1 ? 'transaction' : 'transactions'} and ${legs} transfer ${legs === 1 ? 'leg' : 'legs'} across ${peers.length} ${peers.length === 1 ? 'counterparty' : 'counterparties'}.`,
    actions: [sectionAction('Open transfers', 'transfers')],
  }];
  if (range?.first) {
    coverage.push({
      kind: 'observed',
      text: `Observed activity runs ${timeText(range.first, zone)} to ${timeText(range.last, zone)} (${zone === 'utc' ? 'UTC' : 'local time'}), across ${range.activeDays} active ${range.activeDays === 1 ? 'day' : 'days'}.`,
      actions: [sectionAction('Open history', 'history')],
    });
  }
  if (partial) {
    coverage.push({
      kind: 'unknown',
      text: `${view.remaining} ${view.remaining === 1 ? 'page' : 'pages'} remain unread, so anything outside these pages is absent from this report rather than counted as zero.`,
      actions: [sectionAction('Open transfers', 'transfers')],
    });
  }
  sections.push({ id: '01', title: 'Investigation coverage', claims: coverage });

  // 02 — origin of observed funds
  const inbound = entries.filter(entry => entry.inbound).sort((a, b) => a.time - b.time);
  const origin = [];
  if (inbound.length) {
    const first = inbound[0];
    origin.push({
      kind: 'observed',
      text: `The earliest observed inbound transfer is ${formatUnits(first.units, first.decimals)} ${tokenName(first.token)} from ${short(first.counterparty)} at ${timeText(first.time, zone)}.`,
      actions: [walletAction(`Focus ${short(first.counterparty)}`, first.counterparty)],
    });
    origin.push({
      kind: 'possible',
      text: 'A first inbound transfer can be a funding transfer, a payment, or a withdrawal from a service. The trace shows the transfer itself, not its purpose.',
      actions: [sectionAction('Open timeline', 'timeline')],
    });
  } else {
    origin.push({ kind: 'unknown', text: 'No inbound transfer appears in the pages read, so this report cannot say where the observed funds came from.', actions: [sectionAction('Open transfers', 'transfers')] });
  }
  sections.push({ id: '02', title: 'Origin of observed funds', claims: origin });

  // 03 — movement
  const outbound = entries.filter(entry => !entry.inbound);
  const movement = [];
  if (outbound.length) {
    movement.push({
      kind: 'observed',
      text: `${outbound.length} outbound ${outbound.length === 1 ? 'leg' : 'legs'} went to ${new Set(outbound.map(entry => entry.counterparty)).size} ${outbound.length === 1 ? 'counterparty' : 'counterparties'}.`,
      actions: [sectionAction('Open transfers', 'transfers')],
    });
  }
  if (largest) {
    movement.push({
      kind: 'observed',
      text: `The largest single movement was ${formatUnits(largest.units, largest.decimals)} ${tokenName(largest.token)}${largest.usd != null ? ` (${formatUsd(largest.usd)} at the time)` : ''}, ${largest.inbound ? 'in' : 'out'} ${largest.inbound ? 'from' : 'to'} ${short(largest.counterparty)}.`,
      actions: [walletAction(`Focus ${short(largest.counterparty)}`, largest.counterparty)],
    });
  }
  if (priced?.summary) {
    movement.push({
      kind: 'observed',
      text: `Historical pricing values ${priced.summary.pricedCount} ${priced.summary.pricedCount === 1 ? 'transfer' : 'transfers'} at ${formatUsd(priced.summary.totalUsd)}${priced.summary.unpricedCount ? `; ${priced.summary.unpricedCount} carry no price data for their time` : ''}.`,
      actions: [sectionAction('Open priced transfers', 'priced')],
    });
    if (priced.summary.toExchangesUsd || priced.summary.toBridgesUsd) {
      movement.push({
        kind: 'observed',
        text: `Of that, ${formatUsd(priced.summary.toExchangesUsd ?? 0)} reached addresses classified as exchanges and ${formatUsd(priced.summary.toBridgesUsd ?? 0)} went to bridges. Classification comes from the label source, not from this trace.`,
        actions: [sectionAction('Open signals', 'signals')],
      });
    }
  } else {
    movement.push({ kind: 'unknown', text: 'No historical pricing has been computed for this investigation, so movement is counted in tokens only.', actions: [sectionAction('Open value moved', 'value')] });
  }
  sections.push({ id: '03', title: 'Movement of funds', claims: movement });

  // 04 — major counterparties
  if (peers.length) {
    const ranked = peers
      .map(([address, flows]) => ({ address, legs: flows.in.length + flows.out.length }))
      .sort((a, b) => b.legs - a.legs)
      .slice(0, 3);
    const claims = ranked.map(item => {
      const label = labelFor?.(item.address);
      return {
        kind: 'observed',
        text: `${short(item.address)}${label ? ` (${label.entity})` : ''} accounts for ${item.legs} of the ${legs} transfer ${legs === 1 ? 'leg' : 'legs'} observed.`,
        actions: [walletAction(`Focus ${short(item.address)}`, item.address)],
      };
    });
    if (concentration) {
      claims.push({
        kind: 'observed',
        text: `Two counterparties account for ${concentration.share}% of the observed outgoing ${concentration.token} legs.`,
        actions: [sectionAction('Open counterparties', 'counterparties')],
      });
    }
    sections.push({ id: '04', title: 'Major counterparties', claims });
  }

  // 05 — bridges and exchanges
  const hops = [];
  if (bridged.length) {
    const names = [...new Set(bridged.map(item => item.bridge?.name).filter(Boolean))];
    hops.push({
      kind: 'observed',
      text: `${bridged.length} ${bridged.length === 1 ? 'transfer invokes' : 'transfers invoke'} a bridge${names.length ? ` (${names.join(', ')})` : ''}.`,
      actions: [sectionAction('Open bridged out', 'bridges')],
    });
    const unresolved = bridged.filter(item => !item.crossChain?.dest).length;
    if (unresolved) {
      hops.push({ kind: 'unknown', text: `${unresolved} of them have no confirmed destination receipt in this report. A bridge initiation is not proof that funds arrived on the other chain.`, actions: [sectionAction('Open bridged out', 'bridges')] });
    }
  }
  if (deposits.length) {
    hops.push({
      kind: 'observed',
      text: `${deposits.length} ${deposits.length === 1 ? 'address looks' : 'addresses look'} like exchange deposit addresses, based on the label table and the forwarding behaviour observed.`,
      actions: [sectionAction('Open signals', 'signals')],
    });
    hops.push({ kind: 'possible', text: 'A deposit address can belong to the subject wallet as easily as to a third party cashing out, so this is an interaction, not a conclusion about who withdrew.', actions: [sectionAction('Open signals', 'signals')] });
  }
  if (hops.length) sections.push({ id: '05', title: 'Bridge and exchange interactions', claims: hops });

  // 06 — behavioural patterns
  const patterns = [];
  if (concentration) {
    patterns.push({ kind: 'observed', text: `Outgoing value concentrates on two counterparties (${concentration.share}% of observed ${concentration.token} legs).`, actions: [sectionAction('Open counterparties', 'counterparties')] });
  }
  if (poisoned?.attempts?.length) {
    patterns.push({ kind: 'observed', text: `${poisoned.attempts.length} lookalike dust ${poisoned.attempts.length === 1 ? 'transfer was' : 'transfers were'} detected and excluded from the analysis by default.`, actions: [sectionAction('Open signals', 'signals')] });
  }
  const multi = view.rows.filter(row => (row.transfers?.length ?? 0) > 2).length;
  if (multi) {
    patterns.push({ kind: 'observed', text: `${multi} ${multi === 1 ? 'transaction moves' : 'transactions move'} more than two transfer legs, which usually means a routed swap or a batched payout rather than a plain payment.`, actions: [sectionAction('Open transfers', 'transfers')] });
  }
  if (patterns.length) sections.push({ id: '06', title: 'Relevant behavioural patterns', claims: patterns });

  // 07 — alternative explanations
  sections.push({
    id: '07',
    title: 'Alternative explanations',
    claims: [
      { kind: 'possible', text: 'A counterparty may be a service the subject uses, such as an exchange, a market maker or a payment processor, in which case the transfer reflects a normal transaction rather than a personal relationship.', actions: [sectionAction('Open counterparties', 'counterparties')] },
      { kind: 'alternative', text: 'The same operator can move funds between wallets it controls. Transfers between them would appear here exactly like transfers between unrelated parties.', actions: [sectionAction('Open counterparties', 'counterparties')] },
      { kind: 'alternative', text: 'A wallet may be shared custody, a treasury or an automated program. Nothing in a transaction establishes who controlled either side of it.', actions: [sectionAction('Open signals', 'signals')] },
    ],
  });

  // 08 — missing evidence
  const missing = [];
  if (partial) missing.push({ kind: 'unknown', text: `${view.remaining} ${view.remaining === 1 ? 'page remains' : 'pages remain'} unread; resuming adds them to every figure here.`, actions: [sectionAction('Open transfers', 'transfers')] });
  if (priced?.summary?.unpricedCount) missing.push({ kind: 'unknown', text: `${priced.summary.unpricedCount} ${priced.summary.unpricedCount === 1 ? 'transfer has' : 'transfers have'} no historical price point, so their dollar value is unknown rather than zero.`, actions: [sectionAction('Open priced transfers', 'priced')] });
  const unlabelled = peers.filter(([address]) => !labelFor?.(address)).length;
  if (unlabelled) missing.push({ kind: 'unknown', text: `${unlabelled} of ${peers.length} counterparties carry no label in the public table or your private labels.`, actions: [sectionAction('Open counterparties', 'counterparties')] });
  if (bridged.some(item => !item.crossChain?.dest)) missing.push({ kind: 'unknown', text: 'Bridge destinations without a resolved receipt cannot be followed past the initiating transaction.', actions: [sectionAction('Open bridged out', 'bridges')] });
  missing.push({ kind: 'unknown', text: 'Off-chain records, internal exchange ledgers and wallet ownership are outside what a trace can read.' });
  sections.push({ id: '08', title: 'Missing evidence', claims: missing });

  // 09 — next checks
  sections.push({
    id: '09',
    title: 'Recommended next investigation steps',
    claims: [
      { kind: 'next', text: 'Inspect the largest counterparties one by one and record what each one is, using a private label where the public table is silent.', actions: [sectionAction('Open counterparties', 'counterparties')] },
      { kind: 'next', text: 'Work through the transfers in time order and pin the wallets that matter to the case file so the report carries your reasoning.', actions: [sectionAction('Open case notes', 'case')] },
      ...(bridged.length ? [{ kind: 'next', text: 'Confirm each bridge exit on the destination chain before treating the funds as moved.', actions: [sectionAction('Open bridged out', 'bridges')] }] : []),
      { kind: 'next', text: 'Export the case report once the sections above read correctly; the PDF and Markdown carry the same figures as this document.', actions: [sectionAction('Open case report', 'report')] },
    ],
  });

  return { sections, partial: !!partial };
}