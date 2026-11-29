import { useEffect } from 'react';
import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import CaseHero from '@/components/report/CaseHero';
import Timeline from '@/components/report/Timeline';
import DeepDive from '@/components/report/DeepDive';
import { chains, alertUrl } from '@/components/report/data';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import '@/components/report/report.css';
import '@/components/nav/scenes.css';

export const Route = createFileRoute('/')({
  head: () => soltracePageMeta('Binance breach: case file 001 | SolTrace', 'An annotated report on the October 2026 Binance breach, with a timeline, network estimates and Solana fund flows.'),
  component: Report,
});

function Report() {
  const hash = useRouterState({ select: state => state.location.hash });
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('snap-scenes');
    return () => root.classList.remove('snap-scenes');
  }, []);
  useEffect(() => {
    const id = hash?.replace(/^#/, '');
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [hash]);
  return <div className="report">
    <main className="scenes">
      <section className="scene" id="case-file"><CaseHero /></section>
      <section className="scene" id="timeline" aria-labelledby="timeline-title"><Timeline /></section>
      <section className="scene" id="network"><div className="rwrap">
        <small>02 / NETWORK EXPOSURE</small><h2>Chain breakdown</h2>
        <div className="chain-row">{chains.map(([name, amount, note]) => <article key={name} style={{ '--chain': `var(--${name.toLowerCase()})` }}><strong>{name}</strong><div className="metric">{amount}</div><p>{note}</p></article>)}</div>
        <details><summary>Bitcoin address distribution</summary><p>Of 19 FBI-listed addresses, 17 reportedly received exactly 1,000 BTC each; the others received 832.5 and 437.7 BTC. The rounded total of 18,270 BTC was valued at about $1.1B and reported unmoved as of November 29. This wallet valuation is distinct from the $1.5B chain estimate.</p></details>
      </div></section>
      <section className="scene" id="wallet" aria-labelledby="solana-scene-title"><DeepDive /></section>
      <section className="scene" id="status"><div className="rwrap">
        <small>04 / RECOVERY MONITOR</small><h2>Current status</h2>
        <table><tbody>{[['Bitcoin CoinJoin activity', '$247M'], ['USDT frozen by Tether', '$1.56B'], ['USDC frozen by Circle', '$823M'], ['Binance replenishment as of Oct 31', <a href="https://www.binance.com/en/blog/community/3229153443759566763">98% of impacted token assets</a>]].map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}</tbody></table>
        <div className="callout"><small>23 NOV 2026 / COUNSEL REPORT</small><h3>Abu Dhabi freezing injunction</h3><p><a href="https://www.gibsondunn.com/gibson-dunn-secures-6-5-billion-worldwide-freezing-order-for-binance/">Binance’s counsel reported</a> a $6.5 billion worldwide freezing injunction from the ADGM Courts by November 23. The order is not a recovery total. The December 1 date in the brief has not been verified.</p></div>
      </div></section>
      <section className="scene" id="investigate"><div className="rwrap">
        <small>06 / INVESTIGATE</small><h2>Inspect a Solana wallet</h2>
        <Link viewTransition className="action" to="/trace">Trace Any Wallet <ArrowUpRight size={16} /></Link>
        <footer><a href={alertUrl} target="_blank" rel="noreferrer">FBI alert · October 31, 2026 ↗</a><p>Public-information research only. The FBI advisory describes the attribution and a loss exceeding $6 billion. Detailed amounts and flows are estimates from the supplied brief, not independently verified live balances. Transaction-level signatures were not supplied; an association does not establish ownership.</p></footer>
      </div></section>
    </main>
  </div>;
}