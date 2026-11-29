import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import { getTraceAccess } from '@/lib/trace-history';
import { tiers } from '@/lib/solana-tiers';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import TraceAccess from '@/components/trace/TraceAccess';
import InvestigationHistory from '@/components/trace/InvestigationHistory';
import SharedInvestigations from '@/components/share/SharedInvestigations';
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
  const { user, isLoadingAuth, authError, navigateToLogin, refresh } = useAuth();
  const queryClient = useQueryClient();
  const accessKey = ['trace-access', user?.id, testTier ?? 'full'];
  const access = useQuery({ queryKey: accessKey, enabled: !!user, queryFn: () => getTraceAccess({ data: { testTier } }) });
  const updatePreview = preview => {
    const previous = queryClient.getQueryData(accessKey)?.preview;
    queryClient.setQueryData(accessKey, current => current && !current.pass ? { ...current, preview } : current);
    if (previous?.pagesUsed === 0 && preview.pagesUsed > 0) {
      void queryClient.invalidateQueries({ queryKey: ['investigation-history', user?.id] });
    }
  };
  return <main className="report rwrap lookup tracer">
    <section>
      <small>WALLET INTELLIGENCE / SOLANA MAINNET</small><h2>Trace any wallet</h2>
      <p>Inspect finalized transfers, follow counterparties and explore the programs a wallet interacts with.</p>
      <TraceAccess loading={isLoadingAuth || (!!user && access.isPending)} error={authError || access.isError} user={user} pass={access.data?.pass} preview={access.data?.preview} signIn={navigateToLogin} retry={() => authError ? refresh() : access.refetch()}/>
      {user && <TraceWorkspace key={`${user.id}:${address ?? ''}:${testTier ?? 'full'}`} address={address} userId={user.id} pass={access.data?.pass} preview={access.data?.preview} onAccessDenied={access.refetch} onPreviewChange={updatePreview}/>}
    </section>
    {user && <>
      <InvestigationHistory userId={user.id}/>
      <SharedInvestigations userId={user.id}/>
    </>}
  </main>;
}