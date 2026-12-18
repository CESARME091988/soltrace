import { formatUsd, amountText } from '@/lib/trace-insights';
import { short } from '@/lib/trace-model';
import { dayKey, zoneLabel } from '@/lib/trace-time';
import { walletBalanceAmounts } from '@/lib/wallet-balance-format';

// Everything the case file says in plain English is composed here, from the same
// derived figures the tables print. Nothing is fetched, nothing is inferred:
// churn is excluded, and every sentence states only what the pages show.

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const outLegs = entries => (entries ?? []).filter(entry => !entry.inbound && !entry.churn);
const inLegs = entries => (entries ?? []).filter(entry => entry.inbound && !entry.churn);
const sumUsd = list => list.reduce((total, entry) => total + (entry.usd ?? 0), 0);
const dayText = (seconds, zone) => (seconds ? `${dayKey(seconds, zone)} ${zoneLabel(zone)}` : null);
const exitsOut = bridged => (bridged ?? []).filter(hop => hop.direction !== 'in');

export function buildVerdict({ entries = [], bridged = [], priced = null, balances = null, zone = 'utc', partial = false }) {
  const out = outLegs(entries);
  const inbound = inLegs(entries);
  const churn = entries.filter(entry => entry.churn);
  const exits = exitsOut(bridged);
  const resolved = exits.filter(hop => hop.crossChain?.dest);
  const unresolved = exits.length - resolved.length;
  const leftUsd = sumUsd(out);
  const pricedLeft = out.filter(entry => entry.usd != null).length;
  const tokens = [...new Set(out.map(entry => entry.token))];
  const first = inbound.length ? Math.min(...inbound.map(entry => entry.time)) : null;
  const last = entries.length ? Math.max(...entries.map(entry => entry.time)) : null;
  const traced = resolved[0]?.crossChain?.dest ?? null;
  const churnUsd = sumUsd(churn);

  const sentences = [];
  if (first) sentences.push(`Funds reached this wallet on ${dayText(first, zone)} in ${plural(inbound.length, 'transfer', 'transfers')}.`);
  else sentences.push('No inbound transfer appears in the pages read.');
  if (out.length) {
    sentences.push(pricedLeft
      ? `${plural(out.length, 'outbound transfer', 'outbound transfers')} moved ${formatUsd(leftUsd)} at the time each one settled${tokens.length > 1 ? `, across ${plural(tokens.length, 'asset', 'assets')}` : ''}.`
      : `${plural(out.length, 'outbound transfer', 'outbound transfers')} moved value out of the wallet, and none of them carries a historical price yet.`);
  } else sentences.push('No outbound transfer appears in the pages read.');
  if (exits.length) {
    sentences.push(`${plural(exits.length, 'bridge exit was', 'bridge exits were')} detected${resolved.length
      ? `; ${resolved.length} of them ${resolved.length === 1 ? 'carries' : 'carry'} an identified destination${traced ? ` (${traced.chainName} ${traced.addressShort ?? short(traced.address)})` : ''}`
      : ''}${unresolved ? `${resolved.length ? ' and' : ';'} ${unresolved} ${unresolved === 1 ? 'is' : 'are'} still unresolved` : ''}.`);
  } else if (out.length) sentences.push('No bridge exit was detected in the pages read.');
  if (churn.length) sentences.push(`${formatUsd(churnUsd)} of the movement is pass-through churn and is excluded from the figures below.`);
  if (last) sentences.push(`The last activity read is ${dayText(last, zone)}.`);
  if (partial) sentences.push('These pages are partial: the capture stopped before the wallet history was exhausted.');

  const balance = (() => {
    if (!balances) return null;
    const values = walletBalanceAmounts(balances);
    return values.length ? values.slice(0, 2).join(' · ') : null;
  })();

  const facts = [
    { id: 'left', label: 'Value that left', value: pricedLeft ? formatUsd(leftUsd) : 'unpriced', note: `${plural(out.length, 'outbound transfer', 'outbound transfers')}, churn excluded` },
    { id: 'exits', label: 'Exits', value: String(exits.length), note: exits.length ? `${plural(resolved.length, 'destination', 'destinations')} identified` : 'none detected' },
    { id: 'traced', label: 'Traced destinations', value: `${resolved.length} of ${exits.length}`, note: unresolved ? `${unresolved} unresolved` : 'all identified' },
    { id: 'balance', label: 'Current balance', value: balance ?? '—', note: 'read from mainnet now' },
  ];

  return { paragraph: sentences.join(' '), facts, exits, resolved, unresolved, churnUsd };
}

// The handful of moments a case file opens with, in order. The full list stays
// behind one expander in the chapter.
export function keyMoments({ entries = [], bridged = [], zone = 'utc' }) {
  const moments = [];
  const out = outLegs(entries);
  const inbound = inLegs(entries);
  const first = inbound.length ? inbound.reduce((best, entry) => (entry.time < best.time ? entry : best), inbound[0]) : null;
  if (first) moments.push({ key: `fund-${first.key}`, time: first.time, kind: 'Funding', text: `${amountText(first.units, first.decimals, first.token)} first arrived from ${short(first.counterparty)}.`, signature: first.signature });

  const largest = out.length ? out.reduce((best, entry) => ((entry.usd ?? 0) > (best.usd ?? 0) ? entry : best), out[0]) : null;
  if (largest && largest !== first) moments.push({ key: `large-${largest.key}`, time: largest.time, kind: 'Largest flow', text: `${amountText(largest.units, largest.decimals, largest.token)}${largest.usd != null ? ` (${formatUsd(largest.usd)})` : ''} left for ${short(largest.counterparty)}.`, signature: largest.signature });

  const exits = exitsOut(bridged);
  if (exits.length) {
    const burst = exits.reduce((best, hop) => (hop.time < best.time ? hop : best), exits[0]);
    const inHour = exits.filter(hop => Math.abs(hop.time - burst.time) <= 3600).length;
    moments.push({ key: `exit-${burst.key}`, time: burst.time, kind: 'Exits', text: `${plural(inHour, 'bridge exit', 'bridge exits')} through ${burst.bridgeName ?? burst.bridge?.name ?? 'a bridge'} within the hour${exits.length > inHour ? `, of ${exits.length} in total` : ''}.`, signature: burst.signature });
  }

  const memo = entries.find(entry => entry.memo);
  if (memo) moments.push({ key: `memo-${memo.key}`, time: memo.time, kind: 'Memo', text: `Transaction memo: “${memo.memo}”.`, signature: memo.signature });

  const lastEntry = entries.length ? entries.reduce((best, entry) => (entry.time > best.time ? entry : best), entries[0]) : null;
  if (lastEntry && !moments.some(moment => moment.time === lastEntry.time)) moments.push({ key: `last-${lastEntry.key}`, time: lastEntry.time, kind: 'Latest', text: `Last transfer read: ${amountText(lastEntry.units, lastEntry.decimals, lastEntry.token)} ${lastEntry.inbound ? 'in from' : 'out to'} ${short(lastEntry.counterparty)}.`, signature: lastEntry.signature });

  return moments.sort((a, b) => a.time - b.time).slice(0, 6);
}

// Open leads: what the evidence cannot answer yet, stated as a check to run.
export function openLeads({ bridged = [], entries = [], priced = null, deposits = [] }) {
  const exits = exitsOut(bridged).filter(hop => !hop.crossChain?.dest);
  const unpriced = entries.filter(entry => entry.usd == null);
  const byToken = new Map();
  for (const entry of unpriced) byToken.set(entry.token, (byToken.get(entry.token) ?? 0) + 1);
  const leads = [];
  if (exits.length) leads.push({ id: 'exits', title: `${plural(exits.length, 'exit has', 'exits have')} no identified destination`, body: 'The bridge program is visible in the transaction; receipt on the other chain is not. Confirm each one on the bridge explorer.', hops: exits });
  if (byToken.size) leads.push({ id: 'unpriced', title: `${plural(byToken.size, 'asset has', 'assets have')} no historical price`, body: `${plural(unpriced.length, 'transfer carries', 'transfers carry')} no price point for the moment they settled, so they are absent from the dollar figures.`, tokens: [...byToken.entries()].map(([token, count]) => ({ token, count })) });
  if (deposits.length) leads.push({ id: 'deposits', title: `${plural(deposits.length, 'likely deposit address', 'likely deposit addresses')} to confirm`, body: 'A forwarding pattern is consistent with a deposit address; the exchange is the only party that can confirm ownership.', deposits });
  if (priced?.summary?.unpricedCount) leads.push({ id: 'coverage', title: 'Price coverage is incomplete', body: `${plural(priced.summary.unpricedCount, 'priced leg is', 'priced legs are')} missing from the stored run. Re-run pricing to close the gap.` });
  return leads;
}

export function nextSteps({ bridged = [], entries = [], priced = null, deposits = [], concentration = null }) {
  const steps = [];
  const unresolved = exitsOut(bridged).filter(hop => !hop.crossChain?.dest).length;
  if (unresolved) steps.push(`Resolve the ${plural(unresolved, 'remaining exit', 'remaining exits')} on the bridge explorer and record the destination address.`);
  if (entries.some(entry => entry.usd == null)) steps.push('Re-run pricing so the unpriced transfers carry a figure, or keep them out of any total.');
  if (deposits.length) steps.push('Confirm the likely deposit addresses with the exchange before treating them as an exit.');
  if (concentration) steps.push(`Two counterparties carry ${concentration.share}% of the observed ${concentration.token} outflow: identify them before drawing a route.`);
  steps.push('Compare the timing of the exits with events on other chains added to the timeline.');
  steps.push('Pin the wallets you can identify, then re-read the verdict: a labelled counterparty changes what the exits mean.');
  return steps;
}