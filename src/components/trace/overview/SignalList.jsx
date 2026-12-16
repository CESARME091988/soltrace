// The observations the retrieved pages support, then what they cannot answer.
// An empty list stays empty: no signal is invented to fill the space.
export default function SignalList({ signals, unknown, onModule, onWallet }) {
  return <section className="ov-panel ov-signals" aria-label="Investigation signals">
    <header>
      <h3>Signals</h3>
      <p>{signals.length ? `${signals.length} supported observation${signals.length === 1 ? '' : 's'}` : 'No observation is supported yet'}</p>
    </header>
    <ul>
      {signals.map(signal => <li key={signal.id} data-tone={signal.tone}>
        <button type="button" onClick={() => (signal.address ? onWallet(signal.address) : onModule(signal.module))}>
          <span className="ov-dot" aria-hidden="true"/>
          <span>{signal.text}</span>
        </button>
      </li>)}
    </ul>
    {unknown.length > 0 && <div className="ov-unknown">
      <p>Not established</p>
      <ul>{unknown.map(line => <li key={line}>{line}</li>)}</ul>
    </div>}
  </section>;
}