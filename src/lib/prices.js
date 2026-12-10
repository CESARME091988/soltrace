import { createServerFn } from '@tanstack/react-start';

let cache = { at: 0, price: null };

// One SOL/USD quote per ten minutes; the timeline only needs a rough dollar figure.
export const getSolPrice = createServerFn().handler(async () => {
  if (cache.price && Date.now() - cache.at < 600000) return cache.price;
  try {
    const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd', { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const { solana } = await response.json();
    const price = Number(solana?.usd);
    if (!Number.isFinite(price) || price <= 0) return null;
    cache = { at: Date.now(), price };
    return price;
  } catch {
    return null;
  }
});