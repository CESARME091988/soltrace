// Value Moved: historical USD pricing of every transfer in a trace.
// Config only — the CoinGecko key stays in the server secret COINGECKO_API_KEY.
export const valueMoved = {
  enabled: true,
  baseUrl: 'https://api.coingecko.com/api/v3',
  maxCallsPerMinute: 80,
  monthlyCallBudget: 9000,
  maxTransfersPerRun: 2000,
  maxHistoryDays: 365,
  rateLimitWaitSeconds: 15,
  bucketSeconds: 3600,
};

export const PRICE_ATTRIBUTION = {
  label: 'Price data by CoinGecko',
  url: 'https://www.coingecko.com/',
};

export const PRICE_NOTE = 'Prices are historical data points from CoinGecko and may differ slightly from the exact execution price. Informational only.';

export const PRICE_SOURCE_LABELS = {
  coin_history: 'CoinGecko market history',
  pool_ohlcv: 'CoinGecko pool candles',
  coinbase_history: 'Coinbase Exchange candles',
  current: 'CoinGecko current price',
};