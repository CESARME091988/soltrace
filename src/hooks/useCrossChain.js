import { useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { resolveCrossChainExits } from '@/lib/cross-chain-api';
import { crossChainExits } from '@/lib/cross-chain';

// Detected hops render immediately; destination details fill in as the
// background jobs finish. Batches stay small so one slow provider never holds
// the whole list.
const BATCH = 6;

export default function useCrossChain(hops, reference = []) {
  const resolve = useServerFn(resolveCrossChainExits);
  const [rows, setRows] = useState({});
  const [wallets, setWallets] = useState({});
  const [pending, setPending] = useState(0);
  const [status, setStatus] = useState({});
  const [hints, setHints] = useState({});
  const queue = useMemo(() => crossChainExits(hops, hints), [hops, hints]);
  const hintKey = item => `${item.hint ?? ''}:${item.hintChain ?? ''}`;
  const signature = queue.map(item => `${item.key}:${hintKey(item)}`).join(',');
  // Resolved exits are remembered by their pasted address, so verifying one
  // Relay exit resolves that exit alone instead of the whole queue again.
  const done = useRef({});
  const run = useRef({ key: '', queue: [], resolve, reference });
  run.current.queue = queue;
  run.current.resolve = resolve;
  run.current.reference = reference;

  useEffect(() => {
    if (run.current.key === signature) return;
    run.current.key = signature;
    const work = run.current.queue.filter(item => done.current[item.key] !== hintKey(item));
    if (!work.length) {
      setPending(0);
      return;
    }
    let cancelled = false;
    setPending(work.length);
    (async () => {
      for (let index = 0; index < work.length; index += BATCH) {
        const batch = work.slice(index, index + BATCH);
        setStatus(current => ({ ...current, ...Object.fromEntries(batch.map(item => [item.key, 'pending'])) }));
        let result = null;
        try {
          result = await run.current.resolve({ data: { exits: batch, reference: run.current.reference } });
        } catch {
          result = null;
        }
        if (cancelled) return;
        if (result?.exits) setRows(current => ({ ...current, ...result.exits }));
        if (result?.wallets) setWallets(current => ({ ...current, ...result.wallets }));
        setStatus(current => ({
          ...current,
          ...Object.fromEntries(batch.map(item => [item.key, result?.exits?.[item.key] ? 'done' : 'error'])),
        }));
        for (const item of batch) if (result?.exits?.[item.key]) done.current[item.key] = hintKey(item);
        setPending(count => Math.max(0, count - batch.length));
      }
    })();
    return () => { cancelled = true; };
  }, [signature]);

  function addHint(key, address, chainName) {
    setHints(current => ({ ...current, [key]: { address, chainName } }));
  }

  return { rows, wallets, pending, status, addHint };
}