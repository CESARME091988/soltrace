import { createFileRoute } from '@tanstack/react-router';
import { timingSafeEqual } from 'node:crypto';
import { secrets, waitUntil } from 'base44:runtime';
import { validWallet } from '@/lib/trace-model';
import { paymentCandidates, processPaymentNotifications, readNotifications } from '@/lib/helius-payment-webhook.server';

export const Route = createFileRoute('/api/helius-solana-payment')({
  server: { handlers: { POST: async ({ request, context }) => {
    const expected = secrets.get('HELIUS_PAYMENT_WEBHOOK_AUTH') ?? '';
    const provided = request.headers.get('authorization') ?? '';
    const encoder = new TextEncoder();
    const a = encoder.encode(expected), b = encoder.encode(provided);
    if (a.length < 32 || a.length !== b.length || !timingSafeEqual(a, b)) return new Response(null, { status: 403 });
    const recipient = secrets.get('SOLANA_PAYMENT_RECIPIENT')?.trim();
    if (!validWallet(recipient) || !secrets.get('HELIUS_API_KEY')) return new Response(null, { status: 503 });
    const events = await readNotifications(request);
    if (!events) return new Response(null, { status: 400 });
    const candidates = paymentCandidates(events, recipient);
    if (candidates.length) {
      const records = context.getBase44().asServiceRole.entities.SolanaPayment;
      waitUntil(processPaymentNotifications(records, candidates, recipient).catch(() => {
        console.error('Helius payment notification could not be processed. Checkout verification remains available.');
      }));
    }
    return new Response('OK', { status: 200 });
  } } },
});