import '@/components/report/roadmap.css';

const phases = [
  { title: 'LIVE', status: 'Shipping', items: ['Case file 001, the Binance breach', 'Full-viewport Solana transfer map', 'Trace any Solana wallet', 'Pay tiers in SOL'] },
  { title: 'NEXT', status: 'Building', items: ['Accept TRACE for the same tiers, about 20% under the SOL price', 'Public treasury address and the mint, shown on this page once they exist', 'Payment check is the same as SOL: confirmed transfer, correct mint, correct amount, used once'] },
  { title: 'THEN', status: 'Planned', items: ['Saved investigations', 'Share cards for X, with shorter cards for other networks', 'A public label directory for exchanges, bridges, and known services'] },
  { title: 'LATER', status: 'Exploring', items: ['Watchlists', 'More public case files', 'An investigator API', 'Other chains as context only. Tracing stays Solana.'] },
];

export default function RoadmapScene() {
  return <section className="scene roadmap-scene" id="roadmap" aria-labelledby="roadmap-title">
    <div className="rwrap roadmap-content">
      <div className="roadmap-intro">
        <small>07 / ROADMAP</small>
        <h2 id="roadmap-title">What ships next</h2>
        <p>Solana investigations first. SOL remains the way to pay. A SolTrace token (ticker TRACE) is planned only as a second way to pay for the same traces, at a discount. It is not equity, not a share of revenue, and it can go to zero.</p>
      </div>
      <div className="roadmap-grid">
        {phases.map(({ title, status, items }) => <article key={title} className="roadmap-phase" data-live={title === 'LIVE'}>
          <div className="roadmap-phase-heading"><h3>{title}</h3><span className="roadmap-status">{status}</span></div>
          <ul>{items.map(item => <li key={item}>{item}</li>)}</ul>
        </article>)}
      </div>
      <aside className="roadmap-intention" aria-labelledby="roadmap-intention-title">
        <h3 id="roadmap-intention-title">Token intention</h3>
        <ul>
          <li>Fixed supply. Mint authority and freeze authority revoked before any public liquidity.</li>
          <li>Utility is a discount on traces. Holding TRACE does not pay a dividend.</li>
          <li>SOL always works. TRACE is optional.</li>
        </ul>
      </aside>
      <footer className="roadmap-footer"><p>Plans move. Anything not marked Live is not a promise of a date or a price.</p></footer>
    </div>
  </section>;
}