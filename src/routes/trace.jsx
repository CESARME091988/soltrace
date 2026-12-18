import { useRef, useState } from 'react';
import TraceAddressField from '@/components/trace/TraceAddressField';
import HistoricalPriceBadge from '@/components/trace/financial/HistoricalPriceBadge';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import { getTraceAccess } from '@/lib/trace-history';
import { tiers } from '@/lib/solana-tiers';
import { canTraceDepth, traceDepthLabel, traceDepths as levels } from '@/lib/trace-model';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import TraceAccess from '@/components/trace/TraceAccess';
import PreviewWalletMap from '@/components/trace/PreviewWalletMap';
import TraceWorkspace from '@/components/trace/TraceWorkspace';
import TraceFormGuide from '@/components/trace/TraceFormGuide';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import useTraceEntity from '@/hooks/useTraceEntity';
import useAvailableHeight from '@/hooks/useAvailableHeight';
import '@/components/home/stage.css';
import '@/components/report/report.css';
import '@/components/trace/tracer.css';
import '@/components/trace/entrance.css';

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
  // The investigation settings live here so the entity can narrate them.
  const [depth, setDepth] = useState(0);
  const [budget, setBudget] = useState(200);
  const [notify, setNotify] = useState(false);
  const [timeWindow, setTimeWindow] = useState({ from: '', to: '', startBefore: '' });
  const [focus, setFocus] = useState(null);
  const canvas = useRef(null);
  const shell = useRef(null);
  useAvailableHeight(shell);
  const { user, isLoadingAuth, authError, navigateToLogin, refresh } = useAuth();
  const access = useQuery({ queryKey: ['trace-access', user?.id, testTier ?? 'free-full'], enabled: !!user, queryFn: () => getTraceAccess({ data: { testTier } }) });

  // Attentive while the investigator is in the address field, idle otherwise.
  useTraceEntity(canvas, focus ? 'attentive' : 'idle');

  const wallet = draft.trim();
  const pass = access.data?.pass;
  const maxDepth = pass ? tiers[pass.tier].maxDepth : 1;
  const maxIndex = Math.max(0, levels.findLastIndex(level => canTraceDepth(level, maxDepth)));
  const depthLabel = traceDepthLabel(levels[Math.min(depth, maxIndex)]);

  return <main ref={shell} className="tr-entrance tracer">
    <section className="tr-lookup">
      <div className="tr-lookup-visual">
        <div className="tr-lookup-entity" aria-hidden="true"><canvas ref={canvas} /></div>
        <div className="tr-lookup-copy">
          <p className="tr-stage-status"><span aria-hidden="true" />TRACE <i>/</i> SOLANA MAINNET</p>
          <h1 className="tr-lookup-question">Which wallet should we follow?</h1>
          <TraceFormGuide wallet={wallet} depthLabel={depthLabel} budget={budget} window={timeWindow} notify={notify} focus={focus}/>
          <div className="tr-stage-links">
            <button type="button" onClick={() => setHowOpen(true)}>How tracing works</button>
          </div>
        </div>
      </div>

      <div className="tr-lookup-panel">
        <p className="trace-start-eyebrow">Wallet intelligence / Solana mainnet</p>
        <p className="trace-start-lede">I’ll read finalized pages from Helius and show what the transfers can and cannot establish.</p>
        <div className="mb-3"><HistoricalPriceBadge /></div>
        <TraceAddressField value={draft} onChange={setDraft} onFocus={() => setFocus('wallet')}/>
        <div className="trace-start-body">
          <TraceAccess loading={isLoadingAuth || (!!user && access.isPending)} error={authError || access.isError} user={user} pass={pass} signIn={navigateToLogin} retry={() => authError ? refresh() : access.refetch()}/>
          {user && pass && <TraceWorkspace key={`${user.id}:${address ?? ''}:${testTier ?? 'free-full'}`} address={wallet} userId={user.id} pass={pass}
            depth={depth} onDepth={setDepth} budget={budget} onBudget={setBudget} notify={notify} onNotify={setNotify}
            window={timeWindow} onWindow={setTimeWindow} onFocus={setFocus}/>}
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