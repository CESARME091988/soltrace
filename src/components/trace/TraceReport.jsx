import { lazy, Suspense, useMemo, useState } from 'react';
import { traceFindings } from '@/lib/trace-findings';
import TraceFindings from '@/components/trace/TraceFindings';
import ShareReport from '@/components/share/ShareReport';
import TraceSummary from '@/components/trace/TraceSummary';
import InvestigationFilm from '@/components/trace/InvestigationFilm';
import WalletBalances from '@/components/WalletBalances';
import { useWalletBalances } from '@/hooks/useWalletBalances';
const TraceGraph = lazy(() => import('@/components/trace/TraceGraph'));
const TraceWalletFlow = lazy(() => import('@/components/trace/TraceWalletFlow'));
import TracePanel from '@/components/trace/TracePanel';
import TracePdfDownload from '@/components/trace/TracePdfDownload';
import TraceBridgePaths from '@/components/trace/TraceBridgePaths';
import TraceMemecoinDetours from '@/components/trace/TraceMemecoinDetours';

export default function TraceReport(props) {
  return <TraceReportContent key={props.view.root} {...props}/>;
}

function TraceReportContent({ reportRef, view, busy, wait, onResume, onTrace, graphAllowed, canResume, pdfAllowed, tier, investigationId, readOnly }) {
  const [merged, merge] = useState(true);
  const balances = useWalletBalances({ wallet: view.root });
  const partial = view.remaining > 0;
  const findings = useMemo(() => traceFindings(view), [view]);
  return (
    <section ref={reportRef} id="trace-report" tabIndex={-1} aria-labelledby="trace-report-title">
      <small>{partial ? 'PARTIAL RESULTS' : 'TRACE COMPLETE'}</small>
      <h2 id="trace-report-title">{partial ? 'Trace report so far' : 'Trace report'}</h2>
      <p className="font-mono">{view.pages} {view.pages === 1 ? 'page' : 'pages'} retrieved · {view.rows.length} unique {view.rows.length === 1 ? 'transaction' : 'transactions'}</p>
      {!readOnly && <ShareReport key={view.root} view={view} tier={tier} merged={merged} investigationId={investigationId} busy={busy}/>}
      {partial && <p>The historical transfer totals and graph only reflect the pages retrieved so far.</p>}
      {!busy && <InvestigationFilm key={`${view.root}:${view.pages}:${view.rows.length}`} view={view}/>}
      <WalletBalances query={balances}/>
      {pdfAllowed && !busy && view.rows.length > 0 && <TracePdfDownload key={view.root} view={view} balances={balances.data} checkingBalances={balances.isPending}/>}
      {view.rows.length > 0 ? (
        <>
          <TraceSummary view={view} />
          <Suspense fallback={<p role="status">Loading wallet flow map…</p>}>
            <TraceWalletFlow view={view} peers={findings.peers} />
          </Suspense>
          <TraceFindings findings={findings} partial={partial} />
          {pdfAllowed && !busy && <TraceBridgePaths key={view.root} rows={view.rows}/>}
          {pdfAllowed && !busy && <TraceMemecoinDetours key={view.root} view={view}/>}
          {graphAllowed ? <Suspense fallback={<div className={tier === 'full' ? 'trace-canvas transfer-network-full' : 'trace-canvas'} role="status">Loading transfer network…</div>}><TraceGraph key={view.root} view={view} onTrace={onTrace} tier={tier} merged={merged} merge={merge} readOnly={readOnly} /></Suspense> : <TracePanel key={view.root} members={[view.root]} view={view} />}
        </>
      ) : <p>No finalized transactions were found in the pages retrieved.</p>}
      {partial && !busy && !readOnly && (
        <div className="trace-meter">
          <p>Review these results before deciding whether to fetch more pages.</p>
          <button className="action" type="button" disabled={wait || !canResume} onClick={onResume}>
            {wait ? 'Waiting for rate limit…' : 'Continue trace'}
          </button>
        </div>
      )}
    </section>
  );
}