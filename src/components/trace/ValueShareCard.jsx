import { useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { formatUsd } from '@/lib/trace-insights';
import { PRICE_ATTRIBUTION } from '@/lib/value-moved-config';
import { durationText, shortAddress } from '@/lib/value-moved-analytics';
import { netDirection } from '@/lib/money-format';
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
  const churn = analytics?.churn ?? null;
  // A net figure reads as a direction; the signed value stays beside it.
  const netView = netDirection(totals?.netMovedUsd);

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
              <span>Classified outbound value</span>
              <b data-tone="final">{formatUsd(totals.exitedUsd)}</b>
              <em>Bridges {formatUsd(totals.exitedBridgesUsd ?? 0)} ({totals.exitedBridgeCount ?? 0} exits) · CEX {formatUsd(totals.exitedExchangesUsd ?? 0)}</em>
            </div>
            <div>
              <span>{netView.label}</span>
              <b data-tone="drain">{netView.value}</b>
              <em>incl. suspected round trips · signed {netView.signed}</em>
            </div>
          </div>
        </div>

        <div className="vm-share-grid">
          <div className="vm-share-sankey">
            <ValueSankey analytics={analytics} thumbnail />
          </div>
          <div className="vm-share-side">
            <div className="vm-share-tile">
              <span>Suspected round trips</span>
              <b>{churn?.legs > 0 ? formatUsd(churn.usd) : 'None detected'}</b>
              <em>{churn?.legs > 0 ? `${churn.txCount} tx${churn.seconds ? ` in ${durationText(churn.seconds)}` : ''} · excluded from classified outbound value` : 'No matching return movement observed'}</em>
            </div>
            <div className="vm-share-tile">
              <span>Largest single transfer</span>
              <b>{analytics.largest ? formatUsd(analytics.largest.usd) : '—'}</b>
              <em>{analytics.largest ? `${analytics.largest.symbol} · ${stamp(analytics.largest.time)}` : ''}</em>
            </div>
            <div className="vm-share-tile">
              <span>Gross transfer volume</span>
              <b>{formatUsd(totals.grossUsd)}</b>
              <em>Counts each observed leg once, suspected round trips included.</em>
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