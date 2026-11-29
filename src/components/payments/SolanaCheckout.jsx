import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { checkSolanaPayment } from '@/lib/solana-checkout';
import { tiers } from '@/lib/solana-tiers';
import PaymentQr from '@/components/payments/PaymentQr';

export default function SolanaCheckout({ order, onRetry, onConfirmed }) {
  const check = useQuery({ queryKey: ['solana-payment', order.id], queryFn: async () => {
    const result = await checkSolanaPayment({ data: { id: order.id } });
    if (result.error) throw new Error(result.error);
    if (result.payment.status === 'confirmed') onConfirmed();
    return result;
  }, refetchInterval: query => ['confirmed', 'expired'].includes(query.state.data?.payment.status) ? false : 5000, retry: false });
  const current = check.data?.payment ?? order;
  const confirmed = current.status === 'confirmed', expired = current.status === 'expired', closing = current.accepting === false && !confirmed && !expired;
  const navigate = useNavigate();
  useEffect(() => {
    if (!confirmed || order.status !== 'pending') return;
    const timer = setTimeout(() => navigate({ to: '/trace', viewTransition: true }), 1200);
    return () => clearTimeout(timer);
  }, [confirmed, navigate, order.status]);
  const tier = tiers[current.tier];
  const params = new URLSearchParams({ amount: tier.sol, reference: current.reference, label: 'SolTrace', message: tier.name });
  const link = `solana:${current.recipient}?${params}`;
  async function copyRequest() {
    try { await navigator.clipboard.writeText(link); toast.success('Payment request copied'); }
    catch { toast.error('Could not copy the payment request.'); }
  }
  return <section aria-label="Solana checkout"><h2>{tier.name} payment</h2>
    <p role="status">{confirmed ? 'Payment confirmed' : expired ? 'Payment request expired' : check.isError || check.data?.delayed ? 'Network check delayed. Retrying automatically.' : check.data?.stage === 'confirming' ? 'Payment detected. Waiting for Solana finality.' : closing ? 'Payment window closed. Checking for final confirmation.' : 'Awaiting payment'}</p>
    {!confirmed && current.last_rejection_reason === 'amount_out_of_tolerance' && <p role="status">A transfer was detected, but its amount did not match this request. It did not unlock access.</p>}
    {confirmed ? <Link viewTransition className="action" to="/trace">Open wallet tracer</Link> : expired ? <button className="action" type="button" onClick={() => onRetry(current.tier)}>Request a new payment</button> : closing ? null : <>
      <p>Send <strong className="font-mono">{tier.sol} SOL</strong> using a Solana Pay compatible wallet. Do not send a plain transfer: this request includes a unique payment reference.</p>
      <PaymentQr request={link} amount={tier.sol}/>
      <p className="break-all font-mono text-sm">{current.recipient}</p>
      <div className="flex flex-wrap gap-3 pt-3"><a className="action" href={link}>Open in Solana wallet</a><button type="button" className="action" onClick={copyRequest}>Copy payment request</button></div>
      <p>Payment requests expire after 15 minutes.</p>
    </>}
  </section>;
}