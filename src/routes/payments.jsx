import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getTracePass } from '@/lib/trace-history';
import { useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { beginSolanaPayment, solanaCheckoutReady } from '@/lib/solana-checkout';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import { canUseSoltraceStaffTools } from '@/lib/soltrace-owner';
import PaymentTiers from '@/components/payments/PaymentTiers';
import PaymentHistory from '@/components/payments/PaymentHistory';
import SolanaCheckout from '@/components/payments/SolanaCheckout';
import PaymentSimulation from '@/components/payments/PaymentSimulation';
import '@/components/report/report.css';

export const Route = createFileRoute('/payments')({ ssr: false,
  validateSearch: search => ({ simulation: search.simulation === true ? true : undefined }),
  loader: () => solanaCheckoutReady(), head: () => soltracePageMeta('Payments and access tiers | SolTrace', 'Compare SolTrace access passes for Solana wallet investigations.'), component: Payments });

function Payments() {
  const ready = Route.useLoaderData();
  const { simulation } = Route.useSearch();
  const { user, isLoadingAuth, navigateToLogin } = useAuth();
  const [order, setOrder] = useState(null);
  const pass = useQuery({ queryKey: ['trace-pass', user?.id], enabled: !simulation && canUseSoltraceStaffTools(user), queryFn: () => getTracePass() });
  const queryClient = useQueryClient();
  const refreshHistory = () => queryClient.invalidateQueries({ queryKey: ['solana-payments', user?.id] });
  const begin = useMutation({ mutationFn: async tier => {
    const result = await beginSolanaPayment({ data: { tier } });
    if (!result.payment) throw new Error(result.error);
    return result.payment;
  }, onSuccess: payment => { setOrder(payment); refreshHistory(); } });
  function selectTier(tier) {
    if (isLoadingAuth) return;
    if (!user) { navigateToLogin(); return; }
    begin.mutate(tier);
  }
  return <main className="report rwrap lookup pb-10">
    {simulation ? <PaymentSimulation key={user?.id ?? 'anonymous'} user={user} authLoading={isLoadingAuth} onSignIn={navigateToLogin}/> : <>
      <section><div className="flex flex-wrap items-baseline justify-between gap-2"><small>SOLTRACE / ACCESS</small><Link to="/payments" search={{ simulation: simulation ? undefined : true }} className="text-xs underline">{simulation ? 'Exit test mode' : 'Open payment test mode'}</Link></div><h1 className="mt-2 text-4xl font-bold tracking-tight">Solana plans</h1><p>Start with a free preview or choose a paid pass for more wallet-tracing tools.</p>
        {!ready && <p>Payments are not being accepted yet.</p>}
        <PaymentTiers ready={ready} busy={isLoadingAuth || begin.isPending} onSelect={selectTier} ownerTest={pass.data?.ownerTest} />
        {begin.isError && <p role="alert">Could not start checkout. Try again.</p>}
      </section>
      {user && order?.owner_id === user.id && <SolanaCheckout key={order.id} order={order} onRetry={selectTier} onConfirmed={refreshHistory} />}
      {user && <PaymentHistory userId={user.id} onSelect={setOrder} />}
      <footer className="pt-5 text-sm text-muted-foreground">Solana mainnet only. Payments are non-refundable.</footer>
    </>}
  </main>;
}