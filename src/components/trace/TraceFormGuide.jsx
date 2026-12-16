import { useState } from 'react';
import { focusedNarration, formNarration, FORM_LIMIT } from '@/lib/trace-form-narration';
import '@/components/trace/phase2.css';

// TRACE reads the form as it is set: one sentence about the control in front of
// the reader, with the full list kept behind a disclosure.
export default function TraceFormGuide(props) {
  const [all, setAll] = useState(false);
  const line = focusedNarration(props);
  const lines = formNarration(props);
  return <div className="tg-form-guide" aria-live="polite">
    <p className="tg-form-guide-head">TRACE <span>· {line.head}</span></p>
    <p className="tg-form-guide-line">{line.text}</p>
    <button type="button" className="tg-form-guide-more" aria-expanded={all} onClick={() => setAll(value => !value)}>
      {all ? 'Hide all settings' : 'Review all settings'}
    </button>
    {all && <dl>
      {lines.map(item => <div key={item.id} data-tone={item.tone}>
        <dt>{item.label}</dt>
        <dd>{item.text}</dd>
      </div>)}
    </dl>}
    <p className="tg-form-guide-note">{FORM_LIMIT}</p>
  </div>;
}