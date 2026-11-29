import { createFileRoute } from '@tanstack/react-router';
import { requireUserRoute } from '@/lib/auth-middleware';
import { FINALITY_GRACE_MS, iso } from '@/lib/solana-payment-confirm.server';

export const Route = createFileRoute('/api/expire-solana-payments')({
  server: {
    middleware: [requireUserRoute],
    handlers: { POST: async ({ context }) => {
      if (context.user.role !== 'admin') return new Response(null, { status: 403 });
      const records = context.getBase44().asServiceRole.entities.SolanaPayment;
      const query = { status: 'pending', expires_at: { $lt: iso(Date.now() - FINALITY_GRACE_MS) } };
      let expired = 0, remaining = false;
      for (let batch = 0; batch < 5; batch++) {
        const result = await records.updateMany(query, { $set: { status: 'expired', expiry_reason: 'no_verified_payment' } });
        expired += result.updated ?? 0;
        remaining = !!result.has_more;
        if (!remaining || !result.updated) break;
      }
      console.info('Solana payment cleanup', { expired, remaining });
      return Response.json({ expired, remaining });
    } },
  },
});