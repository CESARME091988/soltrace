import { compactUsd, exactUsd, countText } from '@/lib/money-figure';
import { netMagnitude, netMagnitudeExact } from '@/lib/net-direction';

// One side of the subject's movement. Five different situations are stated
// differently on purpose: no movement at all, movement with no historical price,
// movement priced on some legs, movement priced on every leg, and a genuine
// zero-valued transfer.
function sideFigure(side, word, coverage) {
  if (side.legs === 0) {
    return {
      value: coverage.state === 'none' ? '\u2014' : compactUsd(0),
      exact: coverage.state === 'none' ? 'No historical pricing in this population' : exactUsd(0),
      note: `No ${word} movement observed`,
    };
  }
  if (side.priced === 0) {
    return {
      value: '\u2014',
      exact: `${countText(side.legs)} transfer${side.legs === 1 ? '' : 's'} with no historical price`,
      note: `${countText(side.legs)} transfer${side.legs === 1 ? '' : 's'} \u00b7 no historical pricing`,
    };
  }
  return {
    value: compactUsd(side.usd),
    exact: exactUsd(side.usd),
    note: `${countText(side.legs)} transfer${side.legs === 1 ? '' : 's'} ${word}`
      + (side.unpriced > 0 ? ` \u00b7 ${countText(side.unpriced)} unpriced` : ''),
  };
}

// The four primary financial figures: received, sent, net direction and the
// pricing coverage of the subject population the other three describe.
export default function FinancialRibbon({ model }) {
  const received = sideFigure(model.received, 'in', model.coverage);
  const sent = sideFigure(model.sent, 'out', model.coverage);
  const known = model.netState !== 'unknown';
  const basisLabel = model.basis === 'all' ? 'All observed movements' : 'Round trips excluded';

  const figures = [
    { id: 'received', label: 'Received', tone: 'in', ...received },
    { id: 'sent', label: 'Sent', tone: 'out', ...sent },
    {
      id: 'net',
      label: model.direction.label,
      // The label is the direction, so the magnitude beside it is absolute:
      // "Net inflow $18.07M", never "Net inflow -$18.07M".
      value: known ? netMagnitude(model.net) : '\u2014',
      tone: model.direction.tone,
      exact: known ? netMagnitudeExact(model.net) : 'No historical pricing in this population',
      note: model.netState === 'subtotal' ? 'Priced subtotal \u00b7 coverage incomplete' : 'Outflow minus inflow',
    },
    {
      id: 'priced',
      label: 'Transfers priced',
      value: `${countText(model.transfers.priced)} of ${countText(model.transfers.eligible)}`,
      tone: model.transfers.unpriced > 0 ? 'muted' : 'neutral',
      exact: `${countText(model.transfers.priced)} priced, ${countText(model.transfers.unpriced)} unpriced`,
      note: basisLabel + (model.transfers.context > 0 ? ` \u00b7 ${countText(model.transfers.context)} context legs excluded` : ''),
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