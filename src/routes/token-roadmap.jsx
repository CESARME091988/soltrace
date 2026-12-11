import { createFileRoute } from '@tanstack/react-router';
import RoadmapScene from '@/components/report/RoadmapScene';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import '@/components/report/report.css';

export const Route = createFileRoute('/token-roadmap')({
  head: () => soltracePageMeta('SolTrace Coin roadmap', 'Explore plans for optional TRACE payments, holder discounts and new investigation features.', { path: '/token-roadmap' }),
  component: CoinRoadmap,
});

function CoinRoadmap() { return <div className="report"><main className="scenes"><RoadmapScene /></main></div>; }