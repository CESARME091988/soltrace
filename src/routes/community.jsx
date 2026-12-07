import { createFileRoute } from '@tanstack/react-router';
import PageHeader from '@/components/app/PageHeader';
import CommunityFeed from '@/components/community/CommunityFeed';
import { modules } from '@/components/app/modules';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';

const module = modules.find(item => item.id === 'community');

export const Route = createFileRoute('/community')({
  head: () => soltracePageMeta('Community | SolTrace', 'Ask a question, share feedback, or read SolTrace announcements.', { path: '/community' }),
  component: CommunityPage,
});

function CommunityPage() {
  return <>
    <PageHeader
      module={module}
      title="Community"
      subtitle="Questions, feedback and announcements. No account is needed to post. Links are not allowed, duplicate posts are blocked and posting is rate limited."
      breadcrumbs={[{ label: 'Questions, feedback and announcements' }]}
    />
    <div className="st-page-body">
      <div className="st-panel">
        <CommunityFeed />
      </div>
    </div>
  </>;
}