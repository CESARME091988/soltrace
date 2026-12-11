import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { enrichBridgeHops } from '@/lib/bridge-enrichment';

const lookupBridges = new Set(['wormhole', 'mayan', 'relay', 'cctp']);
// Nine hops per request is at most three per bridge, which is the lookup
// concurrency the server keeps.
const BATCH = 9;

// Detected hops render immediately. Lookups run in small batches so a wallet
// with hundreds of hops never fires them all at once: only the newest `cap`
// hops resolve automatically, and the rest wait for an explicit request.
export default function useBridgeEnrichment(hops, cap = 50) {
  const enrich = useServerFn(enrichBridgeHops);
  const [rows, setRows] = useState({});
  const [pending, setPending] = useState(0);
  const queue = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const hop of hops) {
      if (!lookupBridges.has(hop.bridgeId)) continue;
      const key = `${hop.bridgeId}:${hop.signature}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ bridge: hop.bridgeId, signature: hop.signature, direction: hop.direction });
      if (out.length >= cap) break;
    }
    return out;
  }, [hops, cap]);
  const signature = queue.map(item => `${item.bridge}:${item.signature}`).join(',');
  const run = useRef({ key: '', queue: [], enrich });
  run.current.queue = queue;
  run.current.enrich = enrich;

  useEffect(() => {
    if (run.current.key === signature) return;
    run.current.key = signature;
    const work = run.current.queue;
    if (!work.length) {
      setPending(0);
      return;
    }
    let cancelled = false;
    setPending(work.length);
    (async () => {
      for (let index = 0; index < work.length; index += BATCH) {
        const batch = work.slice(index, index + BATCH);
        let result = null;
        try {
          result = await run.current.enrich({ data: { hops: batch } });
        } catch {
          result = null;
        }
        if (cancelled) return;
        if (result?.rows) setRows(current => ({ ...current, ...result.rows }));
        setPending(count => Math.max(0, count - batch.length));
      }
    })();
    return () => { cancelled = true; };
  }, [signature]);

  return { rows, pending };
}