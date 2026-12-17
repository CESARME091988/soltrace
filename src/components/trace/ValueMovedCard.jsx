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
import MoneyFlowExplorer from '@/components/trace/explorer/MoneyFlowExplorer';
import FinancialWorkspace from '@/components/trace/financial/FinancialWorkspace';
import FinancialSummary from '@/components/trace/financial/FinancialSummary';
import UnpricedState from '@/components/trace/financial/UnpricedState';
import '@/components/trace/financial/financial-workspace.css';
import '@/components/trace/value-moved.css';
import '@/components/trace/value-moved-visuals.css';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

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
  // Flash-loan churn is hidden from the flow visuals by default, so the graph
  // reads as value that moved rather than a matched return movement.
  const [hideChurn, setHideChurn] = useState(true);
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
  const churn = analytics?.churn ?? null;
  const flowAnalytics = !hideChurn && analyticsChurn ? analyticsChurn : analytics;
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
    <div className="vm-head">
      <h3>Value moved</h3>
      <div className="vm-actions">
        {!summary && <button type="button" className="action" onClick={run} disabled={running || disabled}>{running ? 'Pricing…' : 'Price transfers'}</button>}
        {summary && !stale && <button type="button" className="action" onClick={run} disabled={running || disabled}>{running ? 'Re-pricing…' : 'Re-price'}</button>}
        {running && <button type="button" className="vm-cancel" onClick={() => { cancelRef.current = true; }}>Cancel</button>}
        {summary && <button type="button" className="st-btn-quiet" onClick={download} disabled={running}>Export CSV</button>}
        {totals && <ValueShareCard analytics={analytics} wallet={value?.wallet ?? ''} disabled={running}/>}
      </div>
    </div>

    {summary && stale && !running && <div className="vm-stale">
      <p>This trace has more data than the pricing covers. Re-price to include it, or keep the current figures.</p>
      <div className="vm-actions">
        <button type="button" className="action" onClick={run} disabled={disabled || keeping}>Re-price</button>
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

    {totals ? <FinancialWorkspace
      summary={<FinancialSummary totals={totals} bridge={totals.bridgeMetrics ?? null} coverage={financialCoverage({ totals, summary })} onSection={onSection}/>}
      flow={<>
        {churn?.legs > 0 && <div className="vm-churn">
          <span className="vm-churn-badge">
            {churn.txCount} suspected round-trip tx · {formatUsd(churn.usd)} cycled{churn.seconds ? ` in ${durationText(churn.seconds)}` : ''}
          </span>
          <span className="vm-churn-note">{churn.legs} legs excluded from the exit figures</span>
          <label className="vm-churn-toggle">
            <input type="checkbox" checked={hideChurn} onChange={event => setHideChurn(event.target.checked)} />
            Hide churn
          </label>
        </div>}
        <MoneyFlowExplorer investigationId={investigationId} enabled={!!summary} focusRequest={moneyFocus}
          version={summary?.pricedAt ?? ''} hideChurn={hideChurn}
          networkGraph={networkGraph} onTrace={onTrace} onPinWallet={onPinWallet} disabled={disabled}/>
      </>}
      intelligence={<>
        <ValueOverTime analytics={analytics}/>
        <div className="vm-viz-split">
          <ValueSankey analytics={flowAnalytics} onSelect={group => {
            onFilterDestination?.(group);
            const address = group.addresses?.[0];
            if (address) focusWallet(address);
          }}/>
          <TokenMix analytics={analytics}/>
        </div>
        <TopWallets analytics={analytics} onFocus={focusWallet}/>
      </>}
      evidence={<>
        <p className="vm-status">
          {pricingStatus(totals.pricedCount, totals.unpricedCount)}
          {/* Value the reconciliation held back from every figure above, so the
              coverage line never reads as if those records did not exist. */}
          {totals.unresolvedCount > 0 && ` · ${totals.unresolvedCount} unresolved record${totals.unresolvedCount === 1 ? '' : 's'} (${formatUsd(totals.unresolvedPotentialUsd)} potential, not counted)`}
          {totals.valuationConflictCount > 0 && ` · ${totals.valuationConflictCount} conflicting valuation${totals.valuationConflictCount === 1 ? '' : 's'} withheld`}
        </p>
        <ValueKpis analytics={analytics}/>
        <p className="fw-note">Each observed leg once: the gross figure counts every observed leg once along the traced path, and value for which no further movement was retrieved is disclosed rather than counted as exits.</p>
        {onSection && <button type="button" className="fw-detail-action" onClick={() => onSection('priced')}>Open priced transfers</button>}
      </>}
    /> : (!running && <FinancialWorkspace unpriced={<UnpricedState observed={observed} onPrice={run} running={running} disabled={disabled} onSection={onSection}/>}/>)}

    {message && !running && <p className="vm-note" role="status">{message}</p>}
    {error && <p className="vm-note" role="alert">{error}</p>}

    <p className="vm-attribution"><a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{PRICE_ATTRIBUTION.label}</a></p>
    {value?.sources?.includes('coinbase_history') && <p className="vm-attribution"><a href="https://www.coinbase.com/" target="_blank" rel="noopener noreferrer">Older SOL prices by Coinbase Exchange</a></p>}
    <p className="vm-note">{PRICE_NOTE}</p>
  </section>;
}