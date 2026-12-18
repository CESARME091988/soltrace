import { formatUsd, amountText } from '@/lib/trace-insights';
import { short, tokenName } from '@/lib/trace-model';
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
const usdOr = value => (typeof value === 'number' && Number.isFinite(value) ? formatUsd(value) : null);

// A token quantity as a reader says it: 107K SOL, 1,111 SOL, 0.42 SOL.
export function compactAmount(units, decimals = 0) {
  let raw;
  try {
    raw = Number(BigInt(units ?? 0));
  } catch {
    raw = 0;
  }
  const value = raw / 10 ** (decimals ?? 0);
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 100000) return `${Math.round(value / 1000)}K`;
  if (value >= 10000) return `${(value / 1000).toFixed(0)}K`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  if (value >= 100) return value.toFixed(0);
  if (value >= 1) return value.toFixed(2).replace(/\.?0+$/, '');
  return value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
}

// Where the exits went, grouped by bridge and destination: the one sentence that
// says what the classified outbound value actually bought. Ordered by quantity,
// largest first, so the dominant route leads.
export function exitRoutes(exits) {
  const groups = new Map();
  for (const hop of exits ?? []) {
    const dest = hop.crossChain?.dest ?? null;
    const bridge = hop.bridgeName ?? hop.bridge?.name ?? 'a bridge';
    const destination = dest ? `${dest.chainName} ${dest.addressShort ?? short(dest.address)}` : null;
    const key = `${bridge}|${destination ?? 'unresolved'}`;
    const group = groups.get(key) ?? { bridge, destination, tokens: new Map(), decimals: 0 };
    group.decimals = Math.max(group.decimals, hop.decimals ?? 0);
    let quantity = 0n;
    try {
      quantity = BigInt(hop.units ?? 0);
    } catch {
      quantity = 0n;
    }
    group.tokens.set(hop.token, (group.tokens.get(hop.token) ?? 0n) + quantity);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(group => {
      const [token, quantity] = [...group.tokens.entries()].sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0))[0] ?? [null, 0n];
      return { ...group, token, quantity };
    })
    .sort((a, b) => (a.quantity < b.quantity ? 1 : a.quantity > b.quantity ? -1 : 0));
}

export function buildVerdict({
  entries = [], bridged = [], priced = null, totals = null, balances = null,
  zone = 'utc', partial = false, pending = false, churnPeers = null,
}) {
  const churnSet = churnPeers instanceof Set ? churnPeers : new Set(churnPeers ?? []);
  const out = outLegs(entries).filter(entry => !churnSet.has(entry.counterparty));
  const inbound = inLegs(entries).filter(entry => !churnSet.has(entry.counterparty));
  const churn = entries.filter(entry => entry.churn);
  const exits = exitsOut(bridged);
  const resolved = exits.filter(hop => hop.crossChain?.dest);
  const unresolved = exits.length - resolved.length;
  const tokens = [...new Set(out.map(entry => entry.token))];
  const first = inbound.length ? Math.min(...inbound.map(entry => entry.time)) : null;
  const last = entries.length ? Math.max(...entries.map(entry => entry.time)) : null;
  const traced = resolved[0]?.crossChain?.dest ?? null;
  // The churn figure is the reconciled one when a pricing run exists: it is the
  // value of the legs the engine matched as pass-through, not a heuristic sum.
  const churnUsd = typeof totals?.churnUsd === 'number' ? totals.churnUsd : sumUsd(churn);
  // Classified outbound value: bridge initiations net of verified refunds,
  // exchanges and retained counterparties. It is the figure a reader means by
  // "how much left", and it is never the gross volume.
  const classifiedUsd = totals
    ? (typeof totals.exitedUsd === 'number' ? totals.exitedUsd : null)
    : priced?.summary
      ? (priced.summary.toBridgesUsd ?? 0) + (priced.summary.toExchangesUsd ?? 0)
      : null;
  const bridgesUsd = totals?.exitedBridgesUsd ?? priced?.summary?.toBridgesUsd ?? null;
  const exchangesUsd = totals?.exitedExchangesUsd ?? priced?.summary?.toExchangesUsd ?? null;
  const routes = exitRoutes(exits).slice(0, 2);
  const named = new Set();
  const whereText = routes.length ? routes.map(route => {
    const destination = named.has(route.destination) ? 'the same destination' : route.destination ?? 'unresolved destinations';
    if (route.destination) named.add(route.destination);
    return `${compactAmount(route.quantity, route.decimals)} ${tokenName(route.token)} via ${route.bridge} to ${destination}`;
  }).join('; ') : null;
  const identified = traced ? `${traced.chainName} ${traced.addressShort ?? short(traced.address)}` : null;

  const sentences = [];
  if (first) sentences.push(`Funds reached this wallet on ${dayText(first, zone)} in ${plural(inbound.length, 'transfer', 'transfers')}.`);
  else sentences.push('No inbound transfer appears in the pages read.');
  if (out.length) {
    sentences.push(classifiedUsd != null
      ? `${plural(out.length, 'outbound transfer', 'outbound transfers')} carried ${formatUsd(classifiedUsd)} of classified value out of the wallet${tokens.length > 1 ? `, across ${plural(tokens.length, 'asset', 'assets')}` : ''}.`
      : pending
        ? `${plural(out.length, 'outbound transfer', 'outbound transfers')} left the wallet; historical pricing is still running.`
        : `${plural(out.length, 'outbound transfer', 'outbound transfers')} moved value out of the wallet, and none of them carries a historical price yet.`);
  } else sentences.push('No outbound transfer appears in the pages read.');
  if (whereText) sentences.push(`Where it went: ${whereText}.`);
  if (exits.length) {
    sentences.push(`${plural(exits.length, 'bridge exit was', 'bridge exits were')} detected${resolved.length
      ? `; ${resolved.length} of them ${resolved.length === 1 ? 'carries' : 'carry'} an identified destination${identified && !named.has(identified) ? ` (${identified})` : ''}`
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
    {
      id: 'outbound',
      label: 'Classified outbound value',
      value: usdOr(classifiedUsd),
      note: pending && classifiedUsd == null
        ? 'pricing in progress'
        : [bridgesUsd != null ? `bridges ${formatUsd(bridgesUsd)}` : null, exchangesUsd != null ? `CEX ${formatUsd(exchangesUsd)}` : null].filter(Boolean).join(' + ') || 'bridges + CEX',
    },
    {
      id: 'churn',
      label: 'Churn excluded',
      value: churn.length ? formatUsd(churnUsd) : null,
      note: churn.length ? `${plural(churn.length, 'pass-through leg', 'pass-through legs')}, never an exit` : 'no pass-through detected',
    },
    {
      id: 'exits',
      label: 'Exits',
      value: String(exits.length),
      note: exits.length ? `${plural(resolved.length, 'destination', 'destinations')} identified` : 'none detected',
    },
    { id: 'balance', label: 'Current balance', value: balance ?? '—', note: 'read from mainnet now' },
  ].map(fact => ({ ...fact, pending: pending && (fact.id === 'outbound' || (fact.id === 'churn' && churn.length > 0)) }));

  return { paragraph: sentences.join(' '), facts, exits, resolved, unresolved, churnUsd, classifiedUsd, whereText };
}

// The handful of moments a case file opens with, in order. The full list stays
// behind one expander in the chapter.
export function keyMoments({ entries = [], bridged = [], zone = 'utc', churnPeers = null, memos = [] }) {
  const churnSet = churnPeers instanceof Set ? churnPeers : new Set(churnPeers ?? []);
  const moments = [];
  const out = outLegs(entries).filter(entry => !churnSet.has(entry.counterparty));
  const inbound = inLegs(entries).filter(entry => !churnSet.has(entry.counterparty));
  const first = inbound.length ? inbound.reduce((best, entry) => (entry.time < best.time ? entry : best), inbound[0]) : null;
  if (first) moments.push({ key: `fund-${first.key}`, time: first.time, kind: 'Funding', text: `${amountText(first.units, first.decimals, first.token)} first arrived from ${short(first.counterparty)}.`, signature: first.signature });

  // A churn counterparty never supplies the "largest flow": the value did not
  // stay, so it cannot be the line the file opens with.
  const largest = out.length ? out.reduce((best, entry) => ((entry.usd ?? 0) > (best.usd ?? 0) ? entry : best), out[0]) : null;
  if (largest && largest !== first) moments.push({ key: `large-${largest.key}`, time: largest.time, kind: 'Largest flow', text: `${amountText(largest.units, largest.decimals, largest.token)}${largest.usd != null ? ` (${formatUsd(largest.usd)})` : ''} left for ${short(largest.counterparty)}.`, signature: largest.signature });

  const exits = exitsOut(bridged);
  if (exits.length) {
    const burst = exits.reduce((best, hop) => (hop.time < best.time ? hop : best), exits[0]);
    const inHour = exits.filter(hop => Math.abs(hop.time - burst.time) <= 3600).length;
    moments.push({ key: `exit-${burst.key}`, time: burst.time, kind: 'Exits', text: `${plural(inHour, 'bridge exit', 'bridge exits')} through ${burst.bridgeName ?? burst.bridge?.name ?? 'a bridge'} within the hour${exits.length > inHour ? `, of ${exits.length} in total` : ''}.`, signature: burst.signature });
  }

  // Memos: the transaction's own text, captured for the transactions the subject
  // signed. A memo in a transaction with no transfer still belongs in the file.
  const seen = new Set();
  const memoList = [
    ...entries.filter(entry => entry.memo).map(entry => ({ signature: entry.signature, time: entry.time, memo: entry.memo })),
    ...(memos ?? []).filter(memo => memo.bySubject),
  ]
    .filter(memo => memo.memo && !seen.has(memo.signature) && seen.add(memo.signature))
    .sort((a, b) => b.time - a.time)
    .slice(0, 2);
  for (const memo of memoList) moments.push({ key: `memo-${memo.signature}`, time: memo.time, kind: 'Subject memo', text: `“${memo.memo}”`, signature: memo.signature });

  const lastEntry = entries.length ? entries.reduce((best, entry) => (entry.time > best.time ? entry : best), entries[0]) : null;
  if (lastEntry && !moments.some(moment => moment.time === lastEntry.time)) moments.push({ key: `last-${lastEntry.key}`, time: lastEntry.time, kind: 'Latest', text: `Last transfer read: ${amountText(lastEntry.units, lastEntry.decimals, lastEntry.token)} ${lastEntry.inbound ? 'in from' : 'out to'} ${short(lastEntry.counterparty)}.`, signature: lastEntry.signature });

  return moments.sort((a, b) => a.time - b.time).slice(0, 6);
}

// Open leads: what the evidence cannot answer yet, stated as a check to run.
export function openLeads({ bridged = [], entries = [], priced = null, deposits = [], tokenSymbols = {} }) {
  const exits = exitsOut(bridged).filter(hop => !hop.crossChain?.dest);
  const byToken = new Map(Object.entries(priced?.unpricedByMint ?? {}));
  if (!priced?.unpricedByMint) for (const entry of entries) {
    if (priced?.summary ? priced.chips?.[entry.key]?.c !== 'unpriced' : entry.usd != null) continue;
    byToken.set(entry.token, (byToken.get(entry.token) ?? 0) + 1);
  }
  const total = priced?.summary?.unpricedCount ?? [...byToken.values()].reduce((a,b) => a+b, 0);
  const tokens = [...byToken].map(([mint, count]) => {
    const meta = tokenSymbols[mint] ?? priced?.tokens?.[mint];
    const symbol = typeof meta === 'string' ? meta : meta?.symbol;
    return { count, token: symbol && symbol !== mint ? short(symbol) : short(meta?.name || tokenName(mint)) };
  });
  const leads = [];
  if (exits.length) leads.push({ id: 'exits', title: `${plural(exits.length, 'exit has', 'exits have')} no identified destination`, body: 'The bridge program is visible in the transaction; receipt on the other chain is not. Confirm each one on the bridge explorer.', hops: exits });
  if (total) leads.push({ id: 'unpriced', title: `${plural(total, 'unpriced transfer', 'unpriced transfers')}`, body: 'These transfers have no historical price and are excluded from USD totals.', tokens: tokens.reduce((n,t) => n+t.count, 0) === total ? tokens : [] });
  if (deposits.length) leads.push({ id: 'deposits', title: `${plural(deposits.length, 'likely deposit address', 'likely deposit addresses')} to confirm`, body: 'A forwarding pattern is consistent with a deposit address; the exchange is the only party that can confirm ownership.', deposits });

  return leads;
}

export function nextSteps({ bridged = [], entries = [], priced = null, deposits = [], concentration = null }) {
  const steps = [];
  const unresolved = exitsOut(bridged).filter(hop => !hop.crossChain?.dest).length;
  if (unresolved) steps.push(`Resolve the ${plural(unresolved, 'remaining exit', 'remaining exits')} on the bridge explorer and record the destination address.`);
  if (priced?.summary ? priced.summary.unpricedCount > 0 : entries.some(entry => entry.usd == null)) steps.push('Re-run pricing so the unpriced transfers carry a figure, or keep them out of any total.');
  if (deposits.length) steps.push('Confirm the likely deposit addresses with the exchange before treating them as an exit.');
  if (concentration) steps.push(`Two counterparties carry ${concentration.share}% of the observed ${concentration.token} outflow: identify them before drawing a route.`);
  steps.push('Compare the timing of the exits with events on other chains added to the timeline.');
  steps.push('Pin the wallets you can identify, then re-read the verdict: a labelled counterparty changes what the exits mean.');
  return steps;
}