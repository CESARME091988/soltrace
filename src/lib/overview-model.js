// The Overview's figures, derived from calculations the report already holds:
// the priced totals, the transfer list, the timeline entries and the signals.
// Nothing here fetches, re-prices or re-interprets a stored value.
//
// Two valuation bases exist and are never mixed inside one figure:
//   historical  the price point stored for each transfer when pricing ran
//   estimate    the current SOL price and the $1 stablecoin assumption
// A percentage is only ever computed inside one basis, over the same transfers
// in its numerator and its denominator, and it states how many transfers that
// population holds.
import { dayKey } from '@/lib/trace-time';
import { tokenName } from '@/lib/trace-model';

const usd = value => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const round2 = value => Math.round(value * 100) / 100;

// ── token amounts ──────────────────────────────────────────
// A base unit is an integer. Anything else is not an amount, and a missing
// precision is not zero: such a leg is still counted, and left out of the total.
function baseUnits(value) {
  if (typeof value === 'bigint') return value >= 0n ? value : null;
  if (typeof value === 'string' && /^\d+$/.test(value)) return BigInt(value);
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return BigInt(value);
  return null;
}

function precision(value) {
  const digits = Number(value);
  return Number.isInteger(digits) && digits >= 0 && digits <= 18 ? digits : null;
}

// Same mint only, scaled to one precision before adding, so 6- and 9-decimal
// representations of one token never add as if they were the same unit.
function addToken(map, entry) {
  if (!entry?.token) return;
  const units = baseUnits(entry.units);
  const decimals = precision(entry.decimals);
  const row = map.get(entry.token) ?? { decimals: null, units: 0n, count: 0, pricedUsd: 0, priced: 0, unpriced: 0, unusable: 0 };
  row.count += 1;
  if (typeof entry.usd === 'number') { row.priced += 1; row.pricedUsd += entry.usd; } else row.unpriced += 1;
  if (units === null || decimals === null) row.unusable += 1;
  else if (row.decimals === null) { row.decimals = decimals; row.units = units; }
  else if (decimals > row.decimals) {
    row.units = row.units * 10n ** BigInt(decimals - row.decimals) + units;
    row.decimals = decimals;
  } else row.units += units * 10n ** BigInt(row.decimals - decimals);
  map.set(entry.token, row);
}

// Digits are formatted as strings, so a 20-digit amount keeps every digit it has.
function amountText(units, decimals) {
  const digits = units.toString().padStart(decimals + 1, '0');
  const wholeRaw = digits.slice(0, digits.length - decimals);
  const whole = wholeRaw.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = decimals ? digits.slice(-decimals).replace(/0+$/, '') : '';
  if (!fraction) return whole;
  const kept = (wholeRaw === '0' || /^0+$/.test(wholeRaw) ? fraction.slice(0, 6) : fraction.slice(0, 4)).replace(/0+$/, '');
  return kept ? `${whole}.${kept}` : whole;
}

// Two tokens per counterparty, ordered by the value they carried, never by their
// raw integer size: a 9-decimal token and a 6-decimal token are not comparable.
function tokenList(map) {
  return [...map.entries()]
    .sort((a, b) => b[1].pricedUsd - a[1].pricedUsd || b[1].count - a[1].count)
    .slice(0, 2)
    .map(([mint, row]) => ({
      mint,
      symbol: tokenName(mint),
      amount: row.decimals === null ? null : amountText(row.units, row.decimals),
      note: row.decimals === null ? 'precision unavailable' : null,
      pricedUsd: round2(row.pricedUsd),
      unpriced: row.unpriced,
      unusable: row.unusable,
    }));
}

// ── value movement ─────────────────────────────────────────
export function overviewValue({ totals, summary }) {
  const received = usd(totals?.receivedUsd);
  const sent = usd(totals?.netOutUsd);
  const net = usd(totals?.netDrainedUsd);
  const pricedCount = totals?.pricedCount ?? summary?.pricedCount ?? 0;
  const unpricedCount = totals?.unpricedCount ?? summary?.unpricedCount ?? 0;
  const total = pricedCount + unpricedCount;
  // The denominator of a counterparty share: priced, churn-free value the
  // subject itself moved. Every share below is a share of exactly this.
  const comparable = received !== null && sent !== null ? round2(received + sent) : usd(summary?.totalUsd);
  return {
    received,
    sent,
    net,
    exchanges: usd(totals?.exitedExchangesUsd) ?? usd(summary?.toExchangesUsd),
    bridges: usd(totals?.exitedBridgesUsd) ?? usd(summary?.toBridgesUsd),
    churn: usd(totals?.churnUsd),
    gross: usd(totals?.grossUsd ?? summary?.totalUsd),
    netMoved: usd(totals?.netMovedUsd),
    exited: usd(totals?.exitedUsd),
    movedOut: usd(totals?.movedOutUsd),
    movedIn: usd(totals?.movedInUsd),
    pricedCount,
    unpricedCount,
    coverage: total ? Math.round((pricedCount / total) * 100) : null,
    comparable,
    inCount: totals?.inCount ?? 0,
    outCount: totals?.outCount ?? 0,
    basis: totals ? 'historical' : summary ? 'stored summary' : 'none',
  };
}

// ── counterparties ────────────────────────────────────────
// Direction comes from who sent to whom, never from a dollar figure, so an
// unpriced transfer keeps its real direction. A dollar direction is only named
// when both sides of that counterparty carry comparable priced transfers.
function directionOf(row) {
  if (row.inCount && row.outCount) return 'both';
  if (row.outCount) return 'out';
  if (row.inCount) return 'in';
  return 'unknown';
}

// Ranked counterparties over one transfer population and one valuation basis.
// `priced` is the priced engine's own per-address summary; when it is present it
// is the only source of dollar figures, and its totals are the denominator.
export function counterpartyRanking({ entries = [], labelFor, priced = null } = {}) {
  const historical = new Map((priced ?? []).map(entry => [entry.address, entry]));
  const byPeer = new Map();
  for (const entry of entries ?? []) {
    const address = entry.counterparty;
    if (!address) continue;
    const row = byPeer.get(address) ?? {
      address, inCount: 0, outCount: 0, pricedIn: 0, pricedOut: 0, estIn: 0, estOut: 0,
      count: 0, unpriced: 0, tokens: new Map(), first: entry.time, last: entry.time,
    };
    row.count += 1;
    if (entry.inbound) row.inCount += 1; else row.outCount += 1;
    if (typeof entry.usd === 'number') {
      if (entry.inbound) { row.pricedIn += 1; row.estIn += entry.usd; } else { row.pricedOut += 1; row.estOut += entry.usd; }
    } else row.unpriced += 1;
    if (entry.time != null) {
      row.first = Math.min(row.first ?? entry.time, entry.time);
      row.last = Math.max(row.last ?? entry.time, entry.time);
    }
    addToken(row.tokens, entry);
    byPeer.set(address, row);
  }

  const historicalBasis = priced !== null;
  const estimateBasis = !historicalBasis && [...byPeer.values()].some(row => row.pricedIn || row.pricedOut);
  const basis = historicalBasis ? 'historical' : estimateBasis ? 'estimate' : 'none';

  const rows = [...byPeer.values()].map(row => {
    const known = historical.get(row.address) ?? null;
    const inUsd = historicalBasis ? (known ? round2(known.inUsd) : 0) : estimateBasis ? round2(row.estIn) : 0;
    const outUsd = historicalBasis ? (known ? round2(known.outUsd) : 0) : estimateBasis ? round2(row.estOut) : 0;
    const pricedIn = historicalBasis ? (known?.pricedIn ?? 0) : row.pricedIn;
    const pricedOut = historicalBasis ? (known?.pricedOut ?? 0) : row.pricedOut;
    const unpriced = historicalBasis ? (known ? known.unpricedIn + known.unpricedOut : row.unpriced) : row.unpriced;
    const amount = round2(inUsd + outUsd);
    const bothSidesPriced = pricedIn > 0 && pricedOut > 0;
    const label = labelFor?.(row.address);
    return {
      address: row.address,
      label: label?.entity ?? null,
      category: label?.category ?? null,
      // What the evidence shows the wallet doing.
      direction: directionOf(row),
      // What the priced value shows, and only when both sides can be compared.
      dominant: bothSidesPriced ? (outUsd > inUsd ? 'out' : outUsd < inUsd ? 'in' : null) : null,
      dominantBasis: bothSidesPriced ? 'priced' : null,
      inUsd,
      outUsd,
      usd: amount,
      hasPriced: pricedIn + pricedOut > 0,
      inCount: row.inCount,
      outCount: row.outCount,
      count: row.count,
      priced: pricedIn + pricedOut,
      unpriced,
      tokens: tokenList(row.tokens),
      basis,
      span: (row.last ?? 0) - (row.first ?? 0),
      share: null,
    };
  });

  // Numerator and denominator are the same rows, so a share can never exceed the
  // population it is quoted against.
  const denominator = round2(rows.reduce((sum, row) => sum + row.usd, 0));
  const pricedLegs = rows.reduce((sum, row) => sum + row.priced, 0);
  const unpricedLegs = rows.reduce((sum, row) => sum + row.unpriced, 0);
  for (const row of rows) {
    row.share = denominator > 0 && row.usd > 0 ? Math.round((row.usd / denominator) * 100) : null;
  }
  rows.sort((a, b) => b.usd - a.usd || b.count - a.count);
  return {
    rows: rows.slice(0, 6),
    scope: {
      basis,
      denominator,
      priced: pricedLegs,
      unpriced: unpricedLegs,
      peers: rows.length,
      coverage: pricedLegs + unpricedLegs ? Math.round((pricedLegs / (pricedLegs + unpricedLegs)) * 100) : null,
    },
  };
}

export function overviewCounterparties(entries, value, labelFor, priced = null) {
  return counterpartyRanking({ entries, labelFor, priced }).rows;
}

// ── activity ──────────────────────────────────────────────
// Incoming and outgoing activity per day, from the same entries the timeline
// module prints. Counts are the evidence; the dollar columns are only ever used
// inside one basis, and the chart draws counts.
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

// ── signals ───────────────────────────────────────────────
// Only observations the retrieved evidence supports. Each one names the module
// that holds its evidence, so a reader can check it instead of trusting it.
export function overviewSignals({ value, counterparties, scope, gaps, poisoning, deposits, bridged, repeated, concentration, largest, dayCount }) {
  const signals = [];
  const top = counterparties?.[0];
  if (top && top.share !== null && top.share >= 25) {
    const basis = scope?.basis === 'historical' ? 'historically priced' : 'estimated';
    const covered = scope?.unpriced
      ? ` (${scope.priced} of ${scope.priced + scope.unpriced} transfers priced)`
      : '';
    signals.push({ id: 'concentration', tone: 'focus', text: `One counterparty accounts for ${top.share}% of the ${basis} value this wallet moved${covered}.`, module: 'counterparties', address: top.address });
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
  if (scope?.basis === 'estimate') unknown.push('No pricing run has been stored for this investigation, so the percentages use current price estimates rather than historical values.');
  if (scope?.basis === 'none' && (counterparties?.length ?? 0) > 0) unknown.push('No transfer could be valued, so no percentage is claimed.');
  if (unresolved) unknown.push('A bridge initiation does not establish arrival on the destination chain.');
  if (!dayCount) unknown.push('No dated transfer was retrieved, so nothing can be said about timing.');
  return { signals: signals.slice(0, 6), unknown };
}

function money(value) {
  const digits = Math.abs(value) >= 1000 ? 0 : 2;
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: digits })}`;
}

// ── brief ─────────────────────────────────────────────────
// Three or four sentences, each built from a figure above. No introduction and
// no claim beyond the retrieved pages.
export function overviewSentences({ value, counterparties, metrics, pages, largest, unknown }) {
  const lines = [];
  const peers = counterparties?.length ?? 0;
  if (metrics?.subjectTransactions) {
    lines.push(`${metrics.subjectTransactions} transaction${metrics.subjectTransactions === 1 ? '' : 's'} across ${pages} retrieved page${pages === 1 ? '' : 's'} involve this wallet and ${peers} direct counterpart${peers === 1 ? 'y' : 'ies'}.`);
  }
  if (value?.received !== null && value?.sent !== null) {
    lines.push(`Priced transfers received ${money(value.received)} and sent ${money(value.sent)}, a net ${value.net >= 0 ? 'outflow' : 'inflow'} of ${money(Math.abs(value.net))} at the time each transfer moved, with flash-loan round trips excluded.`);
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