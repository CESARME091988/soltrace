import { lazy, Suspense, useEffect, useRef, useState } from 'react';

const CaseFlowCanvas = lazy(() => import('@/components/report/CaseFlowCanvas'));
import {Link} from '@tanstack/react-router';
import {wallet} from '@/components/report/data';
const rows=[['Binance 2','Five reported hot-wallet transfers, 20:10:18 to 20:33:29 UTC.',0,1],['Listed wallet','Received approximately 970,521 SOL on October 29.',1,1],['USDC swaps','Small batches swapped every few minutes.',2,1],['Circle CCTP','Over 300 transfers; at least 31.2M USDC. Median receipt-to-burn time under two minutes.',3,1],...['Ethereum · 28.26M','Avalanche · 2.7M','Arbitrum · 0.23M','Base · 0.7M','Polygon · 0.01M'].map((s,i)=>[s,'Reported destination: '+s+' USDC.',4,i]),['Memecoin detour','Secondary branch attributed to Anceta research in the case brief.',2,3],['7SDu…Q2fK','18,573 SOL received in ten transfers.',2,4],['35 wallets','17,351 SOL forwarded; 27 wallets received 500 SOL each.',3,4]];

export default function FlowMap() {
  const [id, set] = useState(1);
  const [visible, setVisible] = useState(false);
  const canvas = useRef(null);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setVisible(true);
      observer.disconnect();
    }, { rootMargin: '300px' });
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, []);

  const placeholder = <div className="grid h-full place-items-center text-sm text-muted-foreground">Transfer network loads as you scroll.</div>;
  return <>
    <h3>Follow the funds</h3><p>Select a node to inspect the reported flow.</p>
    <div ref={canvas} className="flowcanvas">
      {visible ? <Suspense fallback={<div role="status" className="grid h-full place-items-center text-sm text-muted-foreground">Loading transfer network…</div>}><CaseFlowCanvas rows={rows} onSelect={set}/></Suspense> : placeholder}
    </div>
    <label className="map-picker">Inspect node <select value={id} onChange={e => set(+e.target.value)}>{rows.map(([label], i) => <option value={i} key={i}>{label}</option>)}</select></label>
    <div className="evidence"><div aria-live="polite"><strong>{rows[id][0]}</strong><p>{rows[id][1]}</p><p>Signature: not supplied. {id !== 0 && id !== 1 ? 'Exact timestamp: not supplied.' : ''}</p></div>{id === 1 && <Link viewTransition to="/trace" search={{ address: wallet }}>Inspect wallet →</Link>}</div>
  </>;
}