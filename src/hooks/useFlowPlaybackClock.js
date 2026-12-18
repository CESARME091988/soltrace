import { useEffect, useRef } from 'react';

// Walk observed moments only. Both the visualization map and the case file
// share the same clock; each supplies its own list of observed stops.
export default function useFlowPlaybackClock({ playing, speed, index, last, onIndex, onPlay, baseMs = 760, minMs = 45 }) {
  const latest = useRef(null);
  useEffect(() => { latest.current = { index, onIndex, onPlay }; }, [index, onIndex, onPlay]);
  useEffect(() => {
    if (!playing || last < 0) return;
    const interval = setInterval(() => {
      const current = latest.current;
      const next = Math.min(last, (current.index ?? 0) + 1);
      current.index = next;
      current.onIndex(next);
      if (next === last) current.onPlay(false);
    }, Math.max(minMs, Math.round(baseMs / speed)));
    return () => clearInterval(interval);
  }, [playing, speed, last, baseMs, minMs]);
}