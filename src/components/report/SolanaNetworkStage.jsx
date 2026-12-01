import { Suspense, useRef, useState } from 'react';
import { Maximize, Minimize, Scan } from 'lucide-react';
import SolanaCaseExplorer from '@/components/report/SolanaCaseExplorer';
import { useNetworkFullscreen } from '@/hooks/useNetworkFullscreen';

export default function SolanaNetworkStage({ Graph, placeholder, mode, onInspect }) {
  const [scope, setScope] = useState(null);
  const [graph, setGraph] = useState(null);
  const opener = useRef(null);
  const reset = useRef(null);
  const { expanded, toggle } = useNetworkFullscreen();
  function open(next, element) {
    if (element && !element.closest('.solana-network-panel')) { opener.current = element; onInspect?.(); }
    setScope(next);
  }
  function close() {
    setScope(null);
    (opener.current?.isConnected ? opener.current : reset.current)?.focus({ preventScroll: true });
  }
  return <div className="solana-network-stage">
    <div className="solana-scene-graph solana-network-frame" data-expanded={expanded}>
      <div className="solana-network-canvas">
        {Graph ? <Suspense fallback={placeholder}><Graph scope={scope} onOpen={open} onInit={setGraph} mode={mode} /></Suspense> : placeholder}
      </div>
      <div className="solana-network-toolbar" role="group" aria-label="Transfer Network controls">
        <button data-command="fit" ref={reset} type="button" disabled={!graph} onClick={() => graph.fitView({ padding: .1, maxZoom: 1.35 })}><Scan size={15} aria-hidden="true" /> Reset view</button>
        <button type="button" data-command="graph-fullscreen" disabled={!graph} onClick={toggle}>{expanded ? <Minimize size={15} aria-hidden="true" /> : <Maximize size={15} aria-hidden="true" />}{expanded ? 'Exit fullscreen' : 'Fullscreen'}</button>
      </div>
      {!scope && <p className="solana-network-hint">Select a node or route to inspect evidence.</p>}
      {scope && <SolanaCaseExplorer scope={scope} onOpen={open} onClose={close} showSummary={mode === 'orbit' && scope.kind === 'node'} />}
    </div>
  </div>;
}