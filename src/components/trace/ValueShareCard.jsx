import { useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { formatUsd } from '@/lib/trace-insights';
import { PRICE_ATTRIBUTION } from '@/lib/value-moved-config';
import { shortAddress } from '@/lib/value-moved-analytics';
import ValueSankey from '@/components/trace/ValueSankey';

const stamp = seconds => (seconds
  ? `${new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC`
  : '—');

// A 1200x675 card for sharing the figures on X. The composition is rendered
// off-screen and captured with html2canvas.
export default function ValueShareCard({ analytics, wallet, disabled }) {
  const node = useRef(null);
  const [busy, setBusy] = useState(false);
  const totals = analytics?.totals;

  async function download() {
    if (!node.current || !totals) return;
    setBusy(true);
    try {
      const canvas = await html2canvas(node.current, { backgroundColor: '#080b14', scale: 1, useCORS: true, logging: false });
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `soltrace-value-moved-${String(wallet).slice(0, 6)}.png`;
      link.click();
      toast.success('Value moved card saved.');
    } catch {
      toast.error('The card could not be rendered.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className="st-btn-quiet" onClick={download} disabled={busy || disabled || !totals}>
      <Download size={13} aria-hidden="true" /> {busy ? 'Rendering…' : 'Download card'}
    </button>
    {totals && <div className="vm-share-host" aria-hidden="true">
      <div className="vm-share" ref={node}>
        <div className="vm-share-top">
          <div>
            <span className="vm-share-eyebrow">SolTrace · Value moved</span>
            <strong className="vm-share-title">{shortAddress(wallet)}</strong>
            <span className="vm-share-sub">{totals.transferCount} transfers · {totals.pricedCount} priced</span>
          </div>
          <div className="vm-share-figures">
            <div>
              <span>Net drained</span>
              <b data-tone="drain">{formatUsd(totals.netDrainedUsd)}</b>
            </div>
            <div>
              <span>Reached final wallets</span>
              <b data-tone="final">{formatUsd(totals.finalUsd)}</b>
            </div>
          </div>
        </div>

        <div className="vm-share-grid">
          <div className="vm-share-sankey">
            <ValueSankey analytics={analytics} thumbnail />
          </div>
          <div className="vm-share-side">
            <div className="vm-share-tile">
              <span>Moved to bridges / CEX</span>
              <b>{formatUsd((analytics.bridgesUsd ?? 0) + (analytics.exchangesUsd ?? 0))}</b>
            </div>
            <div className="vm-share-tile">
              <span>Largest single transfer</span>
              <b>{analytics.largest ? formatUsd(analytics.largest.usd) : '—'}</b>
              <em>{analytics.largest ? `${analytics.largest.symbol} · ${stamp(analytics.largest.time)}` : ''}</em>
            </div>
            <div className="vm-share-tile">
              <span>Gross flow (all hops)</span>
              <b>{formatUsd(totals.grossUsd)}</b>
              <em>Counts the same funds once per hop.</em>
            </div>
          </div>
        </div>

        <div className="vm-share-foot">
          <span>{PRICE_ATTRIBUTION.label}</span>
          <span>Observation, not attribution.</span>
          <span>Informational only.</span>
        </div>
      </div>
    </div>}
  </>;
}