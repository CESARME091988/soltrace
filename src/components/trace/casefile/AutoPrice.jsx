import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { priceInvestigation } from '@/lib/value-moved';
import { claimPricingRun, releasePricingRun } from '@/lib/pricing-once';

export default function AutoPrice({ investigationId, onDone, onRunning }) {
  const price = useServerFn(priceInvestigation);
  const callbacks = useRef(null);
  callbacks.current = { price, onDone };
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!claimPricingRun(investigationId)) return;
    onRunning(true);
    let cancelled = false, timer, runId, previous, failures = 0, stalled = 0;
    function stop(reason) {
      if (cancelled) return;
      setMessage(reason);
      onRunning(false);
    }
    async function batch() {
      let result;
      try {
        result = await callbacks.current.price({ data: { investigationId, ...(runId ? { runId } : {}) } });
      } catch {
        if (cancelled) return;
        if (++failures >= 3) return stop('Historical pricing could not finish.');
        timer = setTimeout(batch, 1000);
        return;
      }
      if (cancelled) return;
      failures = 0;
      runId = result?.runId ?? runId;
      if (result?.done) {
        if (!await callbacks.current.onDone()) stop('The latest prices could not be loaded.');
        return;
      }
      stalled = result?.remaining >= previous ? stalled + 1 : 0;
      previous = result?.remaining;
      if (result?.paused || result?.error || stalled >= 3) return stop(result?.message || 'Historical pricing paused.');
      timer = setTimeout(batch, Math.max(1000, (result?.retryAfter ?? 0) * 1000));
    }
    timer = setTimeout(batch, 0);
    return () => { cancelled = true; clearTimeout(timer); releasePricingRun(investigationId); };
  }, [investigationId, attempt, onRunning]);
  return <p className="cf-price-note" role="status">{message || 'Looking up historical transfer prices. The verdict will update automatically.'} {message && <button type="button" className="underline" onClick={() => { setMessage(''); setAttempt(n => n + 1); }}>Retry pricing</button>}</p>;
}