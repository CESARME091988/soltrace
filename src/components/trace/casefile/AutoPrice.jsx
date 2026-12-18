import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { priceInvestigation } from '@/lib/value-moved';
import { claimPricingRun } from '@/lib/pricing-once';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// The case file prices a finished trace by itself, so the verdict never opens on
// an unpriced wallet waiting for a click. The run is chunked server-side; this
// calls the next batch until the run reports done or pauses, then asks the report
// to read the stored figures again. It renders one line, nothing else.
export default function AutoPrice({ investigationId, priced, enabled = true, onDone, onRunning }) {
  const price = useServerFn(priceInvestigation);
  const [state, setState] = useState('idle');
  const started = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => { onRunning?.(state === 'running'); }, [state, onRunning]);

  useEffect(() => {
    if (!investigationId || !enabled || priced || started.current) return undefined;
    if (!claimPricingRun(investigationId)) return undefined;
    started.current = true;
    let cancelled = false;
    (async () => {
      setState('running');
      let runId;
      let failures = 0;
      for (;;) {
        if (cancelled) break;
        let result;
        try {
          result = await price({ data: { investigationId, ...(runId ? { runId } : {}) } });
        } catch {
          failures += 1;
          if (failures >= 3) break;
          await wait(1000);
          continue;
        }
        failures = 0;
        if (result?.error === 'not_found') break;
        if (result?.runId) runId = result.runId;
        if (result?.done || result?.paused) { await done.current?.(); break; }
        await wait(Math.max(1000, (result?.retryAfter ?? 0) * 1000));
      }
      if (!cancelled) setState('done');
    })();
    return () => { cancelled = true; };
  }, [investigationId, enabled, priced, price]);

  return state === 'running'
    ? <p className="cf-price-note" role="status">Pricing every transfer at the price it moved at. The verdict updates when the run finishes.</p>
    : null;
}