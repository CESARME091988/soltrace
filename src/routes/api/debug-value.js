import { createFileRoute } from '@tanstack/react-router';
import { readValueMoved, withoutBigInt } from '@/lib/value-moved.server';

// Temporary diagnostic: what the panel receives, and how big it is.
export const Route = createFileRoute('/api/debug-value')({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const url = new URL(request.url);
        const id = url.searchParams.get('id') ?? '';
        const base44 = context.getBase44();
        const me = await base44.auth.me();
        const payload = withoutBigInt(await readValueMoved(base44, id, me.id));
        const safe = value => JSON.stringify(value, (key, item) => (typeof item === 'bigint' ? Number(item) : item));
        let bytes = 0;
        try { bytes = JSON.stringify(payload).length; } catch (error) { bytes = -1; }
        return Response.json({
          bytes,
          hasSummary: !!payload?.summary,
          hasAnalytics: !!payload?.analytics,
          hasTotals: !!payload?.analytics?.totals,
          chips: payload?.chips ? Object.keys(payload.chips).length : 0,
          counterparties: payload?.counterparties?.length ?? 0,
          reconcileBytes: payload?.reconcile ? safe(payload.reconcile).length : 0,
          bridgeBytes: payload?.bridge ? safe(payload.bridge).length : 0,
          ambiguousBytes: payload?.ambiguous ? safe(payload.ambiguous).length : 0,
        });
      },
    },
  },
});