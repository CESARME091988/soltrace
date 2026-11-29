import { validWallet } from '@/lib/trace-model';
import { confirmFinalizedPayment, FINALITY_GRACE_MS, iso } from '@/lib/solana-payment-confirm.server';

const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function readNotifications(request) {
  if (!request.body) return null;
  let bytes = 0;
  const limited = request.body.pipeThrough(new TransformStream({ transform(chunk, controller) {
    bytes += chunk.byteLength;
    if (bytes > 512 * 1024) { controller.error(new Error('Webhook body too large')); return; }
    controller.enqueue(chunk);
  } }));
  const payload = await new Response(limited).json().catch(() => null);
  return Array.isArray(payload) && payload.length <= 50 ? payload : null;
}

export function paymentCandidates(events, recipient) {
  return events.flatMap(event => {
    const { signature, nativeTransfers, accountData, transactionError } = event ?? {};
    if (transactionError || typeof signature !== 'string' || !SIGNATURE.test(signature)) return [];
    if (!Array.isArray(nativeTransfers) || !nativeTransfers.some(t => t?.toUserAccount === recipient)) return [];
    if (!Array.isArray(accountData) || accountData.length > 256) return [];
    return [{ signature, references: new Set(accountData.map(a => a?.account).filter(a => a !== recipient && validWallet(a))) }];
  });
}

export async function processPaymentNotifications(records, candidates, recipient, verify = confirmFinalizedPayment) {
  const references = [...new Set(candidates.flatMap(c => [...c.references]))];
  if (!references.length) return;
  const pending = [];
  for (let i = 0; i < references.length; i += 256) {
    const { items } = await records.filter({ recipient, status: 'pending', expires_at: { $gte: iso(Date.now() - FINALITY_GRACE_MS) }, reference: { $in: references.slice(i, i + 256) } }, { limit: 256 });
    pending.push(...items);
  }
  // Helius notifies at confirmed commitment, before a finalized RPC read is possible.
  await Promise.all(pending.map(async payment => {
    let signatures = [...new Set(candidates.filter(c => c.references.has(payment.reference)).map(c => c.signature))];
    for (const delay of [0, 5000, 6000, 6000]) {
      if (delay) await pause(delay);
      const results = await Promise.all(signatures.map(s => verify(records, payment, s, 2000)));
      if (results.some(r => r.state === 'confirmed')) return;
      signatures = signatures.filter((_, i) => results[i].state === 'waiting');
      if (!signatures.length) return;
    }
  }));
}