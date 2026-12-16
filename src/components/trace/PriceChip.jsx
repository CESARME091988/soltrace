import { formatUsd } from '@/lib/trace-insights';
import { usdExact } from '@/lib/money-format';
import { timeText } from '@/lib/trace-time';
import { PRICE_SOURCE_LABELS } from '@/lib/value-moved-config';
import '@/components/trace/value-moved.css';

export function chipTitle(entry, zone = 'utc') {
  const source = PRICE_SOURCE_LABELS[entry.s] ?? 'CoinGecko';
  const point = entry.t ? timeText(entry.t, zone) : 'time unavailable';
  const parts = [`Price ${usdExact(entry.p)} per token`, source, entry.c];
  parts.push(`data point ${point}`);
  parts.push(`exact value ${usdExact(entry.v)}`);
  if (entry.a) parts.push(`${entry.a} ${entry.m === 'SOL' ? 'SOL' : ''}`.trim());
  if (entry.n) parts.push(entry.n);
  return parts.join(' · ');
}

// One transfer's historical USD value. An unpriced transfer says so in grey and is
// never printed as zero; the exact value is in the title.
export default function PriceChip({ entry, className = '', zone = 'utc' }) {
  if (!entry) return null;
  if (entry.c === 'unpriced') {
    return <span className={`vm-chip vm-chip--unpriced ${className}`.trim()} title={entry.n || 'No price data for this transfer at that time'}>Unpriced</span>;
  }
  return <span className={`vm-chip vm-chip--${entry.c} ${className}`.trim()} title={chipTitle(entry, zone)}>{formatUsd(entry.v)}</span>;
}