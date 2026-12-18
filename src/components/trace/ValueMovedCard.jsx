import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatUsd } from '@/lib/trace-insights';
import { PRICE_ATTRIBUTION, PRICE_NOTE } from '@/lib/value-moved-config';
import { durationText, pricingStatus } from '@/lib/value-moved-analytics';
import { financialCoverage } from '@/lib/financial-coverage';
import { exportValueMovedCsv, keepPricing, priceInvestigation } from '@/lib/value-moved';
import { downloadCsv } from '@/lib/value-moved-client';
import ValueKpis from '@/components/trace/ValueKpis';
import ValueOverTime from '@/components/trace/ValueOverTime';
import ValueSankey from '@/components/trace/ValueSankey';
import TokenMix from '@/components/trace/TokenMix';
import TopWallets from '@/components/trace/TopWallets';
import ValueShareCard from '@/components/trace/ValueShareCard';
import MoneyFlowModule from '@/components/trace/financial/MoneyFlowModule';
import '@/components/trace/financial/financial-workspace.css';
import '@/components/trace/value-moved.css';
import '@/components/trace/value-moved-visuals.css';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// One automatic pricing run per investigation, however many cards mount at once.
const autoPriced = new Set();

// Summary card for priced transfers. The run is chunked server-side; one click
// keeps calling the next batch until every transfer is priced.
export default function ValueMovedCard({ investigationId, value, loading, readError, onRefresh, disabled, onFilterDestination, networkGraph, focusRequest, onTrace, onPinWallet, observed, onSection }) {
  const price = useServerFn(priceInvestigation);
  const exportCsv = useServerFn(exportValueMovedCsv);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [paused, setPaused] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(null);
  const [keeping, setKeeping] = useState(false);
  // A wallet picked anywhere in the panel (a card, a table row) focuses the graph.
  const [moneyFocus, setMoneyFocus] = useState(null);
  const cancelRef = useRef(false);
  useEffect(() => {
    if (focusRequest?.address) setMoneyFocus({ ...focusRequest });
  }, [focusRequest?.at, focusRequest?.address]);
  const focusWallet = address => setMoneyFocus({ address, at: Date.now() });
  const summary = value?.summary ?? null;
  const analytics = value?.analytics ?? null;
  const totals = analytics?.totals ?? null;
  // The same flow with the churn legs put back, for the reader who wants to see
  // what the flash loans added.
  const analyticsChurn = value?.analyticsChurn ?? null;
  // The stored figures were computed from a shorter trace.
  const stale = !!value?.stale;
  const total = progress?.total ?? 0;
  const remaining = progress?.remaining ?? 0;
  const percent = total > 0 ? Math.min(100, Math.round(((total - remaining) / total) * 100)) : 0;

  async function run() {
    setRunning(true);
    setPaused(false);
    setError('');
    setMessage('');
    setFinished(null);
    setProgress(null);
    cancelRef.current = false;
    let runId;
    let failures = 0;
    let stalled = 0;
    let lastRemaining = null;
    try {
      for (;;) {
        if (cancelRef.current) { setPaused(true); break; }
        let result;
        try {
          result = await price({ data: { investigationId, ...(runId ? { runId } : {}) } });
        } catch {
          failures += 1;
          if (failures >= 3) { setPaused(true); break; }
          await pause(1000);
          continue;
        }
        failures = 0;
        if (result?.error === 'not_found') {
          setError('This investigation is unavailable or its access window has ended.');
          break;
        }
        if (result?.runId) runId = result.runId;
        if (result?.message) setMessage(result.message);
        const nextRemaining = result?.remaining ?? 0;
        setProgress({
          total: result?.total ?? 0,
          remaining: nextRemaining,
          priced: result?.priced ?? 0,
          unpriced: result?.unpriced ?? 0,
          totalUsd: result?.totalUsd ?? 0,
        });
        if (result?.done) {
          setFinished({ priced: result?.priced ?? 0, unpriced: result?.unpriced ?? 0, totalUsd: result?.totalUsd ?? 0 });
          await onRefresh?.();
          break;
        }
        if (result?.paused) { setPaused(true); break; }
        if (lastRemaining != null && nextRemaining >= lastRemaining) stalled += 1; else stalled = 0;
        lastRemaining = nextRemaining;
        if (stalled >= 3) { setPaused(true); break; }
        await pause(Math.max(1000, (result?.retryAfter ?? 0) * 1000));
      }
    } finally {
      setRunning(false);
    }
  }

  // Pricing starts by itself once a finished trace has nothing priced yet, so the
  // dollar figures are never left empty waiting for a click. The module-level set
  // stops two mounted cards from starting the same run twice.
  const autoKey = useRef(null);
  useEffect(() => {
    if (!investigationId || loading || disabled || running) return;
    if (summary || autoKey.current === investigationId || autoPriced.has(investigationId)) return;
    autoPriced.add(investigationId);
    autoKey.current = investigationId;
    run();
    // run is redefined on every render; the guards above are what keep this to once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [investigationId, loading, disabled, running, summary]);

  async function keep() {
    setKeeping(true);
    try {
      await keepPricing({ data: { investigationId } });
      await onRefresh?.();
      toast.success('Keeping the current pricing.');
    } catch {
      toast.error('The choice could not be saved.');
    } finally {
      setKeeping(false);
    }
  }

  async function download() {
    try {
      const result = await exportCsv({ data: { investigationId } });
      downloadCsv(result.csv);
      toast.success(`Exported ${result.count} transfers.`);
    } catch {
      toast.error('The CSV could not be built.');
    }
  }

  return <section className="vm-card" aria-label="Value moved">
    {/* The module frame above supplies the title; this row carries only the
        actions, so the heading never repeats down the page. */}
    <div className="vm-head">
      <div className="vm-actions">
        {!summary && <button type="button" className="trace-price-action" onClick={run} disabled={running || disabled}>{running ? 'Pricing transfers…' : 'Price transfers'}</button>}
        {summary && !stale && <button type="button" className="trace-price-action" onClick={run} disabled={running || disabled}>{running ? 'Re-pricing…' : 'Re-price'}</button>}
        {running && <button type="button" className="vm-cancel" onClick={() => { cancelRef.current = true; }}>Cancel</button>}
        {summary && <button type="button" className="st-btn-quiet" onClick={download} disabled={running}>Export CSV</button>}
        {totals && <ValueShareCard analytics={analytics} wallet={value?.wallet ?? ''} disabled={running}/>}
      </div>
    </div>

    {summary && stale && !running && <div className="vm-stale">
      <p>This trace has more data than the pricing covers. Re-price to include it, or keep the current figures.</p>
      <div className="vm-actions">
        <button type="button" className="trace-price-action" onClick={run} disabled={disabled || keeping}>Re-price</button>
        <button type="button" className="st-btn-quiet" onClick={keep} disabled={keeping}>{keeping ? 'Keeping…' : 'Keep current pricing'}</button>
      </div>
    </div>}

    {running && <div className="vm-progress" role="status">
      <span><Loader2 size={13} aria-hidden="true" className="inline animate-spin"/> {total > 0 ? `Priced ${total - remaining} of ${total} transfers` : 'Reading the investigation…'}</span>
      {total > 0 && <div className="vm-progress-bar" aria-hidden="true"><span style={{ width: `${percent}%` }}/></div>}
      <span className="vm-note">A large investigation can take a few minutes. You can leave this section and come back.</span>
    </div>}

    {paused && !running && <p className="vm-note vm-note--warn">Pricing paused, click to resume.</p>}

    {finished && !running && <p className="vm-note vm-note--ok">
      {pricingStatus(finished.priced, finished.unpriced)} · {formatUsd(finished.totalUsd)} gross transfer volume across all hops.
    </p>}

    {readError && !running && !summary && <div className="vm-stale">
      <p>The stored figures could not be read.</p>
      <div className="vm-actions"><button type="button" className="action" onClick={() => onRefresh?.()}>Retry</button></div>
    </div>}

    <MoneyFlowModule
      investigationId={investigationId}
      totals={totals}
      bridge={totals?.bridgeMetrics ?? null}
      coverage={totals ? financialCoverage({ totals, summary }) : null}
      analytics={analytics}
      analyticsChurn={analyticsChurn}
      version={summary?.pricedAt ?? ''}
      status={totals ? pricingStatus(totals.pricedCount, totals.unpricedCount) : ''}
      unresolved={totals ? { count: totals.unresolvedCount, usd: totals.unresolvedPotentialUsd, conflicts: totals.valuationConflictCount } : null}
      disabled={disabled}
      focusRequest={moneyFocus}
      onSection={onSection}
      onTrace={onTrace}
      onPinWallet={onPinWallet}
      onFocusWallet={focusWallet}
      onFilterDestination={onFilterDestination}
      onPrice={run}
      running={running}
      onExportCsv={download}
    />

    {totals && <p className="vm-note">
      A wallet for which no further movement was retrieved is an observation, not a finding, and is
      disclosed rather than counted as exits. Every figure counts each observed leg once.
    </p>}
    {message && !running && <p className="vm-note" role="status">{message}</p>}
    {error && <p className="vm-note" role="alert">{error}</p>}

    {/* Once the module is on screen it states the attribution itself, so the card
        does not state it a second time above it. */}
    {!totals && <p className="vm-attribution"><a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{PRICE_ATTRIBUTION.label}</a></p>}
    {value?.sources?.includes('coinbase_history') && <p className="vm-attribution"><a href="https://www.coinbase.com/" target="_blank" rel="noopener noreferrer">Older SOL prices by Coinbase Exchange</a></p>}
    <p className="vm-note">{PRICE_NOTE}</p>
  </section>;
}