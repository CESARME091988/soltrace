export const utcDay = time => time > 0 ? new Date(time * 1000).toISOString().slice(0, 10) : null;

export function dailyTransfers(peers) {
  const days = new Map();
  for (const peer of peers.values()) for (const direction of ['in','out']) for (const transfer of peer[direction]) {
    const day = utcDay(transfer.t.time);
    if (day) days.set(day, (days.get(day) ?? 0) + 1);
  }
  return [...days].sort((a, b) => a[0].localeCompare(b[0])).map(([day, count]) => ({ day, count }));
}