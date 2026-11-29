import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { validWallet } from '@/lib/trace-model';
import { tiers } from '@/lib/solana-tiers';
import { newReference } from '@/lib/solana-payment-proof.server';
import { confirmFinalizedPayment, FINALITY_GRACE_MS, iso, rpc } from '@/lib/solana-payment-confirm.server';
import { secrets } from 'base44:runtime';
const recipient = () => secrets.get('SOLANA_PAYMENT_RECIPIENT')?.trim();
const ready = () => validWallet(recipient() ?? '') && !!secrets.get('HELIUS_API_KEY');
const publicStatus = (order) => {
  const remaining = Date.parse(order.expires_at) - Date.now();
  return { ...order, accepting: order.status === 'pending' && remaining > 0, status: order.status === 'pending' && remaining <= -FINALITY_GRACE_MS ? 'expired' : order.status };
};
const ownQuery = (context) => ({ owner_id: context.user.id });
const scoped = (context) => context.getBase44().entities.SolanaPayment;
const service = (context) => context.getBase44().asServiceRole.entities.SolanaPayment;

export const solanaCheckoutReady = createServerFn().handler(() => ready());
export const listSolanaPayments = createServerFn().middleware([requireUser])
  .validator(z.object({ cursor: z.string().max(2048).optional() }))
  .handler(async ({ context, data }) => {
    const page = await scoped(context).filter(ownQuery(context), { sort: '-created_date', limit: 20, cursor: data.cursor });
    return { ...page, items: page.items.map(publicStatus) };
  });

export const beginSolanaPayment = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ tier: z.enum(['snapshot', 'deep', 'full']) }))
  .handler(async ({ context, data }) => {
    if (!ready()) return { error: 'Solana checkout is not available yet.' };
    const now = Date.now(), lamports = tiers[data.tier].lamports;
    const query = { ...ownQuery(context), tier: data.tier, lamports, status: 'pending', expires_at: { $gt: iso(now) } };
    const { items } = await scoped(context).filter(query, { sort: '-created_date', limit: 1 });
    if (items[0]) return { payment: items[0] };
    const payment = await service(context).create({ ...ownQuery(context), tier: data.tier, reference: newReference(), recipient: recipient(), lamports, status: 'pending', expires_at: iso(now + 900_000), next_check_at: iso(now) });
    return { payment };
  });

export const checkSolanaPayment = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(128) }))
  .handler(async ({ context, data }) => {
    const query = { ...ownQuery(context), id: data.id };
    const { items: [payment] } = await scoped(context).filter(query, { limit: 1 });
    if (!payment) return { error: 'Payment not found.' };
    if (payment.status !== 'pending' || !secrets.get('HELIUS_API_KEY')) return { payment: publicStatus(payment) };
    const now = Date.now();
    if (now >= Date.parse(payment.expires_at) + FINALITY_GRACE_MS || Date.parse(payment.next_check_at) > now) return { payment: publicStatus(payment) };
    const records = service(context);
    const lock = await records.updateMany({ ...query, status: 'pending', next_check_at: { $lte: iso(now) } }, { $set: { next_check_at: iso(now + 5000) } });
    if (!lock.updated) return { payment: publicStatus(payment) };
    const { result: signatures, unavailable } = await rpc('getSignaturesForAddress', [payment.reference, { limit: 6, commitment: 'confirmed' }]);
    if (unavailable || !Array.isArray(signatures)) return { payment: publicStatus(payment), delayed: true };
    let stage, rejection;
    for (const entry of signatures) {
      if (entry.err || !entry.signature) continue;
      if (entry.confirmationStatus !== 'finalized') { stage = 'confirming'; continue; }
      const result = await confirmFinalizedPayment(records, payment, entry.signature);
      if (result.state === 'waiting') { stage = 'confirming'; continue; }
      if (result.state === 'confirmed') return { payment: result.payment };
      if (result.reason) rejection = result.reason;
    }
    return { payment: publicStatus(rejection ? { ...payment, last_rejection_reason: rejection } : payment), stage };
  });