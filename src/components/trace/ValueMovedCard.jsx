import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatUsd } from '@/lib/trace-insights';
import { PRICE_ATTRIBUTION, PRICE_NOTE } from '@/lib/value-moved-config';
import { durationText, pricingStatus } from '@/lib/value-moved-analytics';
import { netDirection } from '@/lib/money-format';
import { exportValueMovedCsv, keepPricing, priceInvestigation } from '@/lib/value-moved';
import { downloadCsv } from '@/lib/value-moved-client';
import ValueKpis from '@/components/trace/ValueKpis';
import ValueOverTime from '@/components/trace/ValueOverTime';
import ValueSankey from '@/components/trace/ValueSankey';
import TokenMix from '@/components/trace/TokenMix';
import TopWallets from '@/components/trace/TopWallets';
import ValueShareCard from '@/components/trace/ValueShareCard';
import MoneyFlow from '@/components/trace/MoneyFlow';
import '@/components/trace/value-moved.css';
import '@/components/trace/value-moved-visuals.css';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// Summary card for priced transfers. The run is chunked server-side; one click
// keeps calling the next batch until every transfer is priced.
export default function ValueMovedCard({ investigationId, value, loading, onRefresh, disabled, onFilterDestination, networkGraph, focusRequest, onTrace, onPinWallet }) {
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
  // A net figure reads as a direction; the signed value stays beside it.
  const netView = netDirection(totals?.netMovedUsd);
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
        {!summary && <button type="button" className="action" onClick={run} disabled={running || disabled || loading}>{running ? 'Pricing…' : 'Price transfers'}</button>}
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

    {!summary && !running && !finished && <p className="vm-note">Price every transfer at the moment it moved using CoinGecko hourly data. Cached prices are reused, so a re-run makes far fewer requests.</p>}

    {totals && <>
      <div className="vm-headline">
        <div className="vm-headline-fig" data-main="true" title={`Priced value the wallet sent that the trace can attribute to an exit, after matched round trips are removed. Bridge initiations ${formatUsd(totals.bridgeInitiatedUsd ?? totals.exitedBridgesUsd ?? 0)} · verified refunds ${formatUsd(totals.bridgeRefundedUsd ?? 0)} · verified destination settlement ${formatUsd(totals.bridgeSettledUsd ?? 0)} · CEX ${formatUsd(totals.exitedExchangesUsd ?? 0)} · Counterparties that kept a remainder ${formatUsd(totals.exitedCounterpartiesUsd ?? 0)}. Every counterparty is netted: what the wallet sent it minus what it sent back, so a counterparty that received and sent back a comparable amount nets to nothing. Not traced further ${formatUsd(totals.exitedNotTracedUsd ?? 0)} across ${totals.exitedNotTracedCount ?? 0} counterparties for which no further movement was retrieved, disclosed rather than counted as exits.`}>
          <span className="vm-headline-label">Classified outbound value</span>
          <strong className="vm-headline-value" data-tone="final">{formatUsd(totals.exitedUsd)}</strong>
          <span className="vm-headline-split">
            Bridge initiations {formatUsd(totals.exitedBridgesUsd ?? 0)} ({totals.exitedBridgeCount ?? 0} legs)
            {totals.bridgeSettledUsd > 0 && <>{' · '}verified settlement {formatUsd(totals.bridgeSettledUsd)}</>}
            {totals.bridgeRefundedUsd > 0 && <>{' · '}refunded {formatUsd(totals.bridgeRefundedUsd)}</>}
            {' · '}CEX {formatUsd(totals.exitedExchangesUsd ?? 0)}
            {' · '}Counterparties {formatUsd(totals.exitedCounterpartiesUsd ?? 0)}
          </span>
        </div>
        <div className="vm-headline-fig" title={`Sent minus received, flash-loan churn included. Signed value ${formatUsd(totals.netMovedUsd)}. It is not a loss: churn counts value that moved through the wallet and back.`}>
          <span className="vm-headline-label">{netView.label}</span>
          <strong className="vm-headline-value">{netView.value}</strong>
          <span className="vm-headline-split">Sent minus received, churn included · signed {netView.signed}</span>
        </div>
        <span className="vm-gross" title="The sum of every transfer, counting each observed leg once along the traced path, matched round trips included.">
          Gross transfer volume {formatUsd(totals.grossUsd)}
        </span>
      </div>
      <p className="vm-headline-note">Totals include matched return movements through the wallet. “Classified outbound value” is the priced value attributed to an exit, with bridge initiations shown net of verified refunds; verified destination settlement is a separate figure.</p>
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
      <p className="vm-status">
        {pricingStatus(totals.pricedCount, totals.unpricedCount)}
        {/* Value the reconciliation held back from every figure above, so the
            coverage line never reads as if those records did not exist. */}
        {totals.unresolvedCount > 0 && ` · ${totals.unresolvedCount} unresolved record${totals.unresolvedCount === 1 ? '' : 's'} (${formatUsd(totals.unresolvedPotentialUsd)} potential, not counted)`}
        {totals.valuationConflictCount > 0 && ` · ${totals.valuationConflictCount} conflicting valuation${totals.valuationConflictCount === 1 ? '' : 's'} withheld`}
      </p>
      <MoneyFlow investigationId={investigationId} enabled={!!summary} focusRequest={moneyFocus}
        version={summary?.pricedAt ?? ''} hideChurn={hideChurn}
        networkGraph={networkGraph} onTrace={onTrace} onPinWallet={onPinWallet} disabled={disabled}/>
      <ValueKpis analytics={analytics}/>
      <div className="vm-viz">
        <ValueOverTime analytics={analytics}/>
        <div className="vm-viz-split">
          <ValueSankey analytics={flowAnalytics} onSelect={group => {
            onFilterDestination?.(group);
            const address = group.addresses?.[0];
            if (address) focusWallet(address);
          }}/>
          <TokenMix analytics={analytics}/>
        </div>
      </div>
      <TopWallets analytics={analytics} onFocus={focusWallet}/>
    </>}

    {message && !running && <p className="vm-note" role="status">{message}</p>}
    {error && <p className="vm-note" role="alert">{error}</p>}

    <p className="vm-attribution"><a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{PRICE_ATTRIBUTION.label}</a></p>
    {value?.sources?.includes('coinbase_history') && <p className="vm-attribution"><a href="https://www.coinbase.com/" target="_blank" rel="noopener noreferrer">Older SOL prices by Coinbase Exchange</a></p>}
    <p className="vm-note">{PRICE_NOTE}</p>
  </section>;
}