import { useEffect, useRef, useState } from 'react';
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
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { mountTraceEntity } from '@/lib/trace-entity';
import '@/components/home/stage.css';
import '@/components/report/report.css';
import '@/components/trace/tracer.css';

export const Route = createFileRoute('/trace')({
  ssr: false,
  validateSearch: s => ({
    address: typeof s.address === 'string' ? s.address : undefined,
    testTier: typeof s.testTier === 'string' && Object.hasOwn(tiers, s.testTier) ? s.testTier : undefined,
  }),
  head: () => soltracePageMeta('Follow a Solana wallet | SolTrace', 'Paste a public Solana address and TRACE reads finalized transfers with you.'),
  component: Lookup,
});

function Lookup() {
  const { address, testTier } = Route.useSearch();
  return <TraceLookup key={address ?? ''} address={address} testTier={testTier}/>;
}

function TraceLookup({ address, testTier }) {
  const [draft, setDraft] = useState(address ?? '');
  const [howOpen, setHowOpen] = useState(false);
  const canvas = useRef(null);
  const { user, isLoadingAuth, authError, navigateToLogin, refresh } = useAuth();
  const access = useQuery({ queryKey: ['trace-access', user?.id, testTier ?? 'free-full'], enabled: !!user, queryFn: () => getTraceAccess({ data: { testTier } }) });

  useEffect(() => mountTraceEntity(canvas.current), []);

  return <main className="report rwrap lookup tracer">
    <section className="tr-lookup">
      <div className="tr-lookup-visual">
        <div className="tr-lookup-entity" aria-hidden="true"><canvas ref={canvas} /></div>
        <div className="tr-lookup-copy">
          <p className="tr-stage-status"><span aria-hidden="true" />TRACE <i>/</i> SOLANA MAINNET</p>
          <p className="tr-stage-lede">Which wallet should we follow? Paste its public address here. You don’t need to connect a wallet.</p>
          <div className="tr-stage-links">
            <button type="button" onClick={() => setHowOpen(true)}>How tracing works</button>
          </div>
        </div>
      </div>

      <div className="tr-lookup-panel">
        <p className="trace-start-eyebrow">Wallet intelligence / Solana mainnet</p>
        <h1 className="trace-start-title" id="trace-start-title">Let’s follow <span>a wallet</span></h1>
        <p className="trace-start-lede">I’ll read finalized pages from Helius and show what the transfers can and cannot establish.</p>
        <TraceAddressField value={draft} onChange={setDraft}/>
        <div className="trace-start-body">
          <TraceAccess loading={isLoadingAuth || (!!user && access.isPending)} error={authError || access.isError} user={user} pass={access.data?.pass} signIn={navigateToLogin} retry={() => authError ? refresh() : access.refetch()}/>
          {user && access.data?.pass && <TraceWorkspace key={`${user.id}:${address ?? ''}:${testTier ?? 'free-full'}`} address={draft.trim()} userId={user.id} pass={access.data.pass}/>}
        </div>
      </div>
    </section>

    <Dialog open={howOpen} onOpenChange={setHowOpen}>
      <DialogContent className="max-w-3xl">
        <DialogTitle>How tracing works</DialogTitle>
        <p className="tr-sample-notice">This map illustrates the shape of a trace. It is not a finding from any wallet.</p>
        <PreviewWalletMap address={draft} />
      </DialogContent>
    </Dialog>
  </main>;
}