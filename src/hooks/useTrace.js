import { useRef, useState, useEffect } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { historyPage } from '@/lib/trace-history';
import { recordTraceProgress } from '@/lib/investigations';
import { applyTracePage, budgetOf, canRetrieve, newTraceJob, traceSnapshot as snapshot } from '@/lib/investigation-progress';

// How many times one page may be retried after a rate limit before the trace
// pauses and asks to resume.
const MAX_RETRIES = 5;

// Runs the trace page by page as a background job: progress is written to the
// investigation, so a closed tab resumes from the last saved page.
export default function useTrace(onAccessDenied, onPreviewChange, initialJob, initialSaved = 0) {
  const active = useRef(initialJob ?? null);
  const seq = useRef(0);
  const [view, show] = useState(() => initialJob ? snapshot(initialJob) : null);
  const [busy, loading] = useState(false);
  const [wait, delay] = useState(false);
  // What was confirmed written to the investigation, which is not the same thing
  // as what was retrieved: a page is saved only once the write returned.
  const [saved, setSaved] = useState({ confirmed: initialSaved, pending: null, state: 'idle' });
  const timer = useRef(null);
  const saveProgress = useServerFn(recordTraceProgress);

  useEffect(() => () => { seq.current++; clearTimeout(timer.current); }, []);

  function emit(j, msg = '') { show(snapshot(j, msg)); }

  function persist(j, status) {
    if (!j?.investigationId) return;
    setSaved(previous => ({ ...previous, pending: j.pages, state: 'saving' }));
    void saveProgress({ data: { id: j.investigationId, pages: j.pages, status } })
      .then(() => setSaved({ confirmed: j.pages, pending: null, state: 'saved' }))
      .catch(() => setSaved(previous => ({ ...previous, pending: null, state: 'failed' })));
  }

  async function run(j) {
    if (!j) return;
    const id = ++seq.current;
    loading(true);
    delay(false);
    if (j.stopped) { loading(false); emit(j, 'This trace was stopped. Start a new trace to keep going.'); return; }
    if (j.q.length) persist(j, 'running');
    let retries = 0;
    try {
      while (j.q.length && id === seq.current) {
        // The budget is enforced before a request, not after one: resuming at an
        // exhausted budget pauses instead of retrieving one page per resume.
        if (!canRetrieve(j)) { emit(j, `Page budget reached (${budgetOf(j)} pages). Raise the budget to keep tracing.`); persist(j, 'paused'); return; }
        const wallet = j.q[0];
        const page = await historyPage({ data: { address: wallet.a, before: wallet.before, depth: j.depth, investigationId: j.investigationId, pageIndex: j.investigationId ? j.pages : undefined } });
        if (id !== seq.current) return;
        if (page.preview) { j.preview = page.preview; onPreviewChange?.(page.preview); }
        if (page.accessDenied) onAccessDenied?.();
        // A rate limit is a wait, not a stop: the same page is requested again
        // once the wait passes, so a long trace finishes from one click.
        if (page.error) {
          if (page.wait && retries < MAX_RETRIES) {
            retries += 1;
            delay(true);
            emit(j, `${page.error} Retrying in ${page.wait}s…`);
            await new Promise(resolve => setTimeout(resolve, page.wait * 1000));
            delay(false);
            if (id !== seq.current) return;
            continue;
          }
          delay(false);
          emit(j, page.error);
          persist(j, 'paused');
          return;
        }
        retries = 0;
        if (!applyTracePage(j, page)) {
          // A repeated cursor means this wallet has nothing further to give.
          j.q.shift();
          if (!j.q.length) { emit(j, 'Trace complete. Every queued wallet has been read.'); persist(j, 'complete'); return; }
          continue;
        }
        emit(j);
        if (!j.q.length) { emit(j, 'Trace complete. Every queued wallet has been read.'); persist(j, 'complete'); return; }
        const budget = j.budget > 0 ? j.budget : Infinity;
        if (j.pages >= budget) { emit(j, `Page budget reached (${budget} pages). Raise the budget to keep tracing.`); persist(j, 'paused'); return; }
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    } catch {
      if (id === seq.current) { emit(j, 'History could not be loaded. Resume from the last successful page.'); persist(j, 'paused'); }
    } finally {
      if (id === seq.current) loading(false);
    }
  }

  function start(root, depth, budget) {
    clearTimeout(timer.current);
    const job = newTraceJob(root, depth, undefined, budget);
    active.current = job;
    emit(job);
    run(job);
  }

  function pause() {
    seq.current++;
    loading(false);
    if (!active.current) return;
    emit(active.current, 'Trace paused. Resume without reloading earlier pages.');
    persist(active.current, 'paused');
  }

  function stop() {
    seq.current++;
    loading(false);
    if (!active.current) return;
    active.current.stopped = true;
    active.current.q = [];
    emit(active.current, 'Trace stopped. The pages collected so far are saved to your account.');
    persist(active.current, 'stopped');
  }

  return { view, busy, wait, saved, start, pause, stop, resume: () => run(active.current) };
}