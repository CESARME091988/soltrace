// SOL price history for transfers older than the CoinGecko Demo window (365
// days). Coinbase Exchange's public candles endpoint needs no key, covers full
// history, and is reachable from the app's server runtime.
const PRODUCT = 'SOL-USD';
const MAX_CANDLES = 300;
const HOUR = 3600;
const DAY = 86400;

// Finest granularity that still answers the whole span in a few requests.
function granularityFor(spanSeconds) {
  if (spanSeconds <= 12 * DAY) return HOUR;
  if (spanSeconds <= 180 * DAY) return 6 * HOUR;
  return DAY;
}

// Returns [{ t: unixSeconds, p: usd }] ascending. The candle open is the price
// at the candle's own timestamp, matching how a price point is read elsewhere.
export async function coinbaseSolPoints(from, to) {
  const granularity = granularityFor(Math.max(HOUR, to - from));
  const step = granularity * MAX_CANDLES;
  const points = [];
  for (let start = Math.floor(from / granularity) * granularity; start < to; start += step) {
    const end = Math.min(to, start + step);
    const url = `https://api.exchange.coinbase.com/products/${PRODUCT}/candles?granularity=${granularity}`
      + `&start=${encodeURIComponent(new Date(start * 1000).toISOString())}`
      + `&end=${encodeURIComponent(new Date(end * 1000).toISOString())}`;
    const response = await fetch(url, { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`price source unavailable (${response.status})`);
    const rows = await response.json();
    for (const row of Array.isArray(rows) ? rows : []) {
      const t = Math.round(Number(row?.[0]));
      const open = Number(row?.[3]);
      if (Number.isFinite(t) && Number.isFinite(open) && open > 0) points.push({ t, p: open });
    }
  }
  points.sort((a, b) => a.t - b.t);
  return points;
}