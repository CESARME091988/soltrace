import { lazy, Suspense, useEffect, useRef, useState } from 'react';

const CaseFlowCanvas = lazy(() => import('@/components/report/CaseFlowCanvas'));
import {Link} from '@tanstack/react-router';
import {wallet} from '@/components/report/data';
import { caseRows as rows } from '@/lib/share-case';
import ShareReport from '@/components/share/ShareReport';

export default function FlowMap({ initialNode = 1 }) {
  const [id, set] = useState(initialNode);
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
    <div ref={canvas} className="flowcanvas relative">
      {visible ? <Suspense fallback={<div role="status" className="grid h-full place-items-center text-sm text-muted-foreground">Loading transfer network…</div>}><CaseFlowCanvas rows={rows} selected={id} onSelect={set}/></Suspense> : placeholder}
    </div>
    <label className="map-picker">Inspect node <select value={id} onChange={e => set(+e.target.value)}>{rows.map(([label], i) => <option value={i} key={i}>{label}</option>)}</select></label>
    <div className="evidence"><div aria-live="polite"><strong>{rows[id][0]}</strong><p>{rows[id][1]}</p><p>Signature: not supplied. {id !== 0 && id !== 1 ? 'Exact timestamp: not supplied.' : ''}</p><ShareReport key={id} caseNode={id}/></div>{id === 1 && <Link viewTransition to="/trace" search={{ address: wallet }}>Inspect wallet →</Link>}</div>
  </>;
}