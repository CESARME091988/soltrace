import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { evidenceRows, flowValue, priceUsd, usd } from '@/lib/case-flow-display';
import { getFlowCurrentPrice } from '@/lib/flow-current-price';
import { PRICE_SOURCE_LABELS } from '@/lib/value-moved-config';
import { timeText } from '@/lib/trace-time';
import { SOL_MINT, WRAPPED_SOL_MINT } from '@/lib/transfer-identity';

export default function FlowPricePreview({ link, point, solPrice, onEvidence, onClose }) {
  const representative = evidenceRows(link.rows)[0];
  const mint = representative?.price?.m || representative?.token || '';
  const sol = mint === SOL_MINT || mint === WRAPPED_SOL_MINT;
  const quote = useServerFn(getFlowCurrentPrice);
  const current = useQuery({ queryKey: ['flow-current-price', mint], queryFn: () => quote({ data: { mint } }), enabled: !sol && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint), staleTime: 300000, retry: false });
  const currentPrice = sol ? solPrice : current.data;
  const today = Number.isFinite(currentPrice) && Number.isFinite(representative?.quantity) ? representative.quantity * currentPrice : null;
  const modal = !!onClose;
  const dialog = useRef(null);
  useEffect(() => {
    if (!modal) return;
    const panel = dialog.current;
    panel.showModal();
    return () => panel.close();
  }, [modal]);
  const Surface = modal ? 'dialog' : 'div';
  return <Surface ref={dialog} className={modal ? 'cf-flow-sheet' : 'cf-flow-peek'} role={modal ? undefined : 'tooltip'} aria-label={link.label}
    onCancel={modal ? event => { event.preventDefault(); onClose(); } : undefined}
    style={point ? { left: point.x, top: point.y } : undefined}>
    <strong>{link.label}</strong><b className="cf-flow-quote-total">{flowValue(link)}</b>
    {representative ? <>
      <small>{link.rows.length > 1 ? `${representative.usd != null ? 'Largest priced leg' : 'First observed leg'} of ${link.rows.length} · ${representative.amount}` : representative.amount}</small>
      <dl><dt>Block time</dt><dd>{representative.time ? timeText(representative.time, 'utc') : 'Unavailable'}</dd>
        <dt>Price used at block time</dt><dd>{representative.price ? `${priceUsd(representative.price.p)} per token · ${PRICE_SOURCE_LABELS[representative.price.s] ?? 'Historical source'}` : 'No historical price point'}</dd>
        {representative.price?.t > 0 && <><dt>Price point used</dt><dd>{timeText(representative.price.t, 'utc')}</dd></>}
        <dt>Historical leg value</dt><dd>{usd(representative.usd)}</dd>
        <dt>What it would be worth today</dt><dd>{current.isFetching ? 'Loading current quote…' : today == null ? 'Current quote unavailable' : `${usd(today)} · same token amount`}</dd></dl>
    </> : <small>No matched transfer legs.</small>}
    {onClose && <div className="cf-flow-sheet-actions"><button type="button" className="st-btn-quiet" onClick={onClose}>Close</button><button type="button" className="action" onClick={onEvidence}>Open evidence</button></div>}
  </Surface>;
}