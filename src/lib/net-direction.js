// The one signed net-direction convention for the whole app.
//
//   net = outflow - inflow
//   positive -> Net outflow
//   negative -> Net inflow
//   zero     -> Balanced
//   unknown  -> Unavailable (never zero)
//
// The signed figure stays available where it is analytical: calculation details,
// methodology, tooltips and machine-readable exports. The headline never prints
// a minus sign beside a direction, because the label already carries the meaning
// and "Net inflow -$18.07M" reads as a contradiction. Headlines use the label
// with an absolute magnitude: "Net inflow $18.07M".
import { compactUsd, exactUsd } from './money-figure.js';
import { optionalNumber } from './number-guard.js';

// Absent is not zero. `netOf(null, 60)` is unknown, not -60, because a side with
// no figure at all was never observed to be zero.
export const netOf = (inUsd, outUsd) => {
  const inflow = optionalNumber(inUsd);
  const outflow = optionalNumber(outUsd);
  if (inflow == null || outflow == null) return null;
  return outflow - inflow;
};

export function netDirection(netUsd) {
  const net = optionalNumber(netUsd);
  if (net == null) return { key: 'unavailable', label: 'Unavailable', tone: 'muted', sign: '', net: null };
  if (net > 0) return { key: 'outflow', label: 'Net outflow', tone: 'out', sign: '+', net };
  if (net < 0) return { key: 'inflow', label: 'Net inflow', tone: 'in', sign: '\u2212', net };
  return { key: 'balanced', label: 'Balanced', tone: 'neutral', sign: '', net: 0 };
}

// Internal, signed: calculation details, tooltips, methodology, CSV.
export const signedCompact = netUsd => {
  const direction = netDirection(netUsd);
  if (direction.key === 'unavailable') return '\u2014';
  if (direction.key === 'balanced') return compactUsd(0);
  return `${direction.sign}${compactUsd(Math.abs(direction.net))}`;
};

export const signedExact = netUsd => {
  const direction = netDirection(netUsd);
  if (direction.key === 'unavailable') return '\u2014';
  if (direction.key === 'balanced') return exactUsd(0);
  return `${direction.sign}${exactUsd(Math.abs(direction.net))}`;
};

// The headline magnitude: never signed, because the label beside it is the sign.
export const netMagnitude = netUsd => {
  const direction = netDirection(netUsd);
  if (direction.key === 'unavailable') return '\u2014';
  return compactUsd(Math.abs(direction.net));
};

export const netMagnitudeExact = netUsd => {
  const direction = netDirection(netUsd);
  if (direction.key === 'unavailable') return '\u2014';
  return exactUsd(Math.abs(direction.net));
};

// "Net inflow $18.07M" · "Net outflow $140.76M" · "Balanced $0.00" · "—".
export const netHeadline = netUsd => {
  const direction = netDirection(netUsd);
  if (direction.key === 'unavailable') return '\u2014';
  return `${direction.label} ${compactUsd(Math.abs(direction.net))}`;
};