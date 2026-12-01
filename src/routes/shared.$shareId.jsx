import { lazy, Suspense } from 'react';
import { ClientOnly, createFileRoute, Link, notFound } from '@tanstack/react-router';
import { loadSharedReport } from '@/lib/share-server';
import { caseShare, caseRows } from '@/lib/share-case';
import { caseShareId, traceShareId } from '@/lib/share-schema';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import Address from '@/components/Address';
import WalletBalances from '@/components/WalletBalances';
import { useWalletBalances } from '@/hooks/useWalletBalances';
import SharedEvidenceText from '@/components/share/SharedEvidenceText';
import FlowMap from '@/components/report/FlowMap';
import '@/components/report/report.css';
import '@/components/trace/tracer.css';
const SharedGraph = lazy(() => import('@/components/share/SharedGraph'));

export const Route = createFileRoute('/shared/$shareId')({
  loader: async ({ params: { shareId } }) => {
    if (caseShareId.test(shareId)) {
      const index = shareId.startsWith('case-001-node-') ? Number(shareId.split('-').at(-1)) : 1;
      return { kind: 'case', index, report: caseShare('snapshot', index) };
    }
    if (!traceShareId.test(shareId)) throw notFound();
    const report = await loadSharedReport({ data: shareId });
    if (!report) throw notFound();
    if ('caseNode' in report) return { kind: 'case', index: report.caseNode ?? 1, report };
    return { kind: 'trace', report };
  },
  head: ({ loaderData }) => soltracePageMeta(`${loaderData?.report.title ?? 'Shared report'} | SolTrace`, 'Explore the evidence included in this SolTrace share.'),
  component: PublicReport,
});
function PublicReport() {
  const { kind, index, report } = Route.useLoaderData();
  const { shareId } = Route.useParams();
  const balances = useWalletBalances({ shareId });
  return <main className="report rwrap lookup tracer cad-shared">
    {kind === 'case' && caseRows[index] && <FlowMap key={index} initialNode={index}/>}
    {kind === 'trace' && !!report.graph?.nodes.length && <ClientOnly fallback={<p>Loading transfer network…</p>}><Suspense fallback={<p role="status">Loading transfer network…</p>}><SharedGraph key={shareId} graph={report.graph} wallet={report.wallet}/></Suspense></ClientOnly>}
    <section><small>{kind === 'case' ? 'CASE FILE / 001' : 'SHARED TRACE / SOLANA MAINNET'}</small>
      <h1 className="text-3xl font-semibold">{report.title}</h1><p><SharedEvidenceText text={report.summary}/></p><Address address={report.wallet}/>
      {report.facts.map((line, i) => <p key={i} className="break-words"><SharedEvidenceText text={line}/></p>)}
      <p><Link to="/trace" search={{ address: report.wallet }}>Run a fresh wallet trace →</Link></p>
      {kind === 'trace' && <p>The historical evidence below is a snapshot of what the sharer included. It does not update or independently verify their claims.</p>}
      <WalletBalances query={balances}/>
    </section>
    {!!report.steps.length && <section><h2>Hop-by-hop breakdown</h2><ol className="grid list-disc gap-2 pl-5">{report.steps.map((step, i) => <li key={i} className="break-words"><SharedEvidenceText text={step}/></li>)}</ol></section>}
    {!!report.narrative.length && <section><h2>Investigation narrative</h2>{report.narrative.map((line, i) => <p key={i} className="break-words"><SharedEvidenceText text={line}/></p>)}</section>}
  </main>;
}