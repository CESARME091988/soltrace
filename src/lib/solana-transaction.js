import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';

export const getSolanaTransaction = createServerFn({ method: 'GET' })
  .middleware([requireUser])
  .validator(z.object({ signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/) }))
  .handler(async ({ data }) => {
    const { secrets } = await import('base44:runtime');
    const key = secrets.get('HELIUS_API_KEY');
    if (!key) throw new Error('Solana RPC is unavailable.');
    const url = new URL('https://mainnet.helius-rpc.com/');
    url.searchParams.set('api-key', key);
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [data.signature, { commitment: 'finalized', encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }] }),
    });
    if (!response.ok) throw new Error('Solana RPC is unavailable.');
    const { result, error } = await response.json();
    if (error) throw new Error('Solana RPC could not return this transaction.');
    return result?.transaction?.signatures?.[0] === data.signature ? result : null;
  });