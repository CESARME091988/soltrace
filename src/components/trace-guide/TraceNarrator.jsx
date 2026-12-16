import { useState } from 'react';
import TraceGuidePanel from '@/components/trace-guide/TraceGuidePanel';
import { buildInsight } from '@/lib/trace-guide';
import { useTraceGuideEnabled } from '@/lib/trace-guide-flag';
import '@/components/trace-guide/trace-guide.css';

// A narrator inside the document header. The report stays exactly where it was:
// expanding this only pushes the bands down.
export default function TraceNarrator({ context, live }) {
  const enabled = useTraceGuideEnabled();
  const [open, setOpen] = useState(false);
  if (!enabled || !context) return null;
  const insight = buildInsight(context);

  return <section className="tg-narrator" aria-label="TRACE, the automated guide">
    <div className="tg-narrator-row">
      <p className="tg-narrator-line" data-live={live ? 'true' : undefined}>
        <span className="tg-narrator-dot" aria-hidden="true" />
        <span className="tg-narrator-tag">TRACE</span>
        {live?.text ?? insight.headline}
      </p>
      <button type="button" className="tg-narrator-toggle" onClick={() => setOpen(value => !value)} aria-expanded={open}>
        {open ? 'Hide TRACE' : 'Ask TRACE'}
      </button>
    </div>
    {open && <div className="tg-narrator-body"><TraceGuidePanel context={context} /></div>}
  </section>;
}