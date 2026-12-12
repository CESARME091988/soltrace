import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { feedbackStamp, feedbackStatuses } from '@/lib/feedback';

export default function FeedbackRow({ item }) {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState(item.admin_notes ?? '');
  const [busy, setBusy] = useState(false);

  async function save(patch) {
    setBusy(true);
    try {
      await base44.entities.CommunityFeedback.update(item.id, patch);
      await queryClient.invalidateQueries({ queryKey: ['community-feedback'] });
    } catch {
      toast.error('That change could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  return <article className="fb-item" data-status={item.status}>
    <header className="fb-item-head">
      <span className="fb-tag">{item.category}</span>
      <strong>{item.title}</strong>
      <span className="fb-item-meta">{item.submitted_via} · {feedbackStamp(item.created_at || item.created_date)}</span>
    </header>
    <p className="fb-item-body">{item.message}</p>
    {item.trace_context && <p className="fb-item-trace">Trace context: <span className="mono">{item.trace_context}</span></p>}
    {item.handle && <p className="fb-item-handle">Handle: {item.handle}</p>}
    <div className="fb-item-controls">
      <label>Status
        <select value={item.status} disabled={busy} onChange={event => save({ status: event.target.value })}>
          {feedbackStatuses.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <label className="fb-notes">Internal notes
        <textarea rows={2} maxLength={2000} value={notes} onChange={event => setNotes(event.target.value)} placeholder="Triage notes, visible to admins only"/>
      </label>
      <button type="button" className="fb-save" disabled={busy || notes === (item.admin_notes ?? '')} onClick={() => save({ admin_notes: notes })}>
        <Check size={13} aria-hidden="true"/> Save notes
      </button>
    </div>
  </article>;
}