import { compactUsd, exactUsd, countText } from '@/lib/money-figure';
import { signedCompact, signedExact } from '@/lib/net-direction';

// The four primary financial figures: received, sent, net direction and the
// pricing coverage of the population the other three describe.
export default function FinancialRibbon({ model }) {
  const priced = model.transfers.priced > 0;
  const received = priced ? compactUsd(model.received.usd) : '\u2014';
  const sent = priced ? compactUsd(model.sent.usd) : '\u2014';
  const net = model.direction.key === 'unavailable' || !priced ? '\u2014' : signedCompact(model.net);

  const figures = [
    {
      id: 'received',
      label: 'Received',
      value: received,
      tone: 'in',
      exact: priced ? exactUsd(model.received.usd) : 'No historical pricing',
      note: `${countText(model.received.legs)} transfer${model.received.legs === 1 ? '' : 's'} in`,
    },
    {
      id: 'sent',
      label: 'Sent',
      value: sent,
      tone: 'out',
      exact: priced ? exactUsd(model.sent.usd) : 'No historical pricing',
      note: `${countText(model.sent.legs)} transfer${model.sent.legs === 1 ? '' : 's'} out`,
    },
    {
      id: 'net',
      label: model.direction.label,
      value: net,
      tone: model.direction.tone,
      exact: priced ? signedExact(model.net) : 'No historical pricing',
      note: 'Outflow minus inflow',
    },
    {
      id: 'priced',
      label: 'Transfers priced',
      value: `${countText(model.transfers.priced)} of ${countText(model.transfers.eligible)}`,
      tone: model.transfers.unpriced > 0 ? 'muted' : 'neutral',
      exact: `${countText(model.transfers.priced)} priced, ${countText(model.transfers.unpriced)} unpriced`,
      note: model.basis === 'all' ? 'All observed movements' : 'Round trips excluded',
    },
  ];

  return <div className="fd-ribbon" role="group" aria-label="Financial summary">
    {figures.map(figure => <div className="fd-fig" key={figure.id} tabIndex={0} title={`${figure.label}: ${figure.exact}`}
      aria-label={`${figure.label}: ${figure.exact}`}>
      <span className="fd-fig-label">{figure.label}</span>
      <span className="fd-fig-value" data-tone={figure.tone}>{figure.value}</span>
      <span className="fd-fig-note">{figure.note}</span>
    </div>)}
  </div>;
}