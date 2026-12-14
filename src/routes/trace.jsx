import { useState } from 'react';
import TraceAddressField from '@/components/trace/TraceAddressField';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import { getTraceAccess } from '@/lib/trace-history';
import { tiers } from '@/lib/solana-tiers';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import TraceAccess from '@/components/trace/TraceAccess';
import PreviewWalletMap from '@/components/trace/PreviewWalletMap';
import TraceWorkspace from '@/components/trace/TraceWorkspace';
import '@/components/report/report.css';
import '@/components/trace/tracer.css';

export const Route = createFileRoute('/trace')({
  ssr: false,
  validateSearch: s => ({
    address: typeof s.address === 'string' ? s.address : undefined,
    testTier: typeof s.testTier === 'string' && Object.hasOwn(tiers, s.testTier) ? s.testTier : undefined,
  }),
  head: () => soltracePageMeta('Solana wallet tracer | SolTrace', 'Inspect finalized Solana transfers and follow wallet counterparties with SolTrace.'),
  component: Lookup,
});

function Lookup() {
  const { address, testTier } = Route.useSearch();
  return <TraceLookup key={address ?? ''} address={address} testTier={testTier}/>;
}

function TraceLookup({ address, testTier }) {
  const [draft, setDraft] = useState(address ?? '');
  const { user, isLoadingAuth, authError, navigateToLogin, refresh } = useAuth();
  const access = useQuery({ queryKey: ['trace-access', user?.id, testTier ?? 'free-full'], enabled: !!user, queryFn: () => getTraceAccess({ data: { testTier } }) });
  return <main className="report rwrap lookup tracer">
    <section className="trace-start">
      <div className="trace-start-map">
        <PreviewWalletMap address={draft}/>
      </div>
      <div className="trace-start-panel">
        <p className="trace-start-eyebrow">Wallet intelligence / Solana mainnet</p>
        <h1 className="trace-start-title" id="trace-start-title">Trace <span>any wallet</span></h1>
        <p className="trace-start-lede">Inspect finalized transfers, follow counterparties and explore the programs a wallet interacts with.</p>
        <TraceAddressField value={draft} onChange={setDraft}/>
        <div className="trace-start-body">
          <TraceAccess loading={isLoadingAuth || (!!user && access.isPending)} error={authError || access.isError} user={user} pass={access.data?.pass} signIn={navigateToLogin} retry={() => authError ? refresh() : access.refetch()}/>
          {user && access.data?.pass && <TraceWorkspace key={`${user.id}:${address ?? ''}:${testTier ?? 'free-full'}`} address={draft.trim()} userId={user.id} pass={access.data.pass}/>}
        </div>
      </div>
    </section>
  </main>;
}