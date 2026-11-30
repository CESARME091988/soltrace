import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import ShowcasePost from '@/components/share/ShowcasePost';
import ShowcaseVideo from '@/components/share/ShowcaseVideo';
import ShowcaseGraphics from '@/components/share/ShowcaseGraphics';
import { loadShowcaseDraft } from '@/lib/showcase-draft';
import { canUseSoltraceStaffTools } from '@/lib/soltrace-owner';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';

export const Route = createFileRoute('/_authed/showcase')({
  beforeLoad: ({ context }) => { if (!canUseSoltraceStaffTools(context.user)) throw notFound(); },
  loader: () => loadShowcaseDraft(),
  head: () => soltracePageMeta(
    'SolTrace Showcase - Solana On-Chain Investigations',
    'Browse published on-chain investigations tracing illicit fund flows on Solana. Built with SolTrace.',
    { robots: 'noindex, nofollow', path: '/showcase' },
  ),
  component: ShowcasePage,
});

function ShowcasePage() {
  const { launch, caseFile } = Route.useLoaderData();
  return <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-10 sm:py-14">
    <header className="space-y-2">
      <p className="font-mono text-xs uppercase tracking-widest text-primary">Staff only / @SOLTRACEHQ</p>
      <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">X launch showcase</h1>
      <p className="text-muted-foreground">Announce that full Solana wallet investigations are live and free. Users only need to sign in to start tracing.</p>
      <Link to="/trace" className="inline-block text-sm text-primary underline underline-offset-4">Open the wallet tracer</Link>
    </header>
    <ShowcasePost initialText={launch} attachment="the two pictures below" />
    <ShowcaseGraphics />
    <details className="space-y-4 rounded-lg border bg-card p-5">
      <summary className="cursor-pointer text-sm font-semibold">Case File 001 showcase</summary>
      <Link to="/case-file/binance" hash="wallet" className="inline-block text-sm text-primary underline underline-offset-4">Open the Solana transfer map</Link>
      <ShowcaseVideo />
      <ShowcasePost initialText={caseFile} />
    </details>
  </main>;
}