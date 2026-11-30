import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import ShowcasePost from '@/components/share/ShowcasePost';
import ShowcaseVideo from '@/components/share/ShowcaseVideo';
import { loadShowcaseDraft } from '@/lib/showcase-draft';
import { canUseSoltraceStaffTools } from '@/lib/soltrace-owner';

export const Route = createFileRoute('/_authed/showcase')({
  beforeLoad: ({ context }) => { if (!canUseSoltraceStaffTools(context.user)) throw notFound(); },
  loader: () => loadShowcaseDraft(),
  head: () => ({ meta: [{ title: 'X showcase | SolTrace' }, { name: 'robots', content: 'noindex, nofollow' }] }),
  component: ShowcasePage,
});

function ShowcasePage() {
  const initialText = Route.useLoaderData();
  return <main className="mx-auto w-full max-w-3xl space-y-5 px-5 py-10 sm:py-14">
    <header className="space-y-2">
      <p className="font-mono text-xs uppercase tracking-widest text-primary">Staff only / @SOLTRACEHQ</p>
      <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">X showcase</h1>
      <p className="text-muted-foreground">Prepare a post for Case File 001 and pair it with a walkthrough recording.</p>
      <Link to="/" hash="wallet" className="inline-block text-sm text-primary underline underline-offset-4">Open the Solana transfer map</Link>
    </header>
    <ShowcaseVideo />
    <ShowcasePost initialText={initialText} />
  </main>;
}