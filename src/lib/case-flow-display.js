import { tokenName } from '@/lib/trace-model';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const compactMoney = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 });
const amount = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
const unitPrice = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumSignificantDigits: 6 });
export const flowStages = ['Sources', 'Subject wallet', 'Swaps / outflow', 'Exits', 'Destinations'];
export const usd = value => Number.isFinite(value) ? money.format(value) : 'Unpriced';
export const priceUsd = value => Number.isFinite(value) ? unitPrice.format(value) : 'Unpriced';
export const flowValue = ({ rows, value, future }) => future ? '$0' : rows.some(row => row.usd != null) ? compactMoney.format(value) : 'Unpriced';
export const evidenceRows = rows => [...rows].sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1) || a.time - b.time);
export const nativeAmount = rows => {
  const assets = new Map();
  for (const row of rows) if (row.token && Number.isFinite(row.quantity)) assets.set(row.token, (assets.get(row.token) ?? 0) + row.quantity);
  const list = [...assets].sort(([a], [b]) => Number(tokenName(b) === 'SOL') - Number(tokenName(a) === 'SOL'));
  return list.slice(0, 1).map(([token, qty]) => `${amount.format(qty)} ${tokenName(token)}`).join('') + (list.length > 1 ? ` +${list.length - 1} assets` : '');
};

export function minuteBuckets(rows, routes) {
  const buckets = new Map();
  for (const row of rows) {
    const time = Math.floor(row.time / 60) * 60;
    const bucket = buckets.get(time) ?? { time, total: 0, routes: new Map(), rows: [] };
    const route = routes[row.key] ?? 'Wallets';
    bucket.total += row.usd;
    bucket.rows.push({ ...row, route });
    bucket.routes.set(route, (bucket.routes.get(route) ?? 0) + row.usd);
    buckets.set(time, bucket);
  }
  return [...buckets.values()].sort((a, b) => a.time - b.time);
}