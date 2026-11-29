import { useEffect, useRef } from 'react';
import { chains } from '@/components/report/data';

export default function ChainScene() {
  const grid = useRef(null);
  useEffect(() => {
    const element = grid.current;
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      element.classList.add('chain-grid-entered');
      observer.disconnect();
    }, { threshold: .25 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <div className="rwrap final-scene-content">
    <small>02 / NETWORK EXPOSURE</small>
    <h2 id="network-title">Chain breakdown</h2>
    <dl className="chain-grid" ref={grid}>
      {chains.map(([name, amount, note], index) => <div key={name} style={{ '--chain': `var(--${name.toLowerCase()})`, '--order': index }}>
        <dt>{name}</dt><dd className="chain-figure">{amount}</dd><dd className="chain-note">{note}</dd>
      </div>)}
    </dl>
    <details><summary>Bitcoin address distribution</summary><p>Of 19 FBI-listed addresses, 17 reportedly received exactly 1,000 BTC each; the others received 832.5 and 437.7 BTC. The rounded total of 18,270 BTC was valued at about $1.1B and reported unmoved as of November 29. This wallet valuation is distinct from the $1.5B chain estimate.</p></details>
  </div>;
}