// The one transaction list the trace document counts from: deduplicated by
// signature, limited to the wallet's own transactions, with failed and
// lookalike-dust rows held out of the analysis but still reported. The header,
// the summary, the history chart and the chronology all read this object, so
// they can never disagree on a count, a range or an active day.
import { dayKey } from '@/lib/trace-time';
import { poisonLine as poisonText } from '@/lib/trace-insights';

const pad = value => String(value).padStart(2, '0');

// Every day between the first and the last, so a quiet day is a gap, not a
// missing bucket.
function daySpan(first, last, zone) {
  const keys = [];
  if (zone === 'local') {
    const cursor = new Date(first * 1000);
    cursor.setHours(0, 0, 0, 0);
    const end = dayKey(last, zone);
    for (let i = 0; i < 4000; i += 1) {
      const key = `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}-${pad(cursor.getDate())}`;
      keys.push(key);
      if (key >= end) break;
      cursor.setDate(cursor.getDate() + 1);
    }
    return keys;
  }
  const day = 86400;
  const start = Math.floor(first / day) * day;
  const end = Math.floor(last / day) * day;
  for (let time = start; time <= end; time += day) keys.push(dayKey(time, 'utc'));
  return keys;
}

export function traceScope(view, { zone = 'utc', poisoned = null } = {}) {
  const history = view.accounts?.get(view.root) ?? null;
  const seen = new Map();
  for (const row of view.rows) {
    if (!row?.sig || seen.has(row.sig)) continue;
    const direct = !row.failed && (row.transfers ?? [])
      .some(flow => flow.a !== flow.b && (flow.a === view.root || flow.b === view.root));
    if (!direct && !history?.has(row.sig)) continue;
    seen.set(row.sig, row);
  }
  const hidden = poisoned?.hidden ?? new Set();
  const rows = [...seen.values()];
  const analyzed = rows.filter(row => !row.failed && !hidden.has(row.sig));
  const failed = rows.filter(row => row.failed && !hidden.has(row.sig)).length;
  const dust = rows.filter(row => hidden.has(row.sig)).length;
  const times = analyzed.map(row => row.time).filter(time => time > 0);
  const first = times.length ? Math.min(...times) : 0;
  const last = times.length ? Math.max(...times) : 0;
  const counts = new Map();
  for (const row of analyzed) {
    const key = dayKey(row.time, zone);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const days = first && last ? daySpan(first, last, zone).map(day => ({ day, count: counts.get(day) ?? 0 })) : [];
  const peak = days.reduce((best, day) => (day.count > best.count ? day : best), days[0] ?? null);
  const excluded = failed + dust;
  const lookalikes = new Set((poisoned?.attempts ?? []).map(attempt => attempt.lookalike)).size;
  // One line for the poisoning count, worded the same wherever it appears.
  const poisonLine = poisonText(poisoned);
  const reasons = [failed ? `${failed} failed` : '', poisonLine].filter(Boolean).join(', ');
  return {
    rows: analyzed,
    total: rows.length,
    analyzed: analyzed.length,
    excluded: { total: excluded, failed, dust },
    first,
    last,
    days,
    activeDays: days.filter(day => day.count > 0).length,
    peak,
    poison: { addresses: lookalikes, dust, line: poisonLine },
    note: excluded
      ? `${analyzed.length} analyzed · excluded: ${reasons}`
      : `${analyzed.length} analyzed`,
  };
}

// The observed range of a peer set, in one zone: the first and last transfer,
// the calendar days they span, the days that actually saw activity and the
// busiest day. The Timing card and the transfer history both read this.
export function observedRange(peers, zone = 'utc') {
  const times = [];
  for (const peer of peers.values()) for (const dir of ['in', 'out']) for (const item of peer[dir]) if (item.t.time > 0) times.push(item.t.time);
  if (!times.length) return null;
  const counts = new Map();
  for (const time of times) {
    const key = dayKey(time, zone);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const first = Math.min(...times);
  const last = Math.max(...times);
  const days = daySpan(first, last, zone).map(day => ({ day, count: counts.get(day) ?? 0 }));
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return { first, last, activeDays: counts.size, span: days.length, count: times.length, peak: ranked[0] ?? null, days };
}