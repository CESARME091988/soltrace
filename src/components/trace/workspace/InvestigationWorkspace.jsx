import { useEffect, useRef } from 'react';
import { Download, Maximize2, Network, Pause, Play, Square } from 'lucide-react';
import TraceReport from '@/components/trace/TraceReport';
import ShareReport from '@/components/share/ShareReport';
import InvestigationNav from '@/components/trace/InvestigationNav';
import Address from '@/components/Address';
import '@/components/trace/workspace/workspace.css';

// The investigation case file: one command bar, then the report itself. The
// module rail, the metric tiles and the right-hand panel are gone; the report
// carries its own chapter navigation, verdict and evidence.
export default function InvestigationWorkspace({
  view, name, capture, checkpoint, busy, wait, canResume, priced, onPriced, onDestinations,
  reportProps, readOnly = false, onPause, onResume, onStop, onReturnToVisualization,
}) {
  const shell = useRef(null);
  const canResumeCapture = !busy && (view.remaining > 0) && !view.stopped;

  // Anything that still asks the workspace for a module or a section is handed to
  // the report, which maps it to the chapter that now holds it.
  useEffect(() => {
    const onOpen = event => {
      const section = event.detail?.section ?? event.detail?.module;
      if (section) window.dispatchEvent(new CustomEvent('soltrace:trace-guide', { detail: { type: 'section', id: section } }));
    };
    window.addEventListener('soltrace:open-module', onOpen);
    return () => window.removeEventListener('soltrace:open-module', onOpen);
  }, []);

  function toggleFullscreen() {
    if (window.document.fullscreenElement) window.document.exitFullscreen?.();
    else shell.current?.requestFullscreen?.();
  }

  const exportFile = () => document.getElementById('case')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return <section className="ws-inv" data-case="true" ref={shell} aria-label="Investigation case file">
    <header className="ws-bar">
      <div className="ws-bar-id">
        <h2 className="ws-bar-name" title={name || 'Wallet investigation'}>{name || 'Wallet investigation'}</h2>
        <span className="ws-bar-wallet"><Address address={view.root} chain="Solana"/></span>
        <span className="ws-bar-network">Solana</span>
      </div>

      <div className="ws-bar-state">
        <span className="ws-bar-pill" data-state={capture.state}>{capture.label}</span>
        {onPause && busy && <button type="button" className="ws-bar-ctl" onClick={onPause} aria-label="Pause capture" title="Pause capture"><Pause size={13} aria-hidden="true"/></button>}
        {onResume && canResumeCapture && <button type="button" className="ws-bar-ctl" disabled={wait || !canResume} onClick={onResume} aria-label="Resume capture" title="Resume capture"><Play size={13} aria-hidden="true"/></button>}
        {onStop && (busy || canResumeCapture) && <button type="button" className="ws-bar-ctl" onClick={onStop} aria-label="Stop capture" title="Stop capture"><Square size={12} aria-hidden="true"/></button>}
        <span className="ws-bar-checkpoint" data-state={checkpoint.state} title={checkpoint.text}>{checkpoint.text}</span>
      </div>

      <div className="ws-bar-actions">
        <button type="button" onClick={onReturnToVisualization} title="Return to the live visualization"><Network size={15} aria-hidden="true"/><span>Visualization</span></button>
        {!readOnly && <ShareReport key={view.root} view={view} tier={reportProps.tier} investigationId={reportProps.investigationId} busy={busy}/>}
        <button type="button" onClick={exportFile} title="Export this investigation"><Download size={15} aria-hidden="true"/><span>Export case file</span></button>
        <button type="button" onClick={toggleFullscreen} title="Fullscreen workspace" aria-label="Fullscreen workspace"><Maximize2 size={15} aria-hidden="true"/></button>
        <details className="ws-bar-more">
          <summary aria-label="More investigation actions">More</summary>
          <div className="ws-bar-more-list">
            <InvestigationNav className="ws-bar-more-nav"/>
          </div>
        </details>
      </div>
    </header>

    <div className="ws-main">
      <div className="ws-center" data-module="document">
        <TraceReport
          {...reportProps}
          modules={null}
          onPriced={onPriced}
          onDestinations={onDestinations}
        />
      </div>
    </div>
  </section>;
}