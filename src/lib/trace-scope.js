// The one transaction list the trace document counts from: deduplicated by
// signature, limited to the wallet's own transactions, with failed and
// lookalike-dust rows held out of the analysis but still reported. The header,
// the summary, the history chart and the chronology all read this object, so
// they can never disagree on a count, a range or an active day.
import { dayKey } from '@/lib/trace-time';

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
  const reasons = [failed ? 'failed' : '', dust ? 'lookalike dust' : ''].filter(Boolean).join(', ');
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
    note: excluded
      ? `${analyzed.length} analyzed (${excluded} excluded: ${reasons})`
      : `${analyzed.length} analyzed`,
  };
}