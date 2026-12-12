import { useState } from 'react';
import { Send } from 'lucide-react';
import { feedbackCategories, feedbackCooldownLeft, feedbackSources, markFeedbackSent, submitFeedback } from '@/lib/feedback';
import { short } from '@/lib/trace-model';

export default function FeedbackForm({ defaultVia = 'Manual', traceAddress = '', onSent }) {
  const [category, setCategory] = useState(feedbackCategories[0]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [handle, setHandle] = useState('');
  const [via, setVia] = useState(defaultVia);
  const [includeTrace, setIncludeTrace] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooling, setCooling] = useState(() => feedbackCooldownLeft() > 0);

  async function send(event) {
    event.preventDefault();
    if (busy) return;
    if (!title.trim()) { setError('Add a short title so the team can find this note.'); return; }
    if (message.trim().length < 10) { setError('Details need at least 10 characters.'); return; }
    if (feedbackCooldownLeft() > 0) {
      setCooling(true);
      setError('Please wait a moment before sending another note.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await submitFeedback({
        category, title, message, submittedVia: via, handle, traceAddress,
        includeTrace: includeTrace && !!traceAddress,
      });
      markFeedbackSent();
      onSent();
    } catch {
      setError('Your feedback could not be sent. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <form className="fb-form" onSubmit={send}>
    <div>
      <span className="fb-label">Category</span>
      <div className="fb-pills">
        {feedbackCategories.map(value => <button key={value} type="button" className="fb-pill" aria-pressed={category === value} onClick={() => setCategory(value)}>{value}</button>)}
      </div>
    </div>

    <label>
      <span className="fb-label">Title</span>
      <input className="fb-input" value={title} maxLength={120} onChange={event => setTitle(event.target.value)} placeholder="One line that sums up the request or the bug" required/>
    </label>

    <label>
      <span className="fb-label">Details</span>
      <textarea className="fb-textarea" value={message} maxLength={2000} onChange={event => setMessage(event.target.value)} placeholder="What happened, what you expected, or what would make the investigation faster." required/>
    </label>

    <div className="fb-row">
      <label>
        <span className="fb-label">X or Telegram handle (optional)</span>
        <input className="fb-input" value={handle} maxLength={80} onChange={event => setHandle(event.target.value)} placeholder="@handle"/>
      </label>
      <div>
        <span className="fb-label">Submitted via</span>
        <div className="fb-toggle">
          {feedbackSources.map(value => <button key={value} type="button" aria-pressed={via === value} onClick={() => setVia(value)}>{value}</button>)}
        </div>
      </div>
    </div>

    {traceAddress && <label className="fb-optin">
      <input type="checkbox" checked={includeTrace} onChange={event => setIncludeTrace(event.target.checked)}/>
      <span>Attach current trace address for context (<span className="mono">{short(traceAddress)}</span>)</span>
    </label>}

    {error && <p className="fb-error" role="alert">{error}</p>}
    {cooling && !error && <p className="fb-hint">A recent note is still cooling down. You can send again in a minute.</p>}

    <div className="fb-actions">
      <span className="fb-hint">Private to the SolTrace team.</span>
      <button type="submit" className="fb-submit" disabled={busy || cooling}>
        <Send size={13} aria-hidden="true"/> {busy ? 'Sending…' : 'Send feedback'}
      </button>
    </div>
  </form>;
}