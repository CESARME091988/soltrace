import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';

// One chapter: a number, a title, one or two sentences, an optional TRACE note,
// the evidence it opens with, and the full tables behind one toggle. On a phone
// the whole body folds, so the file reads as a list of chapters.
export default function Chapter({ id, number, title, summary, trace, children, evidence, evidenceLabel = 'Show evidence', revealEvidence = 0 }) {
  const [open, setOpen] = useState(true);
  const [showEvidence, setShowEvidence] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(max-width: 767px)').matches) setOpen(false);
  }, []);
  useEffect(() => {
    if (revealEvidence) { setOpen(true); setShowEvidence(true); }
  }, [revealEvidence]);

  return <section className="cf-chapter" id={id} data-open={open} aria-labelledby={`${id}-title`}>
    <div className="cf-chapter-head">
      <span className="cf-chapter-num">{number}</span>
      <h2 id={`${id}-title`}>{title}</h2>
      <button type="button" className="cf-chapter-fold" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        {open ? 'Hide' : 'Read'} <ChevronDown size={13} aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : undefined }}/>
      </button>
    </div>
    {summary && <p className="cf-chapter-summary">{summary}</p>}
    {trace && <p className="cf-trace-note"><b>TRACE</b>{trace}</p>}
    <div className="cf-chapter-body">
      {children}
      {evidence && <>
        <button type="button" className="cf-evidence-toggle" aria-expanded={showEvidence} onClick={() => setShowEvidence(value => !value)}>
          {showEvidence ? 'Hide evidence' : evidenceLabel}
        </button>
        {showEvidence && <div className="cf-evidence">{evidence}</div>}
      </>}
    </div>
  </section>;
}