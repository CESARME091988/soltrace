import { useState } from 'react';
import TraceAddressField from '@/components/trace/TraceAddressField';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import { getTraceAccess } from '@/lib/trace-history';
import { tiers } from '@/lib/solana-tiers';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import TraceAccess from '@/components/trace/TraceAccess';
import InvestigationHistory from '@/components/trace/InvestigationHistory';
import SharedInvestigations from '@/components/share/SharedInvestigations';
import HomeMindMap from '@/components/report/HomeMindMap';
import TraceWorkspace from '@/components/trace/TraceWorkspace';
import WhatsNew from '@/components/app/WhatsNew';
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
    <div className="cad-trace-launch"><div className="cad-graphic cad-wallet-preview" aria-label="Illustrative wallet map"><HomeMindMap/></div><section className="tracer-launch-section">
      <div className="tracer-launch">
        <TraceAddressField value={draft} onChange={setDraft}/>
        <div className="tracer-launch-head">
          <small>WALLET INTELLIGENCE / SOLANA MAINNET</small><h2>Trace any wallet</h2>
          <p>Inspect finalized transfers, follow counterparties and explore the programs a wallet interacts with.</p>
        </div>
        <div className="tracer-launch-body">
          <TraceAccess loading={isLoadingAuth || (!!user && access.isPending)} error={authError || access.isError} user={user} pass={access.data?.pass} signIn={navigateToLogin} retry={() => authError ? refresh() : access.refetch()}/>
          {user && access.data?.pass && <TraceWorkspace key={`${user.id}:${address ?? ''}:${testTier ?? 'free-full'}`} address={draft.trim()} userId={user.id} pass={access.data.pass}/>}
        </div>
      </div>
    </section></div>
    {user && <WhatsNew/>}
    {user && <>
      <InvestigationHistory userId={user.id}/>
      <SharedInvestigations userId={user.id}/>
    </>}
  </main>;
}