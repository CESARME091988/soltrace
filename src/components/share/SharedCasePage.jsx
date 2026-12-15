import { lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ClientOnly } from '@tanstack/react-router';
import { getSolPrice } from '@/lib/prices';
import { useWalletBalances } from '@/hooks/useWalletBalances';
import SharedHeader from '@/components/share/SharedHeader';
import SharedStats from '@/components/share/SharedStats';
import SharedTokens from '@/components/share/SharedTokens';
import SharedSummaryCards from '@/components/share/SharedSummaryCards';
import SharedTransfers from '@/components/share/SharedTransfers';
import SharedPoisoning from '@/components/share/SharedPoisoning';
import SharedFooter from '@/components/share/SharedFooter';
import '@/components/share/shared-case.css';
import '@/components/trace/tracer.css';
const SharedGraph = lazy(() => import('@/components/share/SharedGraph'));

// The public snapshot page: the same sections the live trace shows, read from
// the stored snapshot with no account required.
export default function SharedCasePage({ report, shareId }) {
  const snapshot = report.snapshot ?? null;
  const balances = useWalletBalances({ shareId });
  const solPrice = useQuery({ queryKey: ['sol-price'], queryFn: () => getSolPrice(), staleTime: 600000, retry: false });
  return <main className="sc-page">
    <SharedHeader report={report} snapshot={snapshot}/>
    <SharedStats snapshot={snapshot} balances={balances} solPrice={solPrice.data ?? null}/>
    {!!snapshot?.tokens.length && <SharedTokens tokens={snapshot.tokens} solPrice={solPrice.data ?? null}/>}
    <SharedSummaryCards report={report}/>
    {snapshot && <SharedTransfers wallet={report.wallet} snapshot={snapshot} solPrice={solPrice.data ?? null}/>}
    {!!snapshot?.poison.addresses && <SharedPoisoning poison={snapshot.poison}/>}
    {!!report.graph?.nodes.length && <section className="sc-section">
      <h2>Transfer network</h2>
      <ClientOnly fallback={<p className="sc-meta">Loading transfer network…</p>}>
        <Suspense fallback={<p className="sc-meta" role="status">Loading transfer network…</p>}><SharedGraph key={shareId} graph={report.graph} wallet={report.wallet}/></Suspense>
      </ClientOnly>
    </section>}
    <SharedFooter/>
  </main>;
}