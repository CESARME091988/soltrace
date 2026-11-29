import { secrets } from 'base44:runtime';
import { paymentProof } from '@/lib/solana-payment-proof.server';
import { tiers } from '@/lib/solana-tiers';

export const FINALITY_GRACE_MS = 120_000;
export const iso = (ms = Date.now()) => new Date(ms).toISOString();

export async function rpc(method, params, timeout = 8000) {
  const key = secrets.get('HELIUS_API_KEY');
  if (!key) return { unavailable: true };
  const url = new URL('https://mainnet.helius-rpc.com/');
  url.searchParams.set('api-key', key);
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(timeout) }).catch(() => null);
  if (!response?.ok) return { unavailable: true };
  const payload = await response.json().catch(() => null);
  return payload && !payload.error ? payload : { unavailable: true };
}

export async function confirmFinalizedPayment(records, payment, signature, timeout) {
  const { result: tx, unavailable } = await rpc('getTransaction', [signature, { commitment: 'finalized', encoding: 'json', maxSupportedTransactionVersion: 0 }], timeout);
  const outcome = await verifyPaymentProof(records, payment, signature, unavailable ? null : tx);
  if (outcome.state === 'confirmed') {
    console.info('Solana payment confirmed', { paymentId: payment.id, tier: payment.tier });
  } else if (outcome.state === 'unchanged') {
    const current = await records.get(payment.id);
    if (current?.status === 'confirmed' && current.signature === signature) return { state: 'confirmed', payment: current };
  } else if (outcome.reason && !payment.last_rejection_reason) {
    // A short or overpaid transfer cannot cancel a request. A correct payment may still arrive.
    const update = await records.updateMany({ id: payment.id, status: 'pending', last_rejection_reason: { $exists: false } }, { $set: { last_rejection_reason: outcome.reason } });
    if (update.updated) console.warn('Solana payment amount rejected', { paymentId: payment.id, reason: outcome.reason });
  }
  return outcome;
}

export async function verifyPaymentProof(records, payment, signature, tx) {
  if (!tx) return { state: 'waiting' };
  const proof = paymentProof(tx, payment, signature);
  if (proof !== 'valid') return { state: 'mismatch', reason: proof || undefined };
  const patch = { status: 'confirmed', signature, access_until: iso(Date.now() + tiers[payment.tier].hours * 3_600_000) };
  const update = await records.updateMany({ id: payment.id, owner_id: payment.owner_id, status: 'pending' }, { $set: patch });
  return update.updated ? { state: 'confirmed', payment: { ...payment, ...patch } } : { state: 'unchanged' };
}