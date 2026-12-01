import '@/components/report/roadmap.css';

const phases = [
  { title: 'Free workspace', status: 'Live', items: ['Trace Solana wallets, inspect transfers, and save or share investigations. No coin is required.'] },
  { title: 'Coin payments', status: 'Planned', items: ['Use SolTrace Coin (TRACE) to pay for optional app extras if paid features are introduced.'] },
  { title: 'Holder discounts', status: 'Planned', items: ['Holding TRACE could qualify a wallet for lower prices on eligible extras. Discount rates and minimum holdings are not set.'] },
  { title: 'Holder features', status: 'Exploring', items: ['Possible perks include early access to new investigation tools or advanced watchlists. The feature list is not final.'] },
];

export default function RoadmapScene() {
  return <section className="scene roadmap-scene" id="roadmap" aria-labelledby="roadmap-title"><div className="rwrap roadmap-content">
    <header className="roadmap-intro"><small>WORKSPACE / ROADMAP</small><h1 id="roadmap-title">SolTrace Coin roadmap</h1><p>Wallet tracing stays free. TRACE is planned for optional payments and holder benefits, not as a requirement to investigate a wallet.</p></header>
    <div className="roadmap-grid">{phases.map(({title,status,items}) => <article key={title} className="roadmap-phase" data-live={status === 'Live'}><div className="roadmap-phase-heading"><h3>{title}</h3><span className="roadmap-status">{status}</span></div><ul>{items.map(item => <li key={item}>{item}</li>)}</ul></article>)}</div>
    <footer className="roadmap-footer"><p>Coin payments and holder benefits are not live. No launch date has been announced.</p></footer>
  </div></section>;
}