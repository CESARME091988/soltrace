import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { validWallet } from '@/lib/trace-model';
import { tiers } from '@/lib/solana-tiers';
import { matchesPayment, newReference } from '@/lib/solana-payment-proof.server';
import { secrets } from 'base44:runtime';

const iso = (ms = Date.now()) => new Date(ms).toISOString();
const recipient = () => secrets.get('SOLANA_PAYMENT_RECIPIENT')?.trim();
const ready = () => validWallet(recipient() ?? '') && !!secrets.get('HELIUS_API_KEY');
const publicStatus = (order) => {
  const remaining = Date.parse(order.expires_at) - Date.now();
  return { ...order, accepting: order.status === 'pending' && remaining > 0, status: order.status === 'pending' && remaining <= -120_000 ? 'expired' : order.status };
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
  .validator(z.object({ tier: z.enum(['snapshot', 'deep']) }))
  .handler(async ({ context, data }) => {
    if (!ready()) return { error: 'Solana checkout is not available yet.' };
    const now = Date.now(), query = { ...ownQuery(context), tier: data.tier, status: 'pending', expires_at: { $gt: iso(now) } };
    const { items } = await scoped(context).filter(query, { sort: '-created_date', limit: 1 });
    if (items[0]) return { payment: items[0] };
    const payment = await service(context).create({ ...ownQuery(context), tier: data.tier, reference: newReference(), recipient: recipient(), lamports: tiers[data.tier].lamports, status: 'pending', expires_at: iso(now + 900_000), next_check_at: iso(now) });
    return { payment };
  });

async function rpc(method, params) {
  const url = new URL('https://mainnet.helius-rpc.com/');
  url.searchParams.set('api-key', secrets.get('HELIUS_API_KEY'));
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!response?.ok) return { unavailable: true };
  const payload = await response.json().catch(() => null);
  return payload && !payload.error ? payload : { unavailable: true };
}

export const checkSolanaPayment = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(128) }))
  .handler(async ({ context, data }) => {
    const query = { ...ownQuery(context), id: data.id };
    const { items: [payment] } = await scoped(context).filter(query, { limit: 1 });
    if (!payment) return { error: 'Payment not found.' };
    if (payment.status !== 'pending' || !secrets.get('HELIUS_API_KEY')) return { payment: publicStatus(payment) };
    const now = Date.now();
    if (now > Date.parse(payment.expires_at) + 120_000 || Date.parse(payment.next_check_at) > now) return { payment: publicStatus(payment) };
    const records = service(context);
    const lock = await records.updateMany({ ...query, status: 'pending', next_check_at: { $lte: iso(now) } }, { $set: { next_check_at: iso(now + 5000) } });
    if (!lock.updated) return { payment: publicStatus(payment) };
    const { result: signatures, unavailable } = await rpc('getSignaturesForAddress', [payment.reference, { limit: 6, commitment: 'confirmed' }]);
    if (unavailable || !Array.isArray(signatures)) return { payment: publicStatus(payment), delayed: true };
    let stage;
    for (const entry of signatures) {
      if (entry.err || !entry.signature) continue;
      if (entry.confirmationStatus !== 'finalized') { stage = 'confirming'; continue; }
      const { result: tx, unavailable: transactionUnavailable } = await rpc('getTransaction', [entry.signature, { commitment: 'finalized', encoding: 'json', maxSupportedTransactionVersion: 0 }]);
      if (transactionUnavailable || !tx) { stage = 'confirming'; continue; }
      if (!matchesPayment(tx, payment, entry.signature)) continue;
      const patch = { status: 'confirmed', signature: entry.signature, access_until: iso(now + tiers[payment.tier].hours * 3_600_000) };
      const update = await records.updateMany({ ...query, status: 'pending' }, { $set: patch });
      return { payment: update.updated ? { ...payment, ...patch } : await scoped(context).get(payment.id) };
    }
    return { payment: publicStatus(payment), stage };
  });