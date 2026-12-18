import { useEffect, useState } from 'react';
import FlowDiagram from '@/components/trace/casefile/FlowDiagram';
import FlowPricePreview from '@/components/trace/casefile/FlowPricePreview';
import FlowTimeStrip from '@/components/trace/casefile/FlowTimeStrip';
import { PRICE_ATTRIBUTION } from '@/lib/value-moved-config';
import '@/components/trace/casefile/priced-flow.css';

const percent = (part, total) => (100 * part / total).toLocaleString('en-US', { maximumFractionDigits: 1 });

export default function MoneyFlowHero({ model, onNode, pending, solPrice }) {
  const [peek, setPeek] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [animate, setAnimate] = useState(false);
  useEffect(() => { if (model.pricedFlow) setAnimate(true); }, [model.pricedFlow]);
  const { total, covered, gecko, stale } = model.coverage;
  const open = node => { setPeek(null); setSheet(null); onNode(node); };
  function preview(link, event) {
    const box = event.currentTarget.getBoundingClientRect();
    setPeek({ link, point: { x: Math.max(12, Math.min(window.innerWidth - 344, box.right + 10)), y: Math.max(12, Math.min(window.innerHeight - 395, box.top)) } });
  }
  return <section className="cf-hero cf-priced-hero" aria-labelledby="cf-hero-title" aria-busy={pending || undefined}>
    <header className="cf-priced-head"><div><span className="cf-eyebrow">Historical USD at movement</span><h2 id="cf-hero-title">Follow the money</h2></div>
      <div className="cf-pricing-badges">
        <a className="cf-gecko-badge" href={PRICE_ATTRIBUTION.url} target="_blank" rel="noreferrer"><img src="https://framerusercontent.com/images/ZEEKZ6Q7KpIrkIzeeREeoZ5sXss.svg" alt="" width="68" height="15" draggable={false}/>{gecko > 0 ? 'Historical prices by CoinGecko' : 'CoinGecko historical pricing'}</a>
        <span>{pending ? 'Loading historical prices…' : total && covered ? `${percent(covered, total)}% of transfers priced at block time${stale ? ' · saved pricing' : ''}` : 'Historical prices not available yet'}</span>
        {covered > gecko && gecko > 0 && <small>{percent(gecko, total)}% using CoinGecko · other sources identified per leg</small>}
        <details className="cf-pricing-method"><summary>How pricing works</summary><p>Each leg is valued at its own block time using the available historical price point. CoinGecko market history and pool candles are used where available; a fallback source is named on the leg. The published point can differ from the block time. Unpriced legs are not counted as zero, and today’s quote is only a comparison.</p></details>
      </div>
    </header>
    <FlowDiagram model={model} animate={animate} onNode={open} onLink={(link, event, mobile) => { if (mobile || event.pointerType === 'touch') { setPeek(null); setSheet(link); } else open(link); }} onPeek={preview} onLeave={() => setPeek(null)}/>
    <div className="cf-hero-legend"><span><i aria-hidden="true"/>Traced</span><span><i className="dashed" aria-hidden="true"/>Unresolved</span><span><i className="churn" aria-hidden="true"/>Pass-through churn, excluded</span><span>{model.pricedFlow ? 'Thickness shows historical USD' : 'No historical USD thickness yet'}</span></div>
    <FlowTimeStrip rows={model.outbound} routes={model.routes} onSelect={open}/>
    {peek && !sheet && <FlowPricePreview link={peek.link} point={peek.point} solPrice={solPrice}/>}
    {sheet && <FlowPricePreview key={sheet.id} link={sheet} solPrice={solPrice} onClose={() => setSheet(null)} onEvidence={() => open(sheet)}/>}
  </section>;
}