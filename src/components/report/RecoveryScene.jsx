import TraceSceneLink from '@/components/report/TraceSceneLink';

const indicators = [
  ['Bitcoin CoinJoin activity', '$247M'],
  ['USDT frozen by Tether', '$1.56B'],
  ['USDC frozen by Circle', '$823M'],
  ['Binance replenishment as of Oct 31', <a href="https://www.binance.com/en/blog/community/3229153443759566763">98% <span>of impacted token assets</span></a>],
];

export default function RecoveryScene() {
  return <div className="rwrap final-scene-content">
    <small>04 / RECOVERY MONITOR</small>
    <h2 id="status-title">Current status</h2>
    <dl className="recovery-grid">
      {indicators.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className="recovery-note">
      <small>23 NOV 2026 / COUNSEL REPORT</small>
      <h3>Abu Dhabi freezing injunction</h3>
      <p><a href="https://www.gibsondunn.com/gibson-dunn-secures-6-5-billion-worldwide-freezing-order-for-binance/">Binance’s counsel reported</a> a $6.5 billion worldwide freezing injunction from the ADGM Courts by November 23. The order is not a recovery total. The December 1 date in the brief has not been verified.</p>
    </div>
    <TraceSceneLink />
  </div>;
}