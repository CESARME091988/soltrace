import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import useStartInvestigation from '@/hooks/useStartInvestigation';
import { replayInvestigation } from '@/lib/investigation-progress';
import { isFreeInvestigation } from '@/lib/investigation-access';
import useTrace from '@/hooks/useTrace';
import TraceRun from '@/components/trace/TraceRun';

export default function SavedInvestigation({ investigation, pages, autoStart, onStart, userId }) {
  const [job] = useState(() => replayInvestigation(investigation, pages));
  const [expired, setExpired] = useState(false);
  const [shouldStart] = useState(() => autoStart && job.pages === 0);
  const free = isFreeInvestigation(investigation);
  const startNew = useStartInvestigation(userId, free ? undefined : investigation.tier);
  const trace = useTrace(() => setExpired(true), undefined, job);
  const { resume } = trace;
  useEffect(() => {
    if (free) return;
    let timer;
    function schedule() {
      const remaining = Date.parse(investigation.access_until) - Date.now();
      if (remaining <= 0) setExpired(true);
      else timer = setTimeout(schedule, Math.min(remaining, 2147483647));
    }
    schedule();
    return () => clearTimeout(timer);
  }, [free, investigation.access_until]);
  useEffect(() => {
    if (!shouldStart) return;
    const timer = setTimeout(() => { onStart(); resume(); }, 0);
    return () => clearTimeout(timer);
    // This runs only for a newly created investigation, never on a reopened report.
  }, [shouldStart]);
  useEffect(() => {
    if (expired && trace.busy) trace.pause();
  }, [expired, trace.busy]);
  return <section>
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      <Link to="/trace" hash="investigation-history" className="underline">Back to saved investigations</Link>
      <Link to="/" target="_blank" rel="noopener noreferrer" className="underline">Open workspace in a new tab ↗</Link>
      <Link to="/trace" hash="shared-investigations" className="underline">Shared investigations</Link>
    </div>
    {!expired && <p className="text-sm">Keep this tab open to continue tracing, or reopen the investigation from Saved investigations and resume from the last saved page.</p>}
    {expired ? <p role="status">This investigation’s access window has ended.</p> : <>
      {startNew.isError && <p role="alert">Could not start a new investigation for that wallet. Try again.</p>}
      <TraceRun trace={trace} tier={investigation.tier} investigationId={investigation.id} name={investigation.name} canResume saved fresh={shouldStart} onTrace={wallet => { if (!trace.busy && !startNew.isPending) startNew.mutate({ wallet, depth: 1 }); }}/>
    </>}
  </section>;
}