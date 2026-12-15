import { formatUsd } from '@/lib/trace-insights';
import { timeText } from '@/lib/trace-time';
import { PRICE_SOURCE_LABELS } from '@/lib/value-moved-config';
import '@/components/trace/value-moved.css';

export function chipTitle(entry, zone = 'utc') {
  const source = PRICE_SOURCE_LABELS[entry.s] ?? 'CoinGecko';
  const point = entry.t ? timeText(entry.t, zone) : 'time unavailable';
  const parts = [`Price ${formatUsd(entry.p)} per token`, source, entry.c];
  parts.push(`data point ${point}`);
  if (entry.n) parts.push(entry.n);
  return parts.join(' · ');
}

// One transfer's historical USD value. Unpriced transfers stay visible in grey.
export default function PriceChip({ entry, className = '', zone = 'utc' }) {
  if (!entry) return null;
  if (entry.c === 'unpriced') {
    return <span className={`vm-chip vm-chip--unpriced ${className}`.trim()} title={entry.n || 'No price data from CoinGecko for this transfer'}>unpriced</span>;
  }
  return <span className={`vm-chip vm-chip--${entry.c} ${className}`.trim()} title={chipTitle(entry, zone)}>{formatUsd(entry.v)}</span>;
}