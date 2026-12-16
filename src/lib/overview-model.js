// The Overview's figures, derived from calculations the report already holds:
// the priced totals, the transfer list, the timeline entries and the signals.
// Nothing here fetches, re-prices or re-interprets a stored value.
import { dayKey } from '@/lib/trace-time';
import { tokenName } from '@/lib/trace-model';

const usd = value => (typeof value === 'number' && Number.isFinite(value) ? value : null);

// Token amounts stay in their own unit and are never added across mints.
function addToken(map, entry) {
  if (!entry?.token || !entry?.units) return;
  const current = map.get(entry.token) ?? { decimals: entry.decimals ?? 0, units: 0n };
  current.decimals = Math.max(current.decimals, entry.decimals ?? 0);
  current.units += BigInt(entry.units);
  map.set(entry.token, current);
}

function tokenList(map) {
  return [...map.entries()]
    .sort((a, b) => (a[1].units < b[1].units ? 1 : a[1].units > b[1].units ? -1 : 0))
    .slice(0, 2)
    .map(([mint, value]) => {
      const whole = Number(value.units) / 10 ** value.decimals;
      const shown = whole >= 1000 ? Math.round(whole).toLocaleString('en-US') : Number(whole.toPrecision(4)).toLocaleString('en-US');
      return { mint, symbol: tokenName(mint), amount: shown };
    });
}

export function overviewValue({ totals, summary }) {
  const received = usd(totals?.receivedUsd);
  const sent = usd(totals?.netOutUsd);
  const net = usd(totals?.netDrainedUsd);
  const pricedCount = totals?.pricedCount ?? summary?.pricedCount ?? 0;
  const unpricedCount = totals?.unpricedCount ?? summary?.unpricedCount ?? 0;
  const total = pricedCount + unpricedCount;
  return {
    received,
    sent,
    net,
    exchanges: usd(summary?.toExchangesUsd),
    bridges: usd(summary?.toBridgesUsd),
    churn: usd(totals?.churnUsd),
    pricedCount,
    unpricedCount,
    coverage: total ? Math.round((pricedCount / total) * 100) : null,
    comparable: usd(totals?.grossUsd),
    inCount: totals?.inCount ?? 0,
    outCount: totals?.outCount ?? 0,
  };
}

// Ranked direct counterparties. The comparable total is the priced value of
// every subject transfer, so each share is a share of the same denominator.
export function overviewCounterparties(entries, value, labelFor) {
  const byPeer = new Map();
  for (const entry of entries ?? []) {
    const address = entry.counterparty;
    if (!address) continue;
    const row = byPeer.get(address) ?? { address, inUsd: 0, outUsd: 0, priced: 0, unpriced: 0, count: 0, tokens: new Map(), first: entry.time, last: entry.time };
    row.count += 1;
    row.first = Math.min(row.first, entry.time);
    row.last = Math.max(row.last, entry.time);
    if (typeof entry.usd === 'number') {
      row.priced += 1;
      if (entry.inbound) row.inUsd += entry.usd;
      else row.outUsd += entry.usd;
    } else row.unpriced += 1;
    addToken(row.tokens, entry);
    byPeer.set(address, row);
  }
  const total = value?.comparable ?? [...byPeer.values()].reduce((sum, row) => sum + row.inUsd + row.outUsd, 0);
  return [...byPeer.values()]
    .map(row => {
      const label = labelFor?.(row.address);
      const amount = row.inUsd + row.outUsd;
      return {
        address: row.address,
        label: label?.entity ?? null,
        category: label?.category ?? null,
        direction: row.outUsd >= row.inUsd ? 'out' : 'in',
        inUsd: row.inUsd,
        outUsd: row.outUsd,
        usd: amount,
        priced: row.priced,
        unpriced: row.unpriced,
        count: row.count,
        tokens: tokenList(row.tokens),
        share: total > 0 && amount > 0 ? Math.round((amount / total) * 100) : null,
        span: row.last - row.first,
      };
    })
    .sort((a, b) => b.usd - a.usd || b.count - a.count)
    .slice(0, 6);
}

// Incoming and outgoing activity per day, from the same entries the timeline
// module prints.
export function overviewActivity(entries, zone, limit = 60) {
  const days = new Map();
  for (const entry of entries ?? []) {
    const key = dayKey(entry.time, zone);
    const row = days.get(key) ?? { day: key, inCount: 0, outCount: 0, inUsd: 0, outUsd: 0 };
    if (entry.inbound) { row.inCount += 1; row.inUsd += typeof entry.usd === 'number' ? entry.usd : 0; }
    else { row.outCount += 1; row.outUsd += typeof entry.usd === 'number' ? entry.usd : 0; }
    days.set(key, row);
  }
  return [...days.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-limit);
}

// Only observations the retrieved evidence supports. Each one names the module
// that holds its evidence, so a reader can check it instead of trusting it.
export function overviewSignals({ value, counterparties, gaps, poisoning, deposits, bridged, repeated, concentration, largest, dayCount }) {
  const signals = [];
  const top = counterparties?.[0];
  if (top && top.share !== null && top.share >= 25) {
    signals.push({ id: 'concentration', tone: 'focus', text: `One counterparty accounts for ${top.share}% of the priced value this wallet moved.`, module: 'counterparties', address: top.address });
  }
  if (repeated) {
    signals.push({ id: 'repeated', tone: 'focus', text: `${repeated} counterpart${repeated === 1 ? 'y appears' : 'ies appear'} in more than one transfer.`, module: 'counterparties' });
  }
  if (concentration) {
    signals.push({ id: 'token', tone: 'focus', text: `Two counterparties carry ${concentration.share}% of the observed ${concentration.token} outflow.`, module: 'value' });
  }
  const unresolved = (bridged ?? []).filter(hop => hop.enrichment !== 'resolved' && hop.enrichment !== 'likely').length;
  if (bridged?.length) {
    signals.push({ id: 'bridges', tone: 'focus', text: `${bridged.length} bridge transfer${bridged.length === 1 ? '' : 's'} detected; ${unresolved} destination${unresolved === 1 ? ' is' : 's are'} unresolved.`, module: 'bridges' });
  }
  if (value?.exchanges) {
    signals.push({ id: 'exchange', tone: 'focus', text: `Priced transfers into exchange addresses total ${money(value.exchanges)}.`, module: 'value' });
  }
  const quick = (gaps ?? []).filter(gap => gap.seconds <= 3600).length;
  if (quick) {
    signals.push({ id: 'rapid', tone: 'note', text: `${quick} gap${quick === 1 ? '' : 's'} of an hour or less separate a funding transfer from an exit.`, module: 'timeline' });
  }
  if (deposits?.length) {
    signals.push({ id: 'deposit', tone: 'focus', text: `${deposits.length} probable exchange deposit address${deposits.length === 1 ? '' : 'es'} identified from forwarding behaviour.`, module: 'signals' });
  }
  if (poisoning) {
    signals.push({ id: 'excluded', tone: 'muted', text: `${poisoning} lookalike dust transfer${poisoning === 1 ? ' is' : 's are'} excluded from every figure above.`, module: 'signals' });
  }
  const unknown = [];
  if (value?.unpricedCount) unknown.push(`${value.unpricedCount} transfer${value.unpricedCount === 1 ? ' has' : 's have'} no price point for their time and are left out of the dollar figures.`);
  if (unresolved) unknown.push('A bridge initiation does not establish arrival on the destination chain.');
  if (!dayCount) unknown.push('No dated transfer was retrieved, so nothing can be said about timing.');
  return { signals: signals.slice(0, 6), unknown };
}

function money(value) {
  const digits = Math.abs(value) >= 1000 ? 0 : 2;
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: digits })}`;
}

// Three or four sentences, each built from a figure above. No introduction and
// no claim beyond the retrieved pages.
export function overviewSentences({ value, counterparties, metrics, pages, largest, unknown }) {
  const lines = [];
  const peers = counterparties?.length ?? 0;
  if (metrics?.subjectTransactions) {
    lines.push(`${metrics.subjectTransactions} transaction${metrics.subjectTransactions === 1 ? '' : 's'} across ${pages} retrieved page${pages === 1 ? '' : 's'} involve this wallet and ${peers} direct counterpart${peers === 1 ? 'y' : 'ies'}.`);
  }
  if (value?.received !== null && value?.sent !== null) {
    lines.push(`Priced transfers received ${money(value.received)} and sent ${money(value.sent)}, a net ${value.net >= 0 ? 'outflow' : 'inflow'} of ${money(Math.abs(value.net))} at the time each transfer moved.`);
  }
  if (largest?.usd) {
    lines.push(`The largest priced transfer was ${money(largest.usd)} ${largest.inbound ? 'in' : 'out'} ${largest.inbound ? 'from' : 'to'} ${largest.label ?? short(largest.counterparty)}.`);
  } else if (largest) {
    lines.push(`The largest transfer moved ${largest.token} ${largest.inbound ? 'in' : 'out'} ${largest.inbound ? 'from' : 'to'} ${largest.label ?? short(largest.counterparty)}.`);
  }
  if (unknown?.length) lines.push(unknown[0]);
  return lines.slice(0, 4);
}

const short = address => (address && address.length > 16 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address ?? '');
export { money };