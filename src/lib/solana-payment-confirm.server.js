import { secrets } from 'base44:runtime';
import { matchesPayment } from '@/lib/solana-payment-proof.server';
import { tiers } from '@/lib/solana-tiers';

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
  return verifyPaymentProof(records, payment, signature, unavailable ? null : tx);
}

export async function verifyPaymentProof(records, payment, signature, tx) {
  if (!tx) return { state: 'waiting' };
  if (!matchesPayment(tx, payment, signature)) return { state: 'mismatch' };
  const patch = { status: 'confirmed', signature, access_until: iso(Date.now() + tiers[payment.tier].hours * 3_600_000) };
  const update = await records.updateMany({ id: payment.id, owner_id: payment.owner_id, status: 'pending' }, { $set: patch });
  return { state: 'confirmed', payment: update.updated ? { ...payment, ...patch } : null };
}