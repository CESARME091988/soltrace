import { useState } from 'react';
import { ExternalLink } from 'lucide-react';

export default function ShowcasePost({ initialText, attachment = 'the recording' }) {
  const [text, setText] = useState(initialText);
  const ready = Boolean(text.trim());

  return <div className="space-y-3 rounded-lg border bg-card p-5 sm:p-6">
    <label className="block space-y-3">
      <span className="text-lg font-semibold">Post draft</span>
      <textarea value={text} onChange={event => setText(event.target.value)} maxLength={2000} rows={6} className="block w-full resize-y rounded-md border bg-background p-3 text-sm leading-relaxed" />
    </label>
    <p className="text-sm text-muted-foreground">Sign in to X as @SOLTRACEHQ, attach {attachment}, and review your post before publishing. Nothing is posted automatically.</p>
    {ready ? <a className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" href={`https://x.com/intent/tweet?text=${encodeURIComponent(text.trim())}`} target="_blank" rel="noreferrer">Open draft in X <ExternalLink size={15} aria-hidden="true" /></a>
      : <button type="button" disabled className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground opacity-50">Open draft in X</button>}
  </div>;
}