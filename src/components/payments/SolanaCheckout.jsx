import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { checkSolanaPayment } from '@/lib/solana-checkout';
import { tiers } from '@/lib/solana-tiers';

export default function SolanaCheckout({ order, onConfirmed }) {
  const check = useQuery({ queryKey: ['solana-payment', order.id], queryFn: async () => {
    const result = await checkSolanaPayment({ data: { id: order.id } });
    if (result.error) throw new Error(result.error);
    if (result.payment.status === 'confirmed') onConfirmed();
    return result;
  }, refetchInterval: query => ['confirmed', 'expired'].includes(query.state.data?.payment.status) ? false : 5000, retry: false });
  const current = check.data?.payment ?? order;
  const confirmed = current.status === 'confirmed', expired = current.status === 'expired';
  const navigate = useNavigate();
  useEffect(() => {
    if (!confirmed || order.status !== 'pending') return;
    const timer = setTimeout(() => navigate({ to: '/trace', viewTransition: true }), 1200);
    return () => clearTimeout(timer);
  }, [confirmed, navigate, order.status]);
  const tier = tiers[current.tier];
  return <section aria-label="Earlier Solana payment"><h2>{tier.name} payment</h2>
    <p role="status">{confirmed ? 'Payment confirmed' : expired ? 'Payment request expired' : check.isError || check.data?.delayed ? 'Network check delayed. Retrying automatically.' : check.data?.stage === 'confirming' ? 'Payment detected. Waiting for Solana finality.' : 'Checkout is closed. If you already paid, this page will check for confirmation.'}</p>
    {!confirmed && current.last_rejection_reason === 'amount_out_of_tolerance' && <p role="status">A transfer was detected, but its amount did not match this request.</p>}
    {confirmed && <Link viewTransition className="action" to="/trace">Open wallet tracer</Link>}
  </section>;
}