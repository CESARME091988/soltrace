import { useState } from 'react';
import { KINDS } from '@/lib/trace-briefing';
import '@/components/trace/phase2.css';

// The briefing TRACE presents on its own once capture stops. Every action opens
// a section or wallet that already exists in this report.
export default function TraceBriefing({ briefing, onSection, onWallet }) {
  const [open, setOpen] = useState(true);
  if (!briefing?.sections?.length) return null;
  const claims = briefing.sections.reduce((total, section) => total + section.claims.length, 0);
  return <section className="tb-brief" aria-label="TRACE briefing">
    <div className="tb-head">
      <h2>TRACE · initial briefing</h2>
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open}>{open ? 'Hide briefing' : 'Show briefing'}</button>
    </div>
    <p className="tb-lede">
      {briefing.partial ? 'This is a partial capture, so the briefing covers only the pages read.' : 'Capture is finished.'} {claims} statements below, each labelled with what kind of statement it is.
    </p>
    {open && <>
      <div className="tb-sections">
        {briefing.sections.map(section => <article className="tb-section" key={section.id}>
          <h3><b>{section.id}</b>{section.title}</h3>
          {section.claims.map((claim, index) => <div className="tb-claim" key={`${section.id}-${index}`}>
            <span className="tb-kind" data-kind={claim.kind}>{KINDS[claim.kind] ?? claim.kind}</span>
            <p>{claim.text}</p>
            {claim.actions?.length > 0 && <div className="tb-actions">
              {claim.actions.map(action => <button key={action.label} type="button"
                onClick={() => action.wallet ? onWallet(action.wallet) : onSection(action.section)}>{action.label}</button>)}
            </div>}
          </div>)}
        </article>)}
      </div>
      <p className="tb-caveat">Transaction relationships alone never establish ownership, intent, fraud or wrongdoing. Anything not labelled OBSERVED is a reading of the data, not a finding.</p>
    </>}
  </section>;
}