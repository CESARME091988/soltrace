import { createServerFn } from '@tanstack/react-start';
import { requireUser } from '@/lib/auth-middleware';
import { wallet as recipient } from '@/components/report/data';
import { newReference } from '@/lib/solana-payment-proof.server';
import { iso, verifyPaymentProof } from '@/lib/solana-payment-confirm.server';
import { paymentCandidates, processPaymentNotifications, readNotifications } from '@/lib/helius-payment-webhook.server';
import { tiers } from '@/lib/solana-tiers';

export const simulateSnapshotPayment = createServerFn({ method: 'POST' })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const now = Date.now(), sender = newReference(), reference = newReference();
    const signature = '2'.repeat(87);
    const lamports = tiers.snapshot.lamports;
    let order = { id: 'simulation', owner_id: context.user.id, recipient, reference, lamports, tier: 'snapshot', status: 'pending', created_date: iso(now), expires_at: iso(now + 900_000) };
    // This adapter exists only for this request. It has no production entity or RPC client.
    const records = {
      filter: async query => ({ items: order.status === query.status && order.recipient === query.recipient && query.reference.$in.includes(order.reference) && order.expires_at >= query.expires_at.$gte ? [order] : [] }),
      updateMany: async ({ id, owner_id, status }, { $set }) => {
        if (id !== order.id || owner_id !== order.owner_id || status !== order.status) return { updated: 0 };
        order = { ...order, ...$set };
        return { updated: 1 };
      },
    };
    const body = JSON.stringify([{ signature, transactionError: null, nativeTransfers: [{ fromUserAccount: sender, toUserAccount: recipient, amount: lamports }], accountData: [{ account: recipient }, { account: reference }] }]);
    const events = await readNotifications(new Request('https://simulation.invalid/', { method: 'POST', body }));
    if (!events) return { confirmed: false };
    const candidates = paymentCandidates(events, recipient);
    const tx = {
      blockTime: Math.floor(now / 1000), meta: { err: null },
      transaction: { signatures: [signature], message: {
        accountKeys: [sender, recipient, reference, '11111111111111111111111111111111'],
        header: { numRequiredSignatures: 1 },
        // Base58-encoded System Program transfer of 100,000,000 lamports.
        instructions: [{ programIdIndex: 3, accounts: [0, 1, 2], data: '3Bxs411Dtc7pkFQj' }],
      } },
    };
    await processPaymentNotifications(records, candidates, recipient, (store, payment, sig) => verifyPaymentProof(store, payment, sig, tx));
    return order.status === 'confirmed' ? { confirmed: true, recipient, lamports: order.lamports } : { confirmed: false };
  });