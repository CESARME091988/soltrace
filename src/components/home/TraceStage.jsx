import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { mountTraceEntity } from '@/lib/trace-entity';
import SampleDialog from '@/components/home/SampleDialog';
import '@/components/home/stage.css';

const QUIET_KEY = 'soltrace.trace.quiet';

export default function TraceStage() {
  const canvas = useRef(null);
  const [sample, setSample] = useState(false);
  const [quiet, setQuiet] = useState(false);

  useEffect(() => mountTraceEntity(canvas.current), []);

  useEffect(() => {
    try {
      setQuiet(window.localStorage.getItem(QUIET_KEY) === '1');
    } catch {
      /* storage is optional */
    }
  }, []);

  const toggleQuiet = () => {
    setQuiet(current => {
      const next = !current;
      try {
        window.localStorage.setItem(QUIET_KEY, next ? '1' : '0');
      } catch {
        /* storage is optional */
      }
      return next;
    });
  };

  const toApplications = () => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    document.getElementById('all-applications')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  return <section className="tr-stage" aria-label="TRACE, the SolTrace guide">
    <div className="tr-stage-copy">
      <p className="tr-stage-status"><span aria-hidden="true" />TRACE <i>/</i> SOLANA MAINNET</p>
      <h1 className="tr-stage-title">Follow the<span>flow of SOL.</span></h1>
      {!quiet && <p className="tr-stage-lede">Hi, I’m TRACE. Give me a public Solana wallet address and I’ll show you where funds came from, where they went, and what we can verify together.</p>}
      <div className="tr-stage-actions">
        <Link to="/trace" className="tr-cta">Start investigation →</Link>
        <button type="button" className="tr-cta-quiet" onClick={() => setSample(true)}>Explore a sample</button>
      </div>
      <div className="tr-stage-links">
        <button type="button" onClick={toApplications}>All applications ↓</button>
        <Link to="/investigations">Saved cases →</Link>
        <button type="button" onClick={toggleQuiet} aria-pressed={quiet}>{quiet ? 'Show narration' : 'Quiet narration'}</button>
      </div>
    </div>
    <div className="tr-stage-entity" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
    <SampleDialog open={sample} onOpenChange={setSample} />
  </section>;
}