import { createFileRoute, notFound, redirect } from '@tanstack/react-router';
import KnowledgeLesson from '@/components/knowledge/KnowledgeLesson.jsx';
import { topics } from '@/lib/knowledge-topics';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';

export const Route = createFileRoute('/knowledge/$chapter')({
  loader: ({ params }) => {
    if (params.chapter === 'bitcoin') throw redirect({ to: '/knowledge' });
    if (!Object.hasOwn(topics, params.chapter)) throw notFound();
    return params.chapter;
  },
  head: ({ loaderData }) => {
    const topic = topics[loaderData];
    return soltracePageMeta(`${topic?.name ?? 'Knowledge'} | SolTrace`, topic?.intro ?? 'Crypto fundamentals.');
  },
  component: LessonRoute,
});

function LessonRoute() {
  const chapter = Route.useLoaderData();
  return <KnowledgeLesson key={chapter} chapter={chapter} />;
}