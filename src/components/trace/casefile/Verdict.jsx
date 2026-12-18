// The verdict: one paragraph in plain English, then at most four facts, then the
// single place every disclaimer lives.
export default function Verdict({ paragraph, facts, sources = [], partial }) {
  return <section className="cf-verdict" aria-labelledby="cf-verdict-title">
    <p className="cf-eyebrow" id="cf-verdict-title">Verdict{partial ? ' · partial capture' : ''}</p>
    <p className="cf-verdict-text">{paragraph}</p>
    <ul className="cf-facts">
      {facts.map(fact => <li key={fact.id}>
        <small>{fact.label}</small>
        <strong>{fact.value}</strong>
        {fact.note && <em>{fact.note}</em>}
      </li>)}
    </ul>
    <details className="cf-reading">
      <summary>How to read this report</summary>
      <ul>
        {sources.map(source => <li key={source}>{source}</li>)}
        <li>A label is an attribution from its listed source. It is not a finding of this trace, and nothing here is a claim about who controls a wallet.</li>
        <li>Pass-through churn is excluded from the verdict and the four facts, because the value did not stay with the wallet.</li>
      </ul>
    </details>
  </section>;
}