import { Link } from '@tanstack/react-router';
import TraceOrb from '@/components/trace-guide/TraceOrb';
import { useTraceGuide } from '@/components/trace-guide/TraceGuideProvider';

// A compact welcome area. It sits above the module grid and hides nothing.
export default function TraceWelcome() {
  const guide = useTraceGuide();
  if (!guide.enabled) return null;

  const openSample = () => {
    guide.setOpen(true);
    guide.setSample(true);
  };

  return <section className="tg-welcome" aria-label="Trace, an automated guide">
    <div className="tg-welcome-id">
      <TraceOrb mood={guide.mood} size={64} />
      <div>
        <p className="tg-eyebrow">Trace · automated guide</p>
        <p className="tg-lead">Hi, I’m Trace. I can show you how to follow a wallet’s activity. Want to explore a sample or start with an address?</p>
      </div>
    </div>
    <div className="tg-actions">
      <button type="button" className="tg-action" onClick={() => guide.startTour()}>Guide me</button>
      <button type="button" className="tg-action tg-action--quiet" onClick={openSample}>Try a sample</button>
      <button type="button" className="tg-ghost" onClick={() => guide.setOpen(false)}>Explore on my own</button>
    </div>
    {guide.resume?.investigationId && <p className="tg-note">
      Where you left off: <Link to="/trace/$investigationId" params={{ investigationId: guide.resume.investigationId }} className="tg-resume-link">{guide.resume.name || 'Saved investigation'}</Link>
    </p>}
    <p className="tg-note">Sample data is synthetic and kept apart from your cases. I never ask for a wallet connection, a signature or a seed phrase.</p>
  </section>;
}