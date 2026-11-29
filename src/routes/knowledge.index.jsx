import { createFileRoute } from '@tanstack/react-router';
import KnowledgeLesson from '@/components/knowledge/KnowledgeLesson.jsx';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';

export const Route = createFileRoute('/knowledge/')({
  head: () => soltracePageMeta('Knowledge: Crypto fundamentals | SolTrace', 'Interactive lessons on Bitcoin, Ethereum, Solana, stablecoins and how different chains connect.'),
  component: () => <KnowledgeLesson chapter="bitcoin" />,
});