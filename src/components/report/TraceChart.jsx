import { ExternalLink } from 'lucide-react';
import '@/components/report/trace-chart.css';

const CHART_SRC = 'https://www.dextools.io/widget-chart/en/solana/pe-light/4hN722cojwmgiFCfBjPH9BoN4tnTMbXe1HKH4EobTMjR?theme=dark&chartType=1&chartResolution=1&drawingToolbars=false&showTradeHistory=true&chartInUsd=true';
const CHART_URL = 'https://www.dextools.io/app/solana/pair-explorer/4hN722cojwmgiFCfBjPH9BoN4tnTMbXe1HKH4EobTMjR';

export default function TraceChart() {
  return <div className="trace-chart">
    <iframe
      id="dextools-widget"
      title="Live SolTrace ($TRACE) chart on DEXTools"
      src={CHART_SRC}
      loading="lazy"
      className="trace-chart-frame"
    />
    <a className="trace-chart-link" href={CHART_URL} target="_blank" rel="noopener noreferrer">
      Open in DEXTools <ExternalLink size={14} aria-hidden="true" />
    </a>
  </div>;
}