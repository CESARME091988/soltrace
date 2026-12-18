// The verdict: one paragraph in plain English, then at most four facts, then the
// single place every disclaimer lives. A fact whose figure is still being priced
// renders as a skeleton, never as zero or as a dash that looks like an answer.
export default function Verdict({ paragraph, facts, sources = [], partial, pending = false, children }) {
  return <>
    <section className="cf-verdict cf-verdict-intro" aria-labelledby="cf-verdict-title" aria-busy={pending || undefined}>
    <p className="cf-eyebrow" id="cf-verdict-title">Verdict{partial ? ' · partial capture' : ''}{pending ? ' · pricing' : ''}</p>
    <p className="cf-verdict-text">{paragraph}</p>
    </section>
    {children}
    <div className="cf-verdict" aria-label="Verdict figures and sources">
    <ul className="cf-facts">
      {facts.map(fact => <li key={fact.id}>
        <small>{fact.label}</small>
        {fact.pending
          ? <strong className="cf-fact-skeleton" role="status"><span className="sr-only">Pricing in progress</span></strong>
          : <strong>{fact.value ?? '—'}</strong>}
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
    </div>
  </>;
}