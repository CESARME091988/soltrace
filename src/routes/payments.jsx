import { createFileRoute, Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import PaymentTiers from '@/components/payments/PaymentTiers';
import PaymentHistory from '@/components/payments/PaymentHistory';
import SolanaCheckout from '@/components/payments/SolanaCheckout';
import PaymentSimulation from '@/components/payments/PaymentSimulation';
import '@/components/report/report.css';

export const Route = createFileRoute('/payments')({ ssr: false,
  validateSearch: search => ({ simulation: search.simulation === true ? true : undefined }),
  head: () => soltracePageMeta('Plans and payment history | SolTrace', 'Run full Solana investigations for free. A paid tier is coming later.'), component: Payments });

function Payments() {
  const { simulation } = Route.useSearch();
  const { user, isLoadingAuth, navigateToLogin } = useAuth();
  const [order, setOrder] = useState(null);
  const queryClient = useQueryClient();
  const refreshHistory = () => queryClient.invalidateQueries({ queryKey: ['solana-payments', user?.id] });
  return <main className="report rwrap lookup pb-10">
    {simulation ? <><Link to="/payments" search={{}} className="underline">Back to plans</Link><PaymentSimulation key={user?.id ?? 'anonymous'} user={user} authLoading={isLoadingAuth} onSignIn={navigateToLogin}/></> : <>
      <section><small>SOLTRACE / ACCESS</small><h1 className="mt-2 text-4xl font-bold tracking-tight">SolTrace plans</h1>
        <PaymentTiers />
      </section>
      {user && order?.owner_id === user.id && <SolanaCheckout key={order.id} order={order} onConfirmed={refreshHistory} />}
      {user && <PaymentHistory userId={user.id} onSelect={setOrder} />}
    </>}
  </main>;
}