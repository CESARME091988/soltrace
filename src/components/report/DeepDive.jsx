import { useEffect, useRef, useState } from 'react';
import SolanaNetworkStage from '@/components/report/SolanaNetworkStage';
import SolanaSceneGraph from '@/components/report/SolanaSceneGraph';
import '@/components/report/solana-scene.css';

export default function DeepDive({ mode = 'flow' }) {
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
  return <div ref={scene} className="doc-graph doc-case-graph">
    <SolanaNetworkStage placeholder={placeholder} Graph={visible ? SolanaSceneGraph : null} mode={mode} />
  </div>;
}