import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import Address from '@/components/Address';
import Amount from '@/components/Amount';
import SolanaSceneInspector from '@/components/report/SolanaSceneInspector';
import SolanaCaseExplorer from '@/components/report/SolanaCaseExplorer';
import { wallet } from '@/components/report/data';
import WalletBalances from '@/components/WalletBalances';
import { useWalletBalances } from '@/hooks/useWalletBalances';
import '@/components/report/solana-scene.css';

const SolanaSceneGraph = lazy(() => import('@/components/report/SolanaSceneGraph'));

export default function DeepDive() {
  const scene = useRef(null);
  const [visible, setVisible] = useState(false);
  const balances = useWalletBalances({ shareId: 'case-001', enabled: visible });
  const [selected, select] = useState(1);
  const [scope, setScope] = useState(null);
  const opener = useRef(null);
  function open(next, element) {
    if (element) opener.current = element;
    if (next.kind === 'node') select(Number(next.id));
    setScope(next);
  }
  function inspectNode(index, element) { open({ kind: 'node', id: String(index) }, element); }
  function inspectRoute(id, element) { open({ kind: 'route', id }, element); }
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
      <h2 id="solana-scene-title">Solana deep dive</h2>
      <p>Reported fund flows · 29 Oct 2026</p>
    </div>
    <div className="solana-scene-metric">
      <small>REPORTED INFLOW</small>
      <strong><Amount units="970521000000000" /></strong>
      <Address address={wallet} />
    </div>
    <div className="solana-scene-graph">
      {visible ? <Suspense fallback={placeholder}><SolanaSceneGraph selected={selected} onSelect={inspectNode} onRoute={inspectRoute} /></Suspense> : placeholder}
    </div>
    <SolanaSceneInspector selected={selected} onSelect={inspectNode} onRoute={inspectRoute} />
    {visible && <div className="col-span-full"><WalletBalances query={balances}/></div>}
    <SolanaCaseExplorer scope={scope} onOpen={open} onClose={() => { select(1); setScope(null); }} opener={opener} />
  </div>;
}