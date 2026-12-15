import SharedEvidenceText from '@/components/share/SharedEvidenceText';

// The snapshot's own summary, kept as cards so the page reads like the live
// document. The longer text stays available but collapsed.
export default function SharedSummaryCards({ report }) {
  return <section className="sc-section">
    <h2>Investigation summary</h2>
    {/* A share taken before the hop count was fixed can still say it reached
        zero hops, which tells the reader nothing. */}
    <p className="sc-summary"><SharedEvidenceText text={report.summary.replace(/\s*Histories reached 0 hops[^.]*\./, '')}/></p>
    {!!report.facts.length && <div className="sc-cards">
      {report.facts.map((line, index) => <article key={index} className="sc-card"><SharedEvidenceText text={line}/></article>)}
    </div>}
    {!!report.steps.length && <details className="sc-details">
      <summary>Hop-by-hop breakdown</summary>
      <ol>{report.steps.map((step, index) => <li key={index}><SharedEvidenceText text={step}/></li>)}</ol>
    </details>}
    {!!report.narrative.length && <details className="sc-details">
      <summary>Investigation narrative</summary>
      {report.narrative.map((line, index) => <p key={index}><SharedEvidenceText text={line}/></p>)}
    </details>}
  </section>;
}