import { useEffect } from 'react';
import TraceOrb from '@/components/trace-guide/TraceOrb';
import TraceGuidePanel from '@/components/trace-guide/TraceGuidePanel';
import TraceSpotlight from '@/components/trace-guide/TraceSpotlight';
import { useTraceGuide } from '@/components/trace-guide/TraceGuideProvider';

// The guide docks beside the workspace instead of covering it. Collapsed it is
// a single orb, which is also the one action back from Original to Guided.
export default function TraceDock() {
  const guide = useTraceGuide();

  // On a wide screen the document makes room for the dock, so nothing is hidden
  // behind it. On small screens the dock becomes a dismissible sheet.
  useEffect(() => {
    const root = document.documentElement;
    if (guide.enabled && guide.open && window.matchMedia('(min-width: 901px)').matches) root.dataset.traceDock = 'open';
    else delete root.dataset.traceDock;
    return () => { delete root.dataset.traceDock; };
  }, [guide.enabled, guide.open]);

  if (!guide.enabled) return null;

  return <>
    <TraceSpotlight />
    {!guide.open && <button type="button" className="tg-orb-button" onClick={() => guide.setOpen(true)} aria-label="Open the Trace guide">
      <TraceOrb mood={guide.mood} size={42} />
      <span className="tg-orb-label">Trace</span>
      {guide.caseContext && <span className="tg-dot" aria-hidden="true" />}
    </button>}
    {guide.open && <aside className="tg-dock" aria-label="Trace guide">
      <header className="tg-head">
        <div className="tg-head-id">
          <TraceOrb mood={guide.mood} size={36} />
          <div>
            <p className="tg-title">Trace <span className="tg-badge">automated guide</span></p>
            <p className="tg-sub">{guide.caseContext ? 'Reading this case' : 'SolTrace workspace'}</p>
          </div>
        </div>
        <div className="tg-modes" role="group" aria-label="Guided or original workspace">
          <button type="button" data-active="true" aria-pressed="true">Guided</button>
          <button type="button" aria-pressed="false" onClick={() => guide.setOpen(false)}>Original</button>
        </div>
      </header>
      <TraceGuidePanel onClose={() => guide.setOpen(false)} />
      <footer className="tg-foot">
        <button type="button" className="tg-ghost" onClick={() => guide.startTour()}>Replay the tour</button>
        <button type="button" className="tg-ghost" onClick={() => guide.setOpen(false)}>Hide Trace</button>
      </footer>
    </aside>}
  </>;
}