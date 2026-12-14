import { useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatUsd } from '@/lib/trace-insights';
import { short, utc } from '@/lib/trace-model';
import { PRICE_ATTRIBUTION, PRICE_NOTE } from '@/lib/value-moved-config';
import { exportValueMovedCsv, keepPricing, priceInvestigation } from '@/lib/value-moved';
import { downloadCsv } from '@/lib/value-moved-client';
import '@/components/trace/value-moved.css';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// Summary card for priced transfers. The run is chunked server-side; one click
// keeps calling the next batch until every transfer is priced.
export default function ValueMovedCard({ investigationId, value, loading, onRefresh, disabled }) {
  const price = useServerFn(priceInvestigation);
  const exportCsv = useServerFn(exportValueMovedCsv);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [paused, setPaused] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(null);
  const [keeping, setKeeping] = useState(false);
  const cancelRef = useRef(false);
  const summary = value?.summary ?? null;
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
      All transfers priced · {formatUsd(finished.totalUsd)} moved · {finished.priced} priced{finished.unpriced > 0 ? ` · ${finished.unpriced} unpriced` : ''}.
    </p>}

    {!summary && !running && !finished && <p className="vm-note">Price every transfer at the moment it moved using CoinGecko hourly data. Cached prices are reused, so a re-run makes far fewer requests.</p>}

    {summary && <>
      <div className="vm-total">
        <strong>{formatUsd(summary.totalUsd)}</strong>
        <span>Priced at transfer time</span>
        <span>Priced {summary.pricedAt ? utc(Math.floor(Date.parse(summary.pricedAt) / 1000)) : 'time unavailable'}</span>
      </div>
      <div className="vm-counts">
        <span className="vm-count">{summary.pricedCount} priced transfer{summary.pricedCount === 1 ? '' : 's'}</span>
        {summary.unpricedCount > 0 && <span className="vm-count vm-count--warn">{summary.unpricedCount} transfer{summary.unpricedCount === 1 ? '' : 's'} unpriced</span>}
      </div>
      <div className="vm-grid">
        {summary.perWallet?.length > 0 && <div className="vm-panel">
          <h4>Top wallets by value moved</h4>
          <ul>
            {summary.perWallet.slice(0, 5).map(entry => <li key={entry.address}>
              <span className="mono" title={entry.address}>{entry.cluster || short(entry.address)}</span>
              <b>{formatUsd(entry.usd)}</b>
            </li>)}
          </ul>
        </div>}
        {(summary.toExchangesUsd > 0 || summary.toBridgesUsd > 0) && <div className="vm-panel">
          <h4>Moved out</h4>
          <ul>
            {summary.toExchangesUsd > 0 && <li><span>Moved to exchanges</span><b>{formatUsd(summary.toExchangesUsd)}</b></li>}
            {summary.toBridgesUsd > 0 && <li><span>Moved to bridges</span><b>{formatUsd(summary.toBridgesUsd)}</b></li>}
          </ul>
        </div>}
      </div>
    </>}

    {message && !running && <p className="vm-note" role="status">{message}</p>}
    {error && <p className="vm-note" role="alert">{error}</p>}

    <p className="vm-attribution"><a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{PRICE_ATTRIBUTION.label}</a></p>
    {value?.sources?.includes('coinbase_history') && <p className="vm-attribution"><a href="https://www.coinbase.com/" target="_blank" rel="noopener noreferrer">Older SOL prices by Coinbase Exchange</a></p>}
    <p className="vm-note">{PRICE_NOTE}</p>
  </section>;
}