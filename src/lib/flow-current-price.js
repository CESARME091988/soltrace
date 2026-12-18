import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const getFlowCurrentPrice = createServerFn({ method: 'GET' })
  .validator(z.object({ mint: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/) }))
  .handler(async ({ data: { mint } }) => {
    try {
      const url = new URL('https://api.coingecko.com/api/v3/simple/token_price/solana');
      url.search = new URLSearchParams({ contract_addresses: mint, vs_currencies: 'usd' });
      const response = await fetch(url, { signal: AbortSignal.timeout(4500), cf: { cacheEverything: true, cacheTtl: 300 } });
      if (!response.ok) return null;
      const quote = Number((await response.json())[mint]?.usd);
      return Number.isFinite(quote) && quote > 0 ? quote : null;
    } catch { return null; }
  });