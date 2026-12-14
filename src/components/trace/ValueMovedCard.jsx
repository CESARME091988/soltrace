import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatUsd } from '@/lib/trace-insights';
import { short, utc } from '@/lib/trace-model';
import { PRICE_ATTRIBUTION, PRICE_NOTE } from '@/lib/value-moved-config';
import { exportValueMovedCsv, priceInvestigation } from '@/lib/value-moved';
import { downloadCsv } from '@/lib/value-moved-client';
import '@/components/trace/value-moved.css';

// Summary card for priced transfers. The run is chunked server-side, so the
// card keeps its progress line while each batch comes back.
export default function ValueMovedCard({ investigationId, value, loading, onRefresh, disabled }) {
  const price = useServerFn(priceInvestigation);
  const exportCsv = useServerFn(exportValueMovedCsv);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const summary = value?.summary ?? null;

  async function run() {
    setRunning(true);
    setError('');
    setMessage('');
    setProgress({ stored: 0, total: 0 });
    try {
      let runId;
      let done = false;
      for (let step = 0; step < 120 && !done; step += 1) {
        const result = await price({ data: { investigationId, ...(runId ? { runId } : {}) } });
        if (result?.error === 'not_found') {
          setError('This investigation is unavailable or its access window has ended.');
          return;
        }
        if (result?.message) setMessage(result.message);
        runId = result?.runId;
        setProgress({ stored: result?.stored ?? 0, total: result?.total ?? 0 });
        done = !!result?.done;
      }
      if (done) {
        await onRefresh?.();
        toast.success('Transfers priced.');
      }
    } catch {
      setError('Pricing stopped before it finished. Priced transfers are kept; run it again to continue.');
    } finally {
      setRunning(false);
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
        {summary
          ? <button type="button" className="action" onClick={run} disabled={running || disabled}>{running ? 'Re-pricing…' : 'Re-price'}</button>
          : <button type="button" className="action" onClick={run} disabled={running || disabled || loading}>{running ? 'Pricing…' : 'Price transfers'}</button>}
        {summary && <button type="button" className="st-btn-quiet" onClick={download} disabled={running}>Export CSV</button>}
      </div>
    </div>

    {running && <div className="vm-progress" role="status">
      <span><Loader2 size={13} aria-hidden="true" className="inline animate-spin"/> {progress?.total ? `Priced ${progress.stored} of ${progress.total} transfers` : 'Reading the investigation…'}</span>
      {progress?.total > 0 && <div className="vm-progress-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.round((progress.stored / progress.total) * 100))}%` }}/></div>}
      <span className="vm-note">A large investigation can take a few minutes. You can leave this section and come back.</span>
    </div>}

    {!summary && !running && <p className="vm-note">Price every transfer at the moment it moved using CoinGecko hourly data. Cached prices are reused, so a re-run makes far fewer requests.</p>}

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

    {message && <p className="vm-note" role="status">{message}</p>}
    {error && <p className="vm-note" role="alert">{error}</p>}

    <p className="vm-attribution"><a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer">{PRICE_ATTRIBUTION.label}</a></p>
    <p className="vm-note">{PRICE_NOTE}</p>
  </section>;
}