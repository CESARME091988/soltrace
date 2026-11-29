import { lazy, useEffect, useRef, useState } from 'react';
import SolanaNetworkStage from '@/components/report/SolanaNetworkStage';
import '@/components/report/solana-scene.css';

const SolanaSceneGraph = lazy(() => import('@/components/report/SolanaSceneGraph'));

export default function DeepDive() {
  const scene = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!('IntersectionObserver' in window)) { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setVisible(true);
      observer.disconnect();
    }, { rootMargin: '300px' });
    observer.observe(scene.current);
    return () => observer.disconnect();
  }, []);
  const placeholder = <div className="grid h-full place-items-center text-sm text-muted-foreground" role="status">{visible ? 'Loading Solana flow map…' : 'Flow map loads as you scroll.'}</div>;
  return <div ref={scene} className="solana-scene">
    <div className="solana-scene-heading">
      <small>03 / WALLET INTELLIGENCE</small>
      <h2 id="solana-scene-title">Transfer Network</h2>
      <p>Solana deep dive · Reported fund flows · 29 Oct 2026</p>
    </div>
    <SolanaNetworkStage placeholder={placeholder} Graph={visible ? SolanaSceneGraph : null} />
  </div>;
}