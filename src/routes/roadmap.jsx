import { createFileRoute } from '@tanstack/react-router';
import ProductRoadmap from '@/components/roadmap/ProductRoadmap';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';

export const Route = createFileRoute('/roadmap')({
  head: () => soltracePageMeta(
    'SolTrace roadmap | Shipped and upcoming features',
    'Every SolTrace milestone that is live today, from the Solana wallet tracer to multi-bridge detection, plus what is in build next: token funding clusters, auto-trace summaries and wallet alerts.',
    { path: '/roadmap' },
  ),
  component: ProductRoadmap,
});