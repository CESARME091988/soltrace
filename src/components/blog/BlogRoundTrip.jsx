// What quantity-conserving allocation looks like: one inflow, one committed set
// of counterparty groups, and a group left alone.
export default function BlogRoundTrip() {
  return <div className="alloc">
    <div className="alloc-head">
      <span className="alloc-chip">One inflow</span>
      <span className="alloc-hint">same transaction · same token · within tolerance</span>
    </div>
    <ul className="alloc-groups">
      <li data-state="funded">
        <b>Counterparty group A</b>
        <span>funded by this inflow</span>
      </li>
      <li data-state="funded">
        <b>Counterparty group B</b>
        <span>funded by the same inflow</span>
      </li>
      <li data-state="open">
        <b>Counterparty group C</b>
        <span>a separate receipt, not a return</span>
      </li>
    </ul>
    <p className="alloc-foot">A group is consumed once and an inflow is committed once, so the same quantity cannot fund two returns.</p>
  </div>;
}