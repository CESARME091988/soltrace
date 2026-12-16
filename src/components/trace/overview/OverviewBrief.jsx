// The brief: the strongest supported observations, each with the module that
// holds its evidence. It is a summary, never a substitute for the document.
export default function OverviewBrief({ sentences, evidence, onModule, busy }) {
  return <section className="ov-brief" aria-label="Investigation brief">
    <p className="ov-kicker">Investigation brief {busy ? <span>· capture still running</span> : null}</p>
    {sentences.length
      ? <ol className="ov-sentences">{sentences.map(line => <li key={line}>{line}</li>)}</ol>
      : <p className="ov-empty">Nothing has been retrieved yet, so no observation is supported.</p>}
    {evidence.length > 0 && <div className="ov-evidence">
      {evidence.map(item => <button key={item.module} type="button" onClick={() => onModule(item.module)}>{item.label}</button>)}
    </div>}
  </section>;
}