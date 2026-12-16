// Narration for the investigation lifecycle. Milestones are throttled so the
// same event is announced once; the statistics line is recomputed on every
// render from the run's own state, so it can never show an obsolete count.
import { useEffect, useRef, useState } from 'react';
import { liveStats, milestoneFor, phaseMilestone } from '@/lib/live-narration';

export default function useLiveNarration(state) {
  const seen = useRef(new Set());
  const wasBusy = useRef(false);
  const [milestone, setMilestone] = useState(null);

  useEffect(() => {
    const phase = phaseMilestone({ busy: state?.busy, pages: state?.pages, wasBusy: wasBusy.current });
    wasBusy.current = !!state?.busy;
    if (phase) {
      seen.current.add(phase.key);
      setMilestone(phase);
      return;
    }
    const next = milestoneFor(state, seen.current);
    if (next) {
      seen.current.add(next.key);
      setMilestone(next);
    }
  }, [state]);

  return { milestone, stats: liveStats(state) };
}