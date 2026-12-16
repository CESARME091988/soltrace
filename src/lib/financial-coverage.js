// One financial coverage presentation model for the whole application.
//
// The investigation holds several different populations, and they are never
// interchangeable:
//
//   retrieved      every unique transaction in the pages read
//   eligible       transfer legs the pricing engine would price (deduped, churn
//                  and self legs removed, capped per run)
//   evaluated      legs a pricing run has actually looked at, stored as one
//                  PricedTransfer record each, priced or explicitly unpriced
//   priced         evaluated legs that carry a historical price point
//   unpriced       evaluated legs with no price point for their time
//   pending        eligible legs no run has evaluated yet
//
// A ratio is only ever formed inside one of these populations, and every figure
// this module prints names its numerator and denominator. A percentage that is
// not whole is never rounded up to 100, and a missing denominator is reported as
// unavailable rather than as a zero.
import { count } from '@/lib/count-format';

export const COVERAGE_STATE = {
  not_started: 'Pricing not started',
  in_progress: 'Pricing in progress',
  paused: 'Pricing paused',
  partial: 'Partially priced',
  complete: 'Pricing complete',
  unavailable: 'Pricing unavailable',
  stale: 'Historical pricing stale',
  conflicting: 'Conflicting valuation evidence',
};

const numeric = value => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
};

// A percentage with the precision its denominator supports. Two decimals, and
// never 100 while anything in that population is still missing.
export function coveragePercent(part, whole) {
  const numerator = numeric(part);
  const denominator = numeric(whole);
  if (numerator === null || denominator === null || denominator <= 0) return null;
  if (numerator > denominator) return null;
  if (numerator === denominator) return { percent: 100, text: '100%', complete: true };
  const rounded = Math.round((numerator / denominator) * 10000) / 100;
  const percent = Math.min(99.99, rounded);
  return { percent, text: percentText(percent), complete: false };
}

function percentText(percent) {
  if (percent === null || percent === undefined) return null;
  return Number.isInteger(percent) ? `${percent}%` : `${percent.toFixed(2)}%`;
}

// "1,697 of 1,699" with the share beside it, or the reason it cannot be formed.
function ratioText(part, whole) {
  const share = coveragePercent(part, whole);
  if (!share) return null;
  return `${count(part)} of ${count(whole)} (${share.text})`;
}

// The coverage of one investigation, in the five terms the workspace needs:
//
//   progress     evaluated / eligible      how far a pricing run has got
//   evaluated    priced / evaluated        how many of those could be priced
//   overall      priced / eligible         how much of the evidence carries value
//   counterparty priced / subject legs     the population a share is quoted against
//   withheld     records held back from every figure above, and why
//
// `eligible` is only known while a pricing run is describing its own population,
// so after a reload the overall figure reports itself unavailable instead of
// dividing by a number nobody stored.
export function financialCoverage({
  summary = null, totals = null, scope = null, progress = null,
  stale = false, running = false, paused = false, pending = false,
} = {}) {
  const priced = numeric(totals?.pricedCount ?? summary?.pricedCount);
  const unpriced = numeric(totals?.unpricedCount ?? summary?.unpricedCount);
  const evaluated = priced !== null && unpriced !== null ? priced + unpriced : null;
  const eligible = numeric(progress?.total);
  const progressDone = numeric(progress?.done);
  const runEvaluated = progressDone !== null ? progressDone : evaluated;

  const withheld = {
    unresolved: numeric(totals?.unresolvedCount) ?? 0,
    unresolvedUsd: numeric(totals?.unresolvedPotentialUsd) ?? 0,
    conflicts: numeric(totals?.valuationConflictCount) ?? 0,
    duplicates: numeric(totals?.duplicates) ?? 0,
    failed: numeric(totals?.failedCount) ?? 0,
  };
  const anyWithheld = withheld.unresolved + withheld.conflicts + withheld.duplicates + withheld.failed > 0;

  let state;
  if (stale) state = 'stale';
  else if (running) state = 'in_progress';
  else if (paused) state = 'paused';
  else if (evaluated === null || evaluated === 0) state = pending ? 'in_progress' : 'not_started';
  else if (priced === 0) state = 'partial';
  else if (unpriced === 0 && (eligible === null || eligible <= evaluated)) state = anyWithheld && withheld.conflicts ? 'conflicting' : 'complete';
  else state = 'partial';

  const items = [];
  // A. How far the run has got through the population it set out to price.
  if (eligible !== null && runEvaluated !== null) {
    items.push({
      id: 'progress',
      label: 'Pricing progress',
      part: runEvaluated,
      whole: eligible,
      text: ratioText(runEvaluated, eligible),
    });
  }
  // B. Of the legs a run evaluated, how many carry a price.
  if (evaluated !== null && evaluated > 0) {
    items.push({
      id: 'evaluated',
      label: 'Evaluated transfers priced',
      part: priced,
      whole: evaluated,
      text: ratioText(priced, evaluated),
      note: unpriced > 0 ? `${count(unpriced)} evaluated ${unpriced === 1 ? 'leg has' : 'legs have'} no price point for their time` : null,
    });
  }
  // C. Of everything eligible, how much carries a price. Only while the
  // population is known.
  if (eligible !== null && priced !== null) {
    items.push({
      id: 'overall',
      label: 'Overall eligible coverage',
      part: priced,
      whole: eligible,
      text: ratioText(priced, eligible),
    });
  }
  // D. The population a counterparty share is quoted against.
  if (scope && numeric(scope.count) > 0) {
    items.push({
      id: 'counterparties',
      label: 'Counterparty coverage',
      part: numeric(scope.priced) ?? 0,
      whole: numeric(scope.count),
      text: ratioText(numeric(scope.priced) ?? 0, numeric(scope.count)),
    });
  }
  // E. What no figure above includes, and why.
  if (anyWithheld) {
    const parts = [];
    if (withheld.unresolved) parts.push(`${count(withheld.unresolved)} unresolved ${withheld.unresolved === 1 ? 'record' : 'records'} held back`);
    if (withheld.conflicts) parts.push(`${count(withheld.conflicts)} conflicting ${withheld.conflicts === 1 ? 'valuation' : 'valuations'} withheld`);
    if (withheld.duplicates) parts.push(`${count(withheld.duplicates)} duplicate ${withheld.duplicates === 1 ? 'record' : 'records'} dropped`);
    if (withheld.failed) parts.push(`${count(withheld.failed)} failed ${withheld.failed === 1 ? 'transfer' : 'transfers'} excluded`);
    items.push({ id: 'withheld', label: 'Withheld or unresolved evidence', text: parts.join(' · ') });
  }

  const progressItem = items.find(item => item.id === 'progress');
  const evaluatedItem = items.find(item => item.id === 'evaluated');
  // The one line the panel and the strip print: the run's own progress first,
  // then how many of those legs could be priced.
  const headline = progressItem?.text
    ? `${progressItem.text} evaluated${evaluatedItem?.text ? `, ${evaluatedItem.text} priced` : ''}`
    : evaluatedItem?.text
      ? `${evaluatedItem.text} priced`
      : null;

  return {
    state,
    stateLabel: COVERAGE_STATE[state],
    priced,
    unpriced,
    evaluated,
    eligible,
    pending: eligible !== null && evaluated !== null ? Math.max(0, eligible - evaluated) : null,
    // The evaluated success rate, which is what most surfaces print.
    success: coveragePercent(priced, evaluated),
    overall: coveragePercent(priced, eligible),
    progress: coveragePercent(runEvaluated, eligible),
    counterparty: scope ? coveragePercent(numeric(scope.priced) ?? 0, numeric(scope.count)) : null,
    withheld,
    anyWithheld,
    items,
    headline,
    // Nothing may claim completeness while a leg is unpriced, pending or held back.
    complete: state === 'complete',
  };
}