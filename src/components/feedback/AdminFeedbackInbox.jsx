import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, Download, Inbox } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { copyText } from '@/lib/grok-bot';
import { downloadFeedbackJson, feedbackCategories, feedbackDigest, feedbackSources, feedbackStatuses } from '@/lib/feedback';
import FeedbackRow from '@/components/feedback/FeedbackRow';
import '@/components/feedback/feedback.css';

const ALL = 'All';

export default function AdminFeedbackInbox() {
  const { user, isLoadingAuth } = useAuth();
  const [status, setStatus] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [source, setSource] = useState(ALL);
  const query = useQuery({
    queryKey: ['community-feedback'],
    queryFn: () => base44.entities.CommunityFeedback.list('-created_date', 200),
    enabled: user?.role === 'admin',
    staleTime: 15000,
    retry: false,
  });
  const items = query.data?.items ?? [];
  const newCount = items.filter(item => item.status === 'New').length;
  const visible = useMemo(() => items.filter(item =>
    (status === ALL || item.status === status)
    && (category === ALL || item.category === category)
    && (source === ALL || item.submitted_via === source)), [items, status, category, source]);

  if (isLoadingAuth) {
    return <section className="st-page-body"><p className="fb-empty">Checking access…</p></section>;
  }
  if (user?.role !== 'admin') {
    return <section className="st-page-body"><p className="fb-denied">This inbox is available to the app owner only.</p></section>;
  }

  async function copyDigest() {
    const ok = await copyText(feedbackDigest(items));
    if (ok) toast.success('Feedback digest copied.');
    else toast.error('Copy failed. Export the JSON instead.');
  }

  return <>
    <div className="st-page-head">
      <div className="st-page-head-row">
        <div>
          <h1>Admin feedback</h1>
          <p>Every submission from the Feedback form and Grok Bot, newest first. Never shown publicly.</p>
        </div>
        <div className="fb-inbox-actions">
          <button type="button" onClick={copyDigest} disabled={!items.length}><Copy size={13} aria-hidden="true"/> Copy feedback digest for Grok Bot</button>
          <button type="button" onClick={() => downloadFeedbackJson(items)} disabled={!items.length}><Download size={13} aria-hidden="true"/> Export feedback JSON</button>
        </div>
      </div>
    </div>
    <section className="st-page-body">
    <div className="fb-inbox">
      <div className="fb-inbox-head">
        <span className="fb-badge"><Inbox size={12} aria-hidden="true"/> {newCount} new · {items.length} total</span>
        <div className="fb-filters">
          <select value={status} onChange={event => setStatus(event.target.value)} aria-label="Filter by status">
            {[ALL, ...feedbackStatuses].map(value => <option key={value} value={value}>{value === ALL ? 'All statuses' : value}</option>)}
          </select>
          <select value={category} onChange={event => setCategory(event.target.value)} aria-label="Filter by category">
            {[ALL, ...feedbackCategories].map(value => <option key={value} value={value}>{value === ALL ? 'All categories' : value}</option>)}
          </select>
          <select value={source} onChange={event => setSource(event.target.value)} aria-label="Filter by source">
            {[ALL, ...feedbackSources].map(value => <option key={value} value={value}>{value === ALL ? 'All sources' : value}</option>)}
          </select>
        </div>
      </div>

      {query.isLoading && <p className="fb-empty">Loading submissions…</p>}
      {!query.isLoading && !visible.length && <p className="fb-empty">No submissions match these filters yet.</p>}
      <div className="fb-list">
        {visible.map(item => <FeedbackRow key={item.id} item={item}/>)}
      </div>
    </div>
    </section>
  </>;
}