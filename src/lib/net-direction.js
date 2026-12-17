// The one signed net-direction convention for the whole app.
//
//   net = outflow - inflow
//   positive -> Net outflow
//   negative -> Net inflow
//   zero     -> Balanced
//   unknown  -> Unavailable (never zero)
import { compactUsd, exactUsd } from './money-figure.js';

export const netOf = (inUsd, outUsd) => {
  const inflow = Number(inUsd);
  const outflow = Number(outUsd);
  if (!Number.isFinite(inflow) || !Number.isFinite(outflow)) return null;
  return outflow - inflow;
};

export function netDirection(netUsd) {
  const net = netUsd == null ? null : Number(netUsd);
  if (net == null || !Number.isFinite(net)) {
    return { key: 'unavailable', label: 'Unavailable', tone: 'muted', sign: '', net: null };
  }
  if (net > 0) return { key: 'outflow', label: 'Net outflow', tone: 'out', sign: '+', net };
  if (net < 0) return { key: 'inflow', label: 'Net inflow', tone: 'in', sign: '\u2212', net };
  return { key: 'balanced', label: 'Balanced', tone: 'neutral', sign: '', net: 0 };
}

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