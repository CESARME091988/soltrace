// The financial summary, as data.
//
// Every figure is read from the reconciled analytics the pricing run stored, or
// from the bridge reconciliation attached to it. Nothing here adds, subtracts or
// re-derives a financial result: a figure that is not in the stored totals is not
// shown, and an unavailable value stays unavailable instead of becoming zero.
//
// Each figure states its own population, basis and churn treatment, so two
// figures from different populations are never placed in a misleading arithmetic
// comparison.
import { metricById } from '@/lib/financial-metrics';
import { netDirection } from '@/lib/money-format';
import { compactUsd, countText, exactUsd } from '@/lib/money-figure';

// Where a figure's evidence lives, in the sections this workspace already has.
export const EVIDENCE_SECTIONS = ['priced', 'bridges', 'transactions'];

// `known` separates an unavailable figure (null, printed as an em dash) from a
// completed reading of zero, so a reader can tell "nothing found" from "not
// established".
const money = (value, extra = {}) => ({ value, display: compactUsd(value), exact: exactUsd(value), kind: 'usd', known: value != null, ...extra });
// A share that is not known prints an em dash. It is never 0% and never 100%:
// the denominator is stated with it, and an unevaluated run has neither.
const percent = (value, text) => {
  const known = value != null && value !== '' && Number.isFinite(Number(value));
  return {
    value: known ? Number(value) : null,
    display: known ? `${Number(value).toFixed(2).replace(/\.?0+$/, '')}%` : '—',
    exact: known ? `${Number(value).toFixed(2)}%${text ? ` · ${text}` : ''}` : '—',
    kind: 'percent',
  };
};

// The dictionary supplies the plain-language definition and the populations.
// A figure the dictionary does not cover states its own, in the same shape.
const FALLBACK = {
  coverage: {
    label: 'Historical pricing coverage',
    definition: 'The share of evaluated transfer legs that carry a historical price point. It is stated with its denominator and never rounded up: one unpriced leg means the run is not fully priced.',
    basis: 'a count of priced legs over priced plus unpriced legs',
    includes: 'every evaluated leg, subject legs and transaction context alike',
    excludes: 'legs the run did not evaluate',
    churn: 'not applicable',
    evidence: 'priced',
  },
  verifiedFlashLoanUsd: {
    label: 'Verified flash-loan activity',
    definition: 'Round-trip value the retrieved transactions record as a flash loan: the borrow and the repayment are both present and a flash instruction names the protocol. A matched return movement without that instruction stays a suspected round trip and is not counted here.',
    basis: 'historical price point of each leg',
    includes: 'priced legs whose round trip carries a recorded flash instruction',
    excludes: 'suspected matches, unpriced legs',
    churn: 'the verified subset of the round-trip figure',
    evidence: 'priced',
  },
  bridgePossibleRefundUsd: {
    label: 'Possible bridge refunds',
    definition: 'Value returned toward a bridge request that the evidence does not confirm. A possible or corroborated refund is disclosed here and never reduces the confirmed outstanding figure; the outstanding value that would follow if it were confirmed is stated beside it.',
    basis: 'historical price point of each leg',
    includes: 'corroborated and possible refund candidates, in the deposit asset',
    excludes: 'verified refunds (counted separately), rejected and ambiguous candidates',
    churn: 'not applicable',
    evidence: 'bridges',
  },
  bridgeUnresolvedUsd: {
    label: 'Unresolved bridge value',
    definition: 'Initiation value whose deposit asset could not be established from the transaction evidence. It is disclosed and never counted as outstanding, settled or refunded.',
    basis: 'historical price point of each leg',
    includes: 'requests whose terminal transfer leg did not identify the deposit asset',
    excludes: 'requests with an established deposit',
    churn: 'not applicable',
    evidence: 'bridges',
  },
};

const definitionOf = id => metricById(id) ?? FALLBACK[id] ?? null;

function figure({ id, label, money: reading, tone, evidence, churn = null, coverage = null, reducesOutstanding = null, note = null }) {
  const metric = definitionOf(id);
  return {
    id,
    label: label ?? metric?.label ?? id,
    value: reading.value,
    display: reading.display,
    exact: reading.exact,
    kind: reading.kind,
    known: reading.known ?? reading.value != null,
    tone,
    churn: churn ?? metric?.churn ?? null,
    definition: metric?.definition ?? '',
    basis: metric?.basis ?? 'historical price point of each leg',
    includes: metric?.includes ?? '',
    excludes: metric?.excludes ?? '',
    coverage,
    evidence,
    reducesOutstanding,
    note,
  };
}

// A coverage sentence always carries its denominator: an incomplete run never
// reads as if it covered everything.
const coverageText = coverage => {
  const success = coverage?.success ?? null;
  if (!success) return null;
  return success.text ?? (success.percent != null ? `${success.percent}%` : null);
};

// Two comparable movement bases. Every received, sent and net figure on screen
// is read from one of them, never mixed: the same leg is either in the round-trip
// population or out of it, and the reader picks which.
export const MOVEMENT_BASES = [
  {
    id: 'churn-free',
    label: 'Exclude suspected round trips',
    short: 'Round trips excluded',
    note: 'Real transfers only: matched return movements are removed from both sides.',
    received: 'receivedUsd',
    sent: 'netOutUsd',
    net: 'netDrainedUsd',
  },
  {
    id: 'all',
    label: 'All observed movements',
    short: 'All movements',
    note: 'Every priced leg, including suspected round trips on both sides.',
    received: 'movedInUsd',
    sent: 'movedOutUsd',
    net: 'netMovedUsd',
  },
];

export const movementBasis = id => MOVEMENT_BASES.find(basis => basis.id === id) ?? MOVEMENT_BASES[0];

export function buildFinancialSummary({ totals = null, bridge = null, coverage = null, basis: basisId = 'churn-free' } = {}) {
  // No priced totals means no summary: the unpriced presentation states what was
  // observed instead of printing zeros.
  if (!totals) return null;
  const basis = movementBasis(basisId);
  const covered = coverageText(coverage);
  const net = netDirection(totals[basis.net]);
  // A bridge figure exists only when a reconciliation does. No reconciliation is
  // an unknown figure, never a zero: a missing value prints an em dash, while a
  // completed reconciliation with nothing found prints $0.00.
  const reconciled = bridge != null;
  const bridgeValue = key => (reconciled && bridge[key] != null ? Number(bridge[key]) : null);
  const possible = reconciled
    ? (Number(bridge.possibleRefundUsd) || 0) + (Number(bridge.corroboratedRefundUsd) || 0)
    : null;
  // Each figure is the stored total its own dictionary entry defines. The basis
  // decides which population is read; it never relabels a churn-inclusive total
  // as a churn-excluded one.
  const primary = [
    figure({ id: basis.received, label: 'Received', money: money(totals[basis.received]), tone: 'mint', evidence: 'priced', coverage: covered }),
    figure({ id: basis.sent, label: 'Sent', money: money(totals[basis.sent]), tone: 'red', evidence: 'priced', coverage: covered }),
    // The net figure is the stored total, read as a direction. A negative net is
    // an inflow, printed unsigned, with the signed value kept for details.
    figure({
      id: basis.net,
      label: basis.id === 'churn-free' ? `${net.label} excl. churn` : net.label,
      money: { value: totals[basis.net], display: net.value, exact: `${net.signed} signed`, kind: 'usd' },
      tone: 'cyan',
      evidence: 'priced',
      coverage: covered,
    }),
    // Classified outbound value answers a different question and keeps its own
    // definition: it is not a movement total and is never added to one.
    figure({ id: 'exitedUsd', label: 'Classified outbound', money: money(totals.exitedUsd), tone: 'violet', evidence: 'priced', coverage: covered }),
  ];
  const groups = [
    {
      id: 'volume',
      label: 'Volume and movement',
      note: 'Churn-inclusive volume and the round-trip evidence behind it.',
      figures: [
        figure({ id: 'grossUsd', label: `Gross volume${totals.churnUsd > 0 ? ` (incl. ${money(totals.churnUsd).display} churn)` : ''}`, money: money(totals.grossUsd), tone: 'mint', evidence: 'priced', coverage: covered }),
        figure({ id: 'churnUsd', money: money(totals.churnUsd), tone: 'muted', evidence: 'priced', coverage: covered }),
        figure({ id: 'verifiedFlashLoanUsd', money: money(totals.verifiedFlashLoanUsd), tone: 'cyan', evidence: 'priced', coverage: covered }),
      ],
    },
    {
      id: 'bridges',
      label: 'Bridge evidence',
      note: reconciled
        ? 'Initiation, refund, settlement and outstanding are four statements about the same funds, never one total.'
        : 'No bridge reconciliation is available for this run, so these figures are unknown rather than zero.',
      figures: [
        figure({ id: 'bridgeRefundedUsd', label: 'Verified bridge refunds', money: money(bridgeValue('verifiedRefundUsd')), tone: 'mint', evidence: 'bridges', note: reconciled ? null : 'No reconciliation available.' }),
        figure({
          id: 'bridgePossibleRefundUsd',
          money: money(possible),
          tone: 'amber',
          evidence: 'bridges',
          reducesOutstanding: false,
          note: !reconciled
            ? 'No reconciliation available.'
            : bridge.corroboratedRefundUsd
              ? `${exactUsd(bridge.corroboratedRefundUsd)} of this is corroborated by two circumstances; it does not reduce confirmed outstanding.`
              : 'Not confirmed, so it does not reduce confirmed outstanding.',
        }),
        figure({ id: 'bridgeNetOutstandingUsd', label: 'Confirmed bridge outstanding', money: money(bridgeValue('netOutstandingUsd')), tone: 'violet', evidence: 'bridges', note: reconciled ? null : 'No reconciliation available.' }),
        figure({ id: 'bridgeSettledUsd', label: 'Verified destination settlement', money: money(bridgeValue('settledUsd')), tone: 'cyan', evidence: 'bridges', note: reconciled ? null : 'No reconciliation available.' }),
        figure({ id: 'bridgeUnresolvedUsd', money: money(bridgeValue('unresolvedUsd')), tone: 'amber', evidence: 'bridges', note: reconciled ? null : 'No reconciliation available.' }),
      ],
    },
    {
      id: 'pricing',
      label: 'Pricing basis',
      note: 'Every dollar figure is a historical price point at the moment each leg moved.',
      figures: [
        figure({
          id: 'coverage',
          label: 'Historical pricing coverage',
          money: percent(coverage?.success?.percent ?? null, covered),
          tone: 'muted',
          evidence: 'priced',
          coverage: covered,
          note: covered ? `Evaluated against ${covered} priced and unpriced legs.` : 'No pricing run stored yet.',
        }),
        figure({
          id: 'unpricedCount',
          label: 'Unpriced legs',
          money: { value: totals.unpricedCount ?? null, display: countText(totals.unpricedCount), exact: `${countText(totals.unpricedCount)} legs with no price point`, kind: 'count' },
          tone: 'muted',
          evidence: 'priced',
          note: 'Unpriced legs are absent from every dollar figure and never valued at zero.',
        }),
      ],
    },
  ];
  return {
    primary,
    groups,
    basis,
    // The population every comparable figure above was read from, stated once.
    basisLine: `${basis.short}: ${basis.note}`,
    // Stated once, so no reader adds two figures that answer different questions.
    note: 'Figures come from different populations and are not additive. Classified outbound value answers its own question and is never added to a movement total. Every figure is an observation, not a loss, a profit or an amount proven stolen.',
  };
}