import { useEffect, useMemo, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { useTraceGuide } from '@/components/trace-guide/TraceGuideProvider';
import { resolveTargets } from '@/lib/trace-guide-registry';

// Steps that finish with a real action advance when that action happens.
const ADVANCE_ON_CLICK = new Set(['search', 'modules', 'start', 'sections']);

export default function TraceSpotlight() {
  const guide = useTraceGuide();
  const pathname = useRouterState({ select: state => state.location.pathname });
  const { steps, unmapped } = useMemo(() => resolveTargets(pathname), [pathname]);
  const [rect, setRect] = useState(null);
  const active = guide.tour.active;
  const index = Math.min(guide.tour.index, Math.max(0, steps.length - 1));
  const current = active && steps.length ? steps[index] : null;

  // Measure once per step, then follow scroll and resize without scrolling again.
  useEffect(() => {
    if (!current) {
      setRect(null);
      return undefined;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    current.element.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    const measure = () => {
      const box = current.element.getBoundingClientRect();
      setRect({ top: box.top, left: box.left, width: box.width, height: box.height });
    };
    measure();
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [current]);

  // Advancing on a real action, never on a timer or a repeated click.
  useEffect(() => {
    if (!current || guide.tour.paused || !ADVANCE_ON_CLICK.has(current.id)) return undefined;
    const element = current.element;
    const onClick = () => {
      if (index >= steps.length - 1) guide.stopTour();
      else guide.step(1);
    };
    element.addEventListener('click', onClick);
    return () => element.removeEventListener('click', onClick);
  }, [current, guide, index, steps.length]);

  // Escape always leaves the tour; nothing here traps the reader.
  useEffect(() => {
    if (!active) return undefined;
    const onKey = event => {
      if (event.key === 'Escape') guide.stopTour();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, guide]);

  if (!active) return null;

  if (!steps.length) {
    return <div className="tg-spot tg-spot--center" role="dialog" aria-label="Trace tour">
      <p className="tg-eyebrow">Guided tour</p>
      <h4>Nothing to spotlight on this screen.</h4>
      <p className="tg-line">Every control the tour knows about is hidden on this page or needs a signed-in view.</p>
      {unmapped.length > 0 && <p className="tg-note">Not found here: {unmapped.join(', ')}.</p>}
      <div className="tg-row"><button type="button" className="tg-action" onClick={() => guide.stopTour()}>Close</button></div>
    </div>;
  }

  const width = 340;
  const left = rect ? Math.min(Math.max(12, rect.left), Math.max(12, window.innerWidth - width - 12)) : 12;
  const below = rect ? rect.top + rect.height + 14 : 80;
  const top = rect ? (below + 240 < window.innerHeight ? below : Math.max(12, rect.top - 250)) : 80;
  const last = index >= steps.length - 1;

  return <>
    {rect && <div className="tg-ring" aria-hidden="true" style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }} />}
    <div className="tg-spot" role="dialog" aria-label={`Trace tour: ${current.name}`} style={{ top, left, width }}>
      <p className="tg-eyebrow">Step {index + 1} of {steps.length}</p>
      <h4>{current.name}</h4>
      <p className="tg-line">{current.purpose}</p>
      {guide.tour.detail && <>
        <p className="tg-line"><b>How it works:</b> {current.how}</p>
        <p className="tg-line"><b>What it changes:</b> {current.changes}</p>
        <p className="tg-line"><b>Limits:</b> {current.limits}</p>
        <p className="tg-line"><b>Example:</b> {current.example}</p>
        <p className="tg-note"><b>Next:</b> {current.next}</p>
      </>}
      <div className="tg-row tg-row--wrap">
        <button type="button" className="tg-ghost" onClick={() => guide.step(-1)} disabled={index === 0}>Back</button>
        <button type="button" className="tg-ghost" onClick={guide.toggleDetail} aria-expanded={guide.tour.detail}>{guide.tour.detail ? 'Less' : 'Explain more'}</button>
        <button type="button" className="tg-ghost" onClick={guide.togglePause} aria-pressed={guide.tour.paused}>{guide.tour.paused ? 'Resume' : 'Pause'}</button>
        <button type="button" className="tg-action" onClick={() => (last ? guide.stopTour() : guide.step(1))}>{last ? 'Finish' : 'Next'}</button>
        <button type="button" className="tg-ghost" onClick={() => guide.stopTour()}>Skip</button>
      </div>
    </div>
  </>;
}