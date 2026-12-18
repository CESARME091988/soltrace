import { transferLocator } from '@/lib/transfer-identity';

export const minuteOf = seconds => Math.floor(seconds / 60) * 60;
export const afterReplay = (time, cursor) => cursor != null && Number.isFinite(time) && time > cursor;
const moved = rows => rows.reduce((sum, row) => sum + (row.usd ?? 0), 0);

export function replayEventsFor({ nodes, rows, memos, exits, root }) {
  const first = nodes.find(node => node.id === 'subject')?.rows.reduce((best, row) =>
    row.inbound && row.time > 0 && (!best || row.time < best.time) ? row : best, null);
  return [
    ...(first ? [{ key: `fund-${first.key}`, time: first.time, kind: 'funding', label: 'First funding' }] : []),
    ...rows.filter(row => row.type === 'SWAP' && !row.failed && (row.bySubject || row.transfers?.some(leg => leg.a === root || leg.b === root)))
      .map(row => ({ key: `swap-${row.sig}`, time: row.time, kind: 'swap', label: 'Swap' })),
    ...exits.map(hop => ({ key: `bridge-${hop.key}`, time: hop.time, kind: 'bridge', label: `Bridge exit · ${hop.bridgeName ?? hop.bridge?.name ?? 'Bridge'}` })),
    ...memos.filter(memo => memo.bySubject).map(memo => ({ key: `memo-${memo.signature}`, time: memo.time, kind: 'memo', label: 'Subject memo', text: memo.memo })),
  ];
}

export function buildReplay(model, events = []) {
  const rows = model.nodes.find(node => node.id === 'subject')?.rows ?? [];
  const observed = model.nodes.flatMap(node => node.rows).filter(row => row.time > 0);
  const timedEvents = events.filter(event => event.time > 0).sort((a, b) => a.time - b.time);
  const times = new Set([...observed.map(row => row.time), ...timedEvents.map(event => event.time)]);
  const stops = [...times].sort((a, b) => a - b);
  if (stops.length) stops.unshift(stops[0] - 1);
  const buckets = new Map();
  stops.slice(1).forEach((time, i) => {
    const minute = minuteOf(time);
    const bucket = buckets.get(minute) ?? { minute, index: i + 1, count: 0, usd: 0, rows: [], events: [], routes: {} };
    bucket.count++;
    bucket.index = i + 1;
    buckets.set(minute, bucket);
  });
  for (const row of rows) {
    const bucket = buckets.get(minuteOf(row.time));
    if (!bucket) continue;
    bucket.rows.push(row);
    if (row.usd == null) continue;
    const route = model.routes[row.key] ?? (row.inbound ? 'Funding' : 'Wallets');
    bucket.usd += row.usd;
    bucket.routes[route] = (bucket.routes[route] ?? 0) + row.usd;
  }
  for (const event of timedEvents) buckets.get(minuteOf(event.time))?.events.push(event);
  return { stops, buckets: [...buckets.values()], events: timedEvents, rows, exits: events.filter(event => event.kind === 'bridge') };
}

export function replayFlow(model, cursor, highlightMinute) {
  const matches = rows => highlightMinute != null && rows.some(row => row.time > 0 && minuteOf(row.time) === highlightMinute);
  const scope = item => {
    if (cursor == null) return { ...item, highlighted: matches(item.rows) };
    const rows = item.rows.filter(row => row.time > 0 && row.time <= cursor);
    return { ...item, rows, value: moved(rows), future: !rows.length && item.rows.length > 0, highlighted: matches(rows) };
  };
  return { ...model, nodes: model.nodes.map(scope), links: model.links.map(link => {
    const scoped = scope(link);
    if (cursor == null || link.state === 'churn') return scoped;
    const fraction = link.value > 0 ? scoped.value / link.value : scoped.rows.length / Math.max(1, link.rows.length);
    return { ...scoped, width: 1.2 + Math.max(0, link.width - 1.2) * Math.sqrt(Math.min(1, fraction)) };
  }) };
}

export function replayEdgeTotals(peers, chips) {
  const totals = {};
  for (const [address, flows] of peers) for (const direction of ['in', 'out']) {
    let usd = null, confidence = 'unpriced';
    for (const flow of flows[direction]) {
      const chip = chips[transferLocator({ signature: flow.t.sig, legIndex: flow.legIndex })];
      if (!Number.isFinite(chip?.v) || chip.c === 'unpriced' || chip.s === 'current') continue;
      usd = (usd ?? 0) + chip.v;
      confidence = confidence === 'nearest' || chip.c === 'nearest' ? 'nearest' : 'exact';
    }
    if (flows[direction].length) totals[`${direction}:${address}`] = { usd, confidence };
  }
  return totals;
}