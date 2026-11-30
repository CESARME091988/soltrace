import { createFileRoute } from '@tanstack/react-router';
import WlfiObject from '@/components/wlfi/WlfiObject';
import CaseChapters from '@/components/report/CaseChapters';
import CaseFilm from '@/components/report/CaseFilm';
import WlfiMarkets from '@/components/wlfi/WlfiMarkets';
import WlfiTimeline from '@/components/wlfi/WlfiTimeline';
import WlfiMap from '@/components/wlfi/WlfiMap';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import '@/components/report/report.css';
import '@/components/nav/scenes.css';
import '@/components/wlfi/wlfi.css';

export const Route = createFileRoute('/wlfi')({
  head: () => soltracePageMeta('Case file 002. WLFI on Solana. | SolTrace', 'The WLFI mint on Solana, the Ethereum market, and what public records show about the Strategic Reserve ETH sale.'),
  component: WlfiCase,
});

function WlfiCase() {
  return <div className="report">
    <main className="scenes wlfi-case case-investigation">
      <CaseChapters to="/wlfi" title="002 / WLFI on Solana" chapters={[
        ['object', 'Solana mint'], ['markets', 'Markets'], ['timeline', 'Timeline'], ['status', 'Open trace'],
      ]} />
      <section className="scene wlfi-hero" aria-labelledby="wlfi-hero">
        <div className="rwrap">
          <small>Case file 002. WLFI on Solana.</small>
          <h1 id="wlfi-hero">The mint is <span>not the treasury.</span></h1>
          <p>World Liberty Financial · opened <time dateTime="2025-09-01">1 Sep 2025</time> · Solana supply is not the Ethereum supply.</p>
        </div>
      </section>
      <CaseFilm id="002" />
      <section className="scene" id="object" aria-labelledby="wlfi-object"><WlfiObject /></section>
      <section className="scene" id="markets" aria-labelledby="wlfi-markets"><WlfiMarkets /></section>
      <section className="scene" id="timeline" aria-labelledby="wlfi-timeline"><WlfiTimeline /></section>
      <section className="scene" id="status" aria-labelledby="wlfi-trace">
        <div className="rwrap wlfi-content">
          <small>04 / OPEN TRACE</small>
          <h2 id="wlfi-trace">The Solana question.</h2>
          <p className="wlfi-question">Nothing public shows the Solana mint received those proceeds. That is the open trace.</p>
          <WlfiMap />
          <footer><small>Case file 002 · sol-trace.app/wlfi</small><p>Public-information research only. An association is not ownership. Accusations are not findings. Figures are from reporting on 28–29 Nov 2026, not live balances.</p></footer>
        </div>
      </section>
    </main>
  </div>;
}