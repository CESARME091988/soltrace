export function dailyTransfers(rows) {
  const days = new Map();
  for (const row of rows) {
    if (!row.time) continue;
    const day = new Date(row.time * 1000).toISOString().slice(0, 10);
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  return [...days].sort((a, b) => a[0].localeCompare(b[0])).map(([day, count]) => ({ day, count }));
}