import { formNarration, FORM_LIMIT } from '@/lib/trace-form-narration';
import '@/components/trace/phase2.css';

// TRACE reads the form as it is set: every line below is computed from the
// values actually selected, never from a guess.
export default function TraceFormGuide(props) {
  const lines = formNarration(props);
  return <div className="tg-form-guide" aria-live="polite">
    <p className="tg-form-guide-head">TRACE <span>· reading your settings</span></p>
    <dl>
      {lines.map(line => <div key={line.id} data-tone={line.tone}>
        <dt>{line.label}</dt>
        <dd>{line.text}</dd>
      </div>)}
    </dl>
    <p className="tg-form-guide-note">{FORM_LIMIT}</p>
  </div>;
}