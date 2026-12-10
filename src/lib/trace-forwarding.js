import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { numeric, validWallet } from '@/lib/trace-model';

// One extra history page per large recipient: what it did next. This is how a
// deposit address is confirmed at one hop, where counterparty pages are not
// part of the trace itself.
export const counterpartyForwarding = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({
    targets: z.array(z.object({
      address: z.string().max(44).refine(validWallet),
      since: z.number().int().min(0),
    })).max(6),
  }))
  .handler(async ({ data }) => {
    if (!data.targets.length) return { rows: {} };
    const { secrets } = await import('base44:runtime');
    const key = secrets.get('HELIUS_API_KEY');
    if (!key) return { rows: {} };
    const rows = {};
    for (const target of data.targets) {
      const url = new URL(`https://api-mainnet.helius-rpc.com/v0/addresses/${target.address}/transactions`);
      url.searchParams.set('api-key', key);
      url.searchParams.set('limit', '40');
      url.searchParams.set('token-accounts', 'balanceChanged');
      url.searchParams.set('commitment', 'finalized');
      let response;
      try { response = await fetch(url, { signal: AbortSignal.timeout(15000) }); } catch { continue; }
      if (!response.ok) continue;
      const raw = await response.json();
      if (!Array.isArray(raw)) continue;
      rows[target.address] = raw
        .filter(t => !t.transactionError && t.timestamp >= target.since)
        .map(t => {
          const transfers = [];
          for (const v of t.nativeTransfers || []) {
            if (v.fromUserAccount && v.toUserAccount && Number.isSafeInteger(v.amount)) transfers.push({ a: v.fromUserAccount, b: v.toUserAccount, token: 'SOL', units: String(v.amount), decimals: 9 });
          }
          for (const v of t.tokenTransfers || []) {
            if (v.fromUserAccount && v.toUserAccount && v.mint && Number.isFinite(v.tokenAmount) && v.tokenAmount >= 0) transfers.push({ a: v.fromUserAccount, b: v.toUserAccount, token: v.mint, ...numeric(v.tokenAmount) });
          }
          return { sig: t.signature, time: t.timestamp, transfers };
        });
    }
    return { rows };
  });