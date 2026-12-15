import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { loadSharedReport } from '@/lib/share-server';
import { caseShare, caseRows } from '@/lib/share-case';
import { caseShareId, traceShareId } from '@/lib/share-schema';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import Address from '@/components/Address';
import WalletBalances from '@/components/WalletBalances';
import { useWalletBalances } from '@/hooks/useWalletBalances';
import SharedEvidenceText from '@/components/share/SharedEvidenceText';
import SharedCasePage from '@/components/share/SharedCasePage';
import FlowMap from '@/components/report/FlowMap';
import '@/components/report/report.css';

const soltraceLogo = 'https://media.base44.com/images/public/6b0c27a19f521d6095bea04b/421fdbeb325b3777ce371ca69cbb4177_logo.png';
const shortAddress = address => (address ? `${address.slice(0, 5)}…${address.slice(-5)}` : 'Solana wallet');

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
  // The link preview on X and Telegram: the short address, how many transfers
  // the snapshot carries, and the SolTrace mark.
  head: ({ loaderData, params }) => {
    if (loaderData?.kind !== 'trace') return soltracePageMeta(`${loaderData?.report?.title ?? 'Shared report'} | SolTrace`, 'Explore the evidence included in this SolTrace share.');
    const { report } = loaderData;
    const count = report.snapshot?.transfers.length ?? 0;
    const title = `${shortAddress(report.wallet)}${count ? ` · ${count} transfers` : ''} | SolTrace snapshot`;
    const description = `${count ? `${count} transfers analyzed. ` : ''}A read-only SolTrace snapshot of Solana wallet ${report.wallet}, shared as a case file.`;
    const base = soltracePageMeta(title, description, { path: `/shared/${params.shareId}` });
    return {
      meta: [...base.meta,
        { property: 'og:type', content: 'article' },
        { property: 'og:image', content: soltraceLogo },
        { property: 'og:image:alt', content: 'SolTrace' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:image', content: soltraceLogo },
      ],
      links: base.links,
    };
  },
  component: PublicReport,
});

function PublicReport() {
  const data = Route.useLoaderData();
  const { shareId } = Route.useParams();
  return data.kind === 'trace'
    ? <SharedCasePage report={data.report} shareId={shareId}/>
    : <CaseReport index={data.index} report={data.report} shareId={shareId}/>;
}

function CaseReport({ index, report, shareId }) {
  const balances = useWalletBalances({ shareId });
  return <main className="report rwrap lookup tracer cad-shared">
    {caseRows[index] && <FlowMap key={index} initialNode={index}/>}
    <section><small>CASE FILE / 001</small>
      <h1 className="text-3xl font-semibold">{report.title}</h1><p><SharedEvidenceText text={report.summary}/></p><Address address={report.wallet}/>
      {report.facts.map((line, i) => <p key={i} className="break-words"><SharedEvidenceText text={line}/></p>)}
      <p><Link to="/trace" search={{ address: report.wallet }}>Run a fresh wallet trace →</Link></p>
      <WalletBalances query={balances}/>
    </section>
    {!!report.steps.length && <section><h2>Hop-by-hop breakdown</h2><ol className="grid list-disc gap-2 pl-5">{report.steps.map((step, i) => <li key={i} className="break-words"><SharedEvidenceText text={step}/></li>)}</ol></section>}
    {!!report.narrative.length && <section><h2>Investigation narrative</h2>{report.narrative.map((line, i) => <p key={i} className="break-words"><SharedEvidenceText text={line}/></p>)}</section>}
  </main>;
}