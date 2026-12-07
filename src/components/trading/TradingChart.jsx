import { ExternalLink } from 'lucide-react';
import '@/components/trading/trading-view.css';

const PAIR = '4hN722cojwmgiFCfBjPH9BoN4tnTMbXe1HKH4EobTMjR';
const CHART_SRC = `https://www.dextools.io/widget-chart/en/solana/pe-light/${PAIR}?theme=dark&chartType=1&chartResolution=1&drawingToolbars=false&showTradeHistory=true&chartInUsd=true`;
const PAIR_URL = `https://www.dextools.io/app/solana/pair-explorer/${PAIR}`;

export default function TradingChart() {
  return <section className="tv-panel" aria-labelledby="tv-source">
    <header className="tv-head">
      <div>
        <p className="tv-label" id="tv-source">DEXTools</p>
        <h2 className="tv-pair">TRACE · SOL</h2>
      </div>
      <a className="tv-link" href={PAIR_URL} target="_blank" rel="noopener noreferrer">
        Open pair <ExternalLink size={14} aria-hidden="true" />
      </a>
    </header>
    <iframe
      id="dextools-widget"
      title="Live TRACE chart on DEXTools"
      src={CHART_SRC}
      loading="lazy"
      className="tv-frame"
    />
  </section>;
}