import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { resolveLookup, RESOLVED_TTL, SHORT_TTL } from '@/lib/bridge-enrichment.server';

const HopInput = z.object({
  bridge: z.enum(['wormhole', 'mayan', 'relay', 'cctp']),
  signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/),
  direction: z.enum(['in', 'out']).optional(),
});

// Only public transaction signatures leave the app: never notes, labels, pins
// or case data.
export const enrichBridgeHops = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .validator(z.object({ hops: z.array(HopInput).max(12) }))
  .handler(async ({ context, data }) => {
    const store = context.getBase44().asServiceRole.entities.BridgeLookup;
    const signatures = [...new Set(data.hops.map(hop => hop.signature))];
    const cached = signatures.length ? await store.filter({ signature: { $in: signatures } }).catch(() => []) : [];
    const cache = new Map((Array.isArray(cached) ? cached : []).map(row => [`${row.bridge}:${row.signature}`, row]));
    const rows = {};
    const queue = [];
    for (const hop of data.hops) {
      const key = `${hop.bridge}:${hop.signature}`;
      if (rows[key]) continue;
      const hit = cache.get(key);
      if (hit && Date.parse(hit.expires_at) > Date.now()) {
        rows[key] = hit.payload ?? { enrichment: 'unavailable' };
        continue;
      }
      queue.push({ hop, key });
    }
    // At most three lookups at a time, and a failing API never fails the batch.
    for (let index = 0; index < queue.length; index += 3) {
      const batch = queue.slice(index, index + 3);
      const results = await Promise.all(batch.map(async ({ hop, key }) => {
        const result = await resolveLookup(hop);
        const ttl = result.status === 'resolved' ? RESOLVED_TTL : SHORT_TTL;
        return {
          key,
          existing: cache.get(key),
          record: {
            bridge: hop.bridge,
            signature: hop.signature,
            status: result.status,
            payload: result.payload ?? {},
            expires_at: new Date(Date.now() + ttl).toISOString(),
          },
        };
      }));
      for (const { key, existing, record } of results) {
        rows[key] = record.payload;
        try {
          if (existing?.id) await store.update(existing.id, record);
          else await store.create(record);
        } catch {
          // The cache is an optimisation; the hop still renders without it.
        }
      }
    }
    return { rows };
  });