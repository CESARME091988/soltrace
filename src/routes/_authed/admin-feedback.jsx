import { createFileRoute } from '@tanstack/react-router';
import AdminFeedbackInbox from '@/components/feedback/AdminFeedbackInbox';

export const Route = createFileRoute('/_authed/admin-feedback')({
  ssr: false,
  head: () => ({ meta: [{ title: 'Admin feedback · SolTrace' }, { name: 'robots', content: 'noindex' }] }),
  component: AdminFeedbackInbox,
});