// Shared analytics over priced transfers: dedupe, round trips, subject totals,
// time buckets, token mix, destinations and top wallets.
// Pure functions, no I/O — the server and the UI read the same numbers.

const CHURN_SECONDS = 60;
const BUCKET_TARGET = 160;
const BUCKET_STEPS = [300, 900, 3600, 21600, 86400];

export const usdOf = row => (row.confidence === 'unpriced' ? 0 : Number(row.value_usd) || 0);
export const isPriced = row => row.confidence !== 'unpriced';

const amountKey = row => Number(row.amount).toPrecision(12);
// hop_index is the transfer's instruction position inside its transaction, so two
// identical amounts moved by different instructions of one transaction are two
// separate transfers, not one.
const dedupeKey = row => [row.signature, row.hop_index ?? 0, row.mint, amountKey(row), row.from_address, row.to_address].join('|');

export const transferKey = row => dedupeKey(row);

const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

// A bridge or a labeled exchange is where value exits, so a leg that lands
// there is never churn, whatever else happened in its transaction.
export const exitFinder = (labelFor, bridgeNameFor) => address => {
  if (!address) return false;
  if (bridgeNameFor?.(address)) return true;
  const label = labelFor?.(address);
  return label?.category === 'bridge' || label?.category === 'cex_hot' || label?.category === 'cex_deposit';
};

// One row per (signature, mint, amount, from, to), with the subject direction.
//
// Churn is a leg and its return of the same token and amount: the same
// transaction (a flash loan borrowed and repaid, or a cycle through a pool), or
// the same counterparty within 60 seconds. Churn is the same funds cycling
// through the wallet, not value that moved.
export function prepareRows(rows, wallet, exitOf = () => false) {
  const seen = new Map();
  for (const row of rows) {
    const key = dedupeKey(row);
    if (seen.has(key)) continue;
    seen.set(key, {
      ...row,
      direction: row.from_address === wallet ? 'out' : row.to_address === wallet ? 'in' : 'peer',
    });
  }
  const unique = [...seen.entries()];
  const groups = new Map();
  for (const [key, row] of unique) {
    if (row.direction === 'peer') continue;
    const groupKey = `${row.mint}|${amountKey(row)}`;
    const list = groups.get(groupKey);
    if (list) list.push([key, row]);
    else groups.set(groupKey, [[key, row]]);
  }
  const churn = new Set();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const outs = list.filter(([, row]) => row.direction === 'out' && !exitOf(row.to_address));
    const ins = list.filter(([, row]) => row.direction === 'in' && !exitOf(row.from_address));
    if (!outs.length || !ins.length) continue;
    for (const [outKey, out] of outs) {
      for (const [inKey, back] of ins) {
        const sameTx = out.signature === back.signature;
        const close = Math.abs((out.block_time ?? 0) - (back.block_time ?? 0)) <= CHURN_SECONDS;
        const samePeer = !!out.to_address && out.to_address === back.from_address;
        if (!sameTx && !(close && samePeer)) continue;
        churn.add(outKey);
        churn.add(inKey);
      }
    }
  }
  const list = unique.map(([, row]) => row);
  return { rows: list, churn, churnInfo: churnInfo(list, churn) };
}

// The churn badge: how many transactions cycled, how much value cycled through
// them, and how long the burst lasted.
export function churnInfo(rows, churn) {
  const signatures = new Set();
  const times = [];
  let outUsd = 0;
  let inUsd = 0;
  let legs = 0;
  for (const row of rows) {
    if (!churn.has(dedupeKey(row))) continue;
    legs += 1;
    if (row.signature) signatures.add(row.signature);
    if (row.block_time) times.push(row.block_time);
    if (!isPriced(row)) continue;
    if (row.direction === 'out') outUsd += usdOf(row);
    else if (row.direction === 'in') inUsd += usdOf(row);
  }
  const first = times.length ? Math.min(...times) : 0;
  const last = times.length ? Math.max(...times) : 0;
  return {
    legs,
    txCount: signatures.size,
    // What left and came back, so the two legs are not counted twice.
    usd: round(outUsd || inUsd),
    outUsd: round(outUsd),
    inUsd: round(inUsd),
    first,
    last,
    seconds: last > first ? last - first : 0,
  };
}

export function totalsOf(rows, churn) {
  let netOutUsd = 0;
  let receivedUsd = 0;
  let movedOutUsd = 0;
  let movedInUsd = 0;
  let grossUsd = 0;
  let churnUsd = 0;
  let pricedCount = 0;
  let unpricedCount = 0;
  let outCount = 0;
  let inCount = 0;
  let churnCount = 0;
  for (const row of rows) {
    const priced = isPriced(row);
    const usd = usdOf(row);
    const isChurn = churn.has(dedupeKey(row));
    if (priced) { pricedCount += 1; grossUsd += usd; } else unpricedCount += 1;
    if (isChurn) { churnCount += 1; churnUsd += usd; }
    if (!priced) continue;
    // Everything the wallet moved, churn included.
    if (row.direction === 'out') movedOutUsd += usd;
    else if (row.direction === 'in') movedInUsd += usd;
    if (isChurn) continue;
    if (row.direction === 'out') { outCount += 1; netOutUsd += usd; }
    if (row.direction === 'in') { inCount += 1; receivedUsd += usd; }
  }
  return {
    netOutUsd: round(netOutUsd),
    receivedUsd: round(receivedUsd),
    netDrainedUsd: round(netOutUsd - receivedUsd),
    // The headline "value moved" figure: churn is in it, so it can never be
    // mistaken for what the wallet lost.
    netMovedUsd: round(movedOutUsd - movedInUsd),
    movedOutUsd: round(movedOutUsd),
    movedInUsd: round(movedInUsd),
    grossUsd: round(grossUsd),
    churnUsd: round(churnUsd),
    churnCount,
    pricedCount,
    unpricedCount,
    outCount,
    inCount,
    transferCount: rows.length,
  };
}

function bucketize(flows, times) {
  if (!times.length) return { seconds: BUCKET_STEPS[0], points: [] };
  const min = Math.min(...times);
  const max = Math.max(...times);
  const span = Math.max(1, max - min);
  const seconds = BUCKET_STEPS.find(step => span / step <= BUCKET_TARGET) ?? BUCKET_STEPS[BUCKET_STEPS.length - 1];
  const start = Math.floor(min / seconds) * seconds;
  const count = Math.floor((max - start) / seconds) + 1;
  const points = Array.from({ length: count }, (_, index) => ({
    t: start + index * seconds, in: 0, out: 0, bridge: 0, top: '', topUsd: 0,
  }));
  const tokens = points.map(() => new Map());
  for (const flow of flows) {
    const index = Math.floor((flow.t - start) / seconds);
    const point = points[index];
    if (!point) continue;
    if (flow.direction === 'out') point.out += flow.usd;
    else if (flow.direction === 'in') point.in += flow.usd;
    if (flow.bridge && flow.direction === 'out') point.bridge += flow.usd;
    const perToken = tokens[index];
    perToken.set(flow.symbol, (perToken.get(flow.symbol) ?? 0) + flow.usd);
  }
  for (const [index, perToken] of tokens.entries()) {
    for (const [symbol, usd] of perToken) {
      if (usd > points[index].topUsd) { points[index].top = symbol; points[index].topUsd = usd; }
    }
  }
  return {
    seconds,
    points: points.map(point => ({ t: point.t, in: round(point.in), out: round(point.out), bridge: round(point.bridge), top: point.top })),
  };
}

function sparkline(points, read, cumulative = true) {
  if (!points.length) return [];
  const series = [];
  let running = 0;
  for (const point of points) {
    const value = read(point);
    running += value;
    series.push(cumulative ? running : value);
  }
  const step = Math.max(1, Math.ceil(series.length / 40));
  const sampled = series.filter((_, index) => index % step === 0);
  const max = Math.max(...sampled, 1);
  return sampled.map(value => round(value / max, 3));
}

function destinationGroup(address, labelFor, bridgeNameFor) {
  const bridge = bridgeNameFor(address);
  if (bridge) return { id: `bridge:${bridge}`, label: bridge, kind: 'bridge' };
  const label = labelFor(address);
  if (!label) return null;
  if (label.category === 'bridge') return { id: `bridge:${label.entity}`, label: label.entity || 'Bridge', kind: 'bridge' };
  if (label.category === 'cex_hot' || label.category === 'cex_deposit') {
    return { id: `cex:${label.entity || 'cex'}`, label: label.entity || 'CEX', kind: 'cex' };
  }
  return null;
}

// Where the subject's value finally stopped: the value that actually exited.
// Funds are followed hop by hop in time order, oldest units first (FIFO per
// token), so value that arrives and is forwarded again is never counted twice.
// A trail ends at a bridge or a labeled CEX; a wallet counts only when no later
// outbound transfer carried the value on, and value that comes back to the
// subject stops nothing. Churn is always removed, whatever the view shows. The
// total is capped at what the subject actually drained.
export function traceToFinal(rows, churn, wallet, labelFor, bridgeNameFor) {
  const ordered = rows
    .filter(row => !churn.has(dedupeKey(row)))
    .slice()
    .sort((a, b) => (a.block_time ?? 0) - (b.block_time ?? 0)
      || String(a.signature).localeCompare(String(b.signature))
      || (a.hop_index ?? 0) - (b.hop_index ?? 0));

  // The last outbound transfer of every wallet. A lot that arrived before it was
  // carried on, so that wallet is an intermediary rather than a resting place.
  const lastOutbound = new Map();
  for (const row of ordered) {
    const from = row.from_address;
    if (!from) continue;
    const time = row.block_time ?? 0;
    if (time > (lastOutbound.get(from) ?? 0)) lastOutbound.set(from, time);
  }

  const queues = new Map();
  const push = (address, mint, units, usd, time) => {
    if (!(units > 0) || !address || address === wallet) return;
    const key = `${address}|${mint}`;
    const lot = { units, usd, t: time };
    const list = queues.get(key);
    if (list) list.push(lot); else queues.set(key, [lot]);
  };
  // Takes `units` of the address's token oldest first and returns the USD they carried.
  const take = (address, mint, units) => {
    const list = queues.get(`${address}|${mint}`);
    if (!list?.length) return 0;
    let left = units;
    let usd = 0;
    while (left > 0 && list.length) {
      const lot = list[0];
      if (lot.units <= left) {
        usd += lot.usd;
        left -= lot.units;
        list.shift();
      } else {
        const share = left / lot.units;
        usd += lot.usd * share;
        lot.units -= left;
        lot.usd -= lot.usd * share;
        left = 0;
      }
    }
    return usd;
  };

  let bridgesUsd = 0;
  let exchangesUsd = 0;
  let bridgeCount = 0;
  let exchangeCount = 0;
  for (const row of ordered) {
    const units = Number(row.amount) || 0;
    if (!(units > 0)) continue;
    const time = row.block_time ?? 0;
    const terminal = destinationGroup(row.to_address, labelFor, bridgeNameFor);
    const fromSubject = row.from_address === wallet;
    // Value returned to the subject is back where it started, not final: the
    // lot it carried is spent, but nothing stopped anywhere.
    if (row.to_address === wallet) {
      if (!fromSubject) take(row.from_address, row.mint, units);
      continue;
    }
    const usd = fromSubject ? usdOf(row) : take(row.from_address, row.mint, units);
    if (!(usd > 0)) continue;
    if (terminal?.kind === 'bridge') { bridgesUsd += usd; bridgeCount += 1; }
    else if (terminal?.kind === 'cex') { exchangesUsd += usd; exchangeCount += 1; }
    else push(row.to_address, row.mint, units, usd, time);
  }

  let walletsUsd = 0;
  for (const [key, list] of queues) {
    const address = key.slice(0, key.lastIndexOf('|'));
    const last = lastOutbound.get(address) ?? 0;
    for (const lot of list) if (!(last > lot.t)) walletsUsd += lot.usd;
  }

  let total = bridgesUsd + exchangesUsd + walletsUsd;
  let drained = 0;
  for (const row of ordered) {
    if (!isPriced(row)) continue;
    if (row.direction === 'out') drained += usdOf(row);
    else if (row.direction === 'in') drained -= usdOf(row);
  }
  drained = Math.max(0, drained);
  // A bridge or exchange deposit is an observed transfer, so the cap falls on
  // the final-wallet residual, which is the figure that can double count. The
  // exit figures therefore stay exact while the total stays honest.
  const terminal = bridgesUsd + exchangesUsd;
  if (terminal > drained && terminal > 0) {
    const factor = drained / terminal;
    bridgesUsd *= factor;
    exchangesUsd *= factor;
    walletsUsd = 0;
  } else if (terminal + walletsUsd > drained) {
    walletsUsd = Math.max(0, drained - terminal);
  }
  total = bridgesUsd + exchangesUsd + walletsUsd;
  return {
    usd: round(total),
    bridgesUsd: round(bridgesUsd),
    exchangesUsd: round(exchangesUsd),
    walletsUsd: round(walletsUsd),
    bridgeCount,
    exchangeCount,
  };
}

export function buildValueAnalytics({
  rows, wallet, labelFor = () => null, bridgeNameFor = () => null, includeChurn = false,
}) {
  const { rows: unique, churn, churnInfo: churnStats } = prepareRows(rows, wallet, exitFinder(labelFor, bridgeNameFor));
  const totals = totalsOf(unique, churn);
  const final = traceToFinal(unique, churn, wallet, labelFor, bridgeNameFor);
  // "Actually exited" is always churn-free, whatever the view is showing.
  totals.exitedUsd = final.usd;
  totals.exitedBridgesUsd = final.bridgesUsd;
  totals.exitedExchangesUsd = final.exchangesUsd;
  totals.exitedWalletsUsd = final.walletsUsd;
  totals.exitedBridgeCount = final.bridgeCount;
  totals.exitedExchangeCount = final.exchangeCount;
  totals.finalUsd = final.usd;
  totals.finalBridgesUsd = final.bridgesUsd;
  totals.finalExchangesUsd = final.exchangesUsd;
  totals.finalWalletsUsd = final.walletsUsd;
  const tokens = new Map();
  const wallets = new Map();
  const groups = new Map();
  const flows = [];
  const times = [];
  let largest = null;
  let bridgesUsd = 0;
  let exchangesUsd = 0;
  let bridgeCount = 0;

  for (const row of unique) {
    if (!isPriced(row)) continue;
    const usd = usdOf(row);
    const isChurn = churn.has(dedupeKey(row));
    const symbol = row.symbol || `${String(row.mint ?? '').slice(0, 4)}…`;
    times.push(row.block_time ?? 0);
    // Churn is a leg and its return, not value that moved: unless the reader
    // asked to see it, it stays out of the token mix, the destinations, the top
    // wallets and the chart.
    if (isChurn && !includeChurn) continue;
    // A transfer between two counterparties is context for the trace, not value
    // the subject moved; it stays in the gross flow only.
    if (row.direction === 'peer') continue;

    const token = tokens.get(symbol) ?? { symbol, name: row.token_name || '', usd: 0, count: 0 };
    if (!token.name && row.token_name) token.name = row.token_name;
    token.usd += usd;
    token.count += 1;
    tokens.set(symbol, token);

    const peer = row.direction === 'out' ? row.to_address : row.direction === 'in' ? row.from_address : null;
    if (peer) {
      const entry = wallets.get(peer) ?? { address: peer, outUsd: 0, inUsd: 0, count: 0 };
      if (row.direction === 'out') entry.outUsd += usd; else entry.inUsd += usd;
      entry.count += 1;
      wallets.set(peer, entry);
    }
    if (!largest || usd > largest.usd) {
      largest = {
        usd: round(usd), symbol, time: row.block_time ?? 0,
        address: row.direction === 'out' ? row.to_address : row.from_address,
        direction: row.direction, signature: row.signature,
      };
    }
    if (row.direction !== 'out') {
      flows.push({ t: row.block_time ?? 0, direction: row.direction, usd, symbol, bridge: false });
      continue;
    }
    const group = peer ? destinationGroup(peer, labelFor, bridgeNameFor) : null;
    if (group?.kind === 'bridge') { bridgesUsd += usd; bridgeCount += 1; }
    if (group?.kind === 'cex') exchangesUsd += usd;
    if (group) {
      const entry = groups.get(group.id) ?? { ...group, usd: 0, count: 0, addresses: [] };
      entry.usd += usd;
      entry.count += 1;
      if (entry.addresses.length < 60) entry.addresses.push(peer);
      groups.set(group.id, entry);
    }
    flows.push({ t: row.block_time ?? 0, direction: 'out', usd, symbol, bridge: group?.kind === 'bridge' });
  }

  // Destinations: labeled groups first, then the five largest plain wallets,
  // and everything else folded into Other.
  const labeled = [...groups.values()].sort((a, b) => b.usd - a.usd);
  const plain = [...wallets.values()]
    .filter(entry => entry.outUsd > 0 && !destinationGroup(entry.address, labelFor, bridgeNameFor))
    .sort((a, b) => b.outUsd - a.outUsd);
  const top = plain.slice(0, 5).map(entry => {
    const label = labelFor(entry.address);
    return {
      id: `wallet:${entry.address}`,
      label: label?.entity || shortAddress(entry.address),
      kind: 'wallet',
      usd: entry.outUsd,
      count: entry.count,
      addresses: [entry.address],
    };
  });
  const rest = plain.slice(5);
  const destinations = [...labeled, ...top];
  if (rest.length) {
    destinations.push({
      id: 'other',
      label: 'Other',
      kind: 'other',
      usd: rest.reduce((sum, entry) => sum + entry.outUsd, 0),
      count: rest.reduce((sum, entry) => sum + entry.count, 0),
      addresses: rest.slice(0, 60).map(entry => entry.address),
    });
  }

  const buckets = bucketize(flows, times);
  const sparklines = {
    netOut: sparkline(buckets.points, point => point.out),
    received: sparkline(buckets.points, point => point.in),
    bridges: sparkline(buckets.points, point => point.bridge),
    largest: sparkline(buckets.points, point => Math.max(point.out, point.in), false),
  };

  return {
    totals,
    churn: churnStats,
    largest,
    bridgesUsd: round(bridgesUsd),
    exchangesUsd: round(exchangesUsd),
    bridgeCount,
    buckets,
    tokens: [...tokens.values()].sort((a, b) => b.usd - a.usd).map(token => ({ ...token, usd: round(token.usd) })),
    topWallets: [...wallets.values()]
      .sort((a, b) => (b.outUsd + b.inUsd) - (a.outUsd + a.inUsd))
      .slice(0, 5)
      .map(entry => ({
        address: entry.address,
        label: labelFor(entry.address)?.entity ?? '',
        category: labelFor(entry.address)?.category ?? '',
        outUsd: round(entry.outUsd),
        inUsd: round(entry.inUsd),
        count: entry.count,
      })),
    destinations: destinations.map(group => ({ ...group, usd: round(group.usd) })),
    sparklines,
  };
}

// "12 s", "4 min", "1 h 20 min": how long a churn burst lasted.
export function durationText(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return `${total} s`;
  const minutes = Math.round(total / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function shortAddress(address) {
  const text = String(address ?? '');
  return text.length > 12 ? `${text.slice(0, 4)}…${text.slice(-4)}` : text;
}

// Never claim a complete price set unless it is complete.
export function pricingStatus(priced, unpriced) {
  if (!unpriced) return 'All transfers priced';
  return `${priced} of ${priced + unpriced} priced · ${unpriced} unpriced (tiny, no market data)`;
}