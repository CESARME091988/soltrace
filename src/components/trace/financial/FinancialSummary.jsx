import { useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { buildFinancialSummary } from '@/lib/financial-summary';

// The financial summary: four primary figures, grouped secondary figures behind
// one disclosure, and a details region that states where every figure comes from.
// The compact figure is what the eye reads; the exact figure is one hover, focus
// or expansion away, and is always the stored value.
function Figure({ fig, open, onOpen }) {
  const churnTag = fig.churn === 'included' ? 'churn included' : null;
  return <button type="button" className="fw-fig" data-tone={fig.tone} data-churn={fig.churn === 'included' ? 'included' : fig.churn === 'excluded' ? 'excluded' : undefined}
    aria-expanded={open} aria-label={`${fig.label}: ${fig.display}. Exact ${fig.exact}. ${fig.definition}`}
    title={`${fig.exact} · ${fig.definition}`} onClick={onOpen}>
    <span className="fw-fig-label">{fig.label}</span>
    <strong className="fw-fig-value">{fig.display}</strong>
    {churnTag && <span className="fw-fig-tag">{churnTag}</span>}
    {fig.reducesOutstanding === false && <span className="fw-fig-tag" data-kind="disclosure">not deducted</span>}
    <span className="sr-only">Exact {fig.exact}</span>
  </button>;
}

function Detail({ fig, onSection, onClose }) {
  return <div className="fw-detail" role="region" aria-label={`${fig.label} detail`}>
    <div className="fw-detail-head">
      <strong>{fig.label}</strong>
      <span className="fw-detail-exact">{fig.exact}</span>
      <button type="button" className="fw-detail-close" onClick={onClose} aria-label="Close figure detail"><X size={13} aria-hidden="true"/></button>
    </div>
    <dl>
      {fig.definition && <><dt>Definition</dt><dd>{fig.definition}</dd></>}
      <dt>Pricing basis</dt><dd>{fig.basis}</dd>
      {fig.includes && <><dt>Included</dt><dd>{fig.includes}</dd></>}
      {fig.excludes && <><dt>Excluded</dt><dd>{fig.excludes}</dd></>}
      {fig.churn && <><dt>Churn</dt><dd>{fig.churn}</dd></>}
      {fig.coverage && <><dt>Coverage</dt><dd>{fig.coverage}</dd></>}
      {fig.note && <><dt>Note</dt><dd>{fig.note}</dd></>}
    </dl>
    {fig.evidence && onSection && <button type="button" className="fw-detail-action" onClick={() => onSection(fig.evidence)}>Open {fig.evidence} evidence</button>}
  </div>;
}

export default function FinancialSummary({ totals, bridge, coverage, onSection }) {
  const summary = buildFinancialSummary({ totals, bridge, coverage });
  const [open, setOpen] = useState(null);
  const [expanded, setExpanded] = useState(false);
  if (!summary) return null;
  const all = [...summary.primary, ...summary.groups.flatMap(group => group.figures)];
  const selected = all.find(fig => fig.id === open) ?? null;
  const toggle = id => setOpen(current => (current === id ? null : id));
  return <div className="fw-summary-inner">
    <div className="fw-primary">
      {summary.primary.map(fig => <Figure key={fig.id} fig={fig} open={open === fig.id} onOpen={() => toggle(fig.id)}/>)}
    </div>
    {selected && <Detail fig={selected} onSection={onSection} onClose={() => setOpen(null)}/>}
    <button type="button" className="fw-more" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
      <ChevronDown size={13} aria-hidden="true" data-flip={expanded || undefined}/>
      <span>{expanded ? 'Hide additional figures' : 'Additional financial figures'}</span>
    </button>
    {expanded && <div className="fw-groups">
      {summary.groups.map(group => <section key={group.id} className="fw-group" aria-label={group.label}>
        <h4>{group.label}</h4>
        <p>{group.note}</p>
        <div className="fw-group-figs">
          {group.figures.map(fig => <Figure key={fig.id} fig={fig} open={open === fig.id} onOpen={() => toggle(fig.id)}/>)}
        </div>
      </section>)}
    </div>}
    <p className="fw-note">{summary.note}</p>
  </div>;
}