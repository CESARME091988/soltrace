import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/AuthContext';
import { postCommunityMessage } from '@/lib/community';

export default function CommunityComposer({ threadId, onPosted }) {
  const { user } = useAuth();
  const post = useServerFn(postCommunityMessage);
  const [kind, setKind] = useState('question');
  const [body, setBody] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const staff = user?.role === 'admin';

  async function submit(event) {
    event.preventDefault();
    if (pending || !body.trim()) return;
    setPending(true);
    setError('');
    try {
      const result = await post({ data: { kind: kind === 'announcement' && !staff ? 'question' : kind, body, threadId } });
      if (result.error) { setError(result.error); return; }
      setBody('');
      await onPosted();
    } catch {
      setError('Couldn’t send your message. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return <form onSubmit={submit} className="space-y-2 border-t border-border pt-4">
    {!threadId && <label className="flex items-center gap-3 text-sm text-muted-foreground">Post type
      <select className="rounded-md border border-border bg-card px-2 py-1 text-foreground" value={kind} onChange={event => setKind(event.target.value)}>
        <option value="question">Question</option><option value="feedback">Feedback</option>
        {staff && <option value="announcement">Announcement</option>}
      </select>
    </label>}
    <Textarea aria-label={threadId ? 'Your reply' : 'Your message'} placeholder={threadId ? 'Write a reply…' : 'Ask a question or share feedback…'} value={body} onChange={event => setBody(event.target.value)} maxLength={1200} required className="min-h-20 resize-none" />
    <p className="text-xs text-muted-foreground">Posts are public. Don’t share personal details or wallet secrets.</p>
    {error && <p role="alert" className="text-sm text-foreground">{error}</p>}
    <Button type="submit" disabled={pending || !body.trim()}>{pending ? 'Posting…' : threadId ? 'Post reply' : 'Publish post'}</Button>
  </form>;
}