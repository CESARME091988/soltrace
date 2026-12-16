import { useState } from 'react';
import { KINDS } from '@/lib/trace-briefing';
import '@/components/trace/phase2.css';

function Claim({ claim, onSection, onWallet }) {
  return <div className="tb-claim">
    <span className="tb-kind" data-kind={claim.kind}>{KINDS[claim.kind] ?? claim.kind}</span>
    <p>{claim.text}</p>
    {claim.actions?.length > 0 && <div className="tb-actions">
      {claim.actions.map(action => <button key={action.label} type="button"
        onClick={() => action.wallet ? onWallet(action.wallet) : onSection(action.section)}>{action.label}</button>)}
    </div>}
  </div>;
}

// A short brief, not a report: the counts, three sentences about what the pages
// show, and two next steps. Every action opens a section or wallet that already
// exists in this report.
export default function TraceBriefing({ briefing, onSection, onWallet }) {
  const [open, setOpen] = useState(true);
  if (!briefing?.summary?.length) return null;
  return <section className="tb-brief" aria-label="TRACE briefing">
    <div className="tb-head">
      <h2>TRACE · brief</h2>
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open}>{open ? 'Hide brief' : 'Show brief'}</button>
    </div>
    <p className="tb-headline">{briefing.headline}{briefing.partial ? ' · partial capture' : ''}</p>
    {open && <>
      <div className="tb-summary">
        {briefing.summary.map((claim, index) => <Claim key={`summary-${index}`} claim={claim} onSection={onSection} onWallet={onWallet}/>)}
      </div>
      {briefing.next?.length > 0 && <div className="tb-summary tb-next">
        {briefing.next.map((claim, index) => <Claim key={`next-${index}`} claim={claim} onSection={onSection} onWallet={onWallet}/>)}
      </div>}
      <p className="tb-caveat">Transaction relationships alone never establish ownership, intent, fraud or wrongdoing. Anything not labelled OBSERVED is a reading of the data, not a finding.</p>
    </>}
  </section>;
}