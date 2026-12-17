// The Money Flow workspace: four coordinated sections, one of which dominates.
//
//   summary       what the priced evidence says, in four primary figures
//   flow          the money flow visualization, given the height it needs
//   intelligence  destination and asset evidence
//   evidence      the audit figures and the priced transfer table
//
// The shell only arranges what it is given. Every figure, chart and control is
// supplied by the component that already owned it, so nothing here calculates a
// financial result and no feature is lost by being moved.
export default function FinancialWorkspace({ summary, unpriced, flow, intelligence, evidence }) {
  if (unpriced) {
    return <div className="fw" data-mode="unpriced">
      <section className="fw-unpriced-slot" aria-label="Observed evidence">{unpriced}</section>
      {evidence && <section className="fw-evidence" aria-label="Financial evidence">{evidence}</section>}
    </div>;
  }
  return <div className="fw" data-mode="priced">
    {summary && <section className="fw-summary" aria-label="Financial summary">{summary}</section>}
    {flow && <section className="fw-flow" aria-label="Money flow visualization">{flow}</section>}
    {(intelligence || evidence) && <div className="fw-lower">
      {intelligence && <section className="fw-intel" aria-label="Destination and asset intelligence">{intelligence}</section>}
      {evidence && <section className="fw-evidence" aria-label="Financial evidence">{evidence}</section>}
    </div>}
  </div>;
}