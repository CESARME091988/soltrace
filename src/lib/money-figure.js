// Compact and exact money, side by side.
//
// The workspace prints a compact figure in the main presentation ($1.04B) and
// keeps the exact figure one hover, focus or expansion away. Both come from the
// same stored value: nothing here recalculates a financial result, it only
// shortens how it is read.
import { MINUS } from '@/lib/money-format';

const BANDS = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];

// $1.04B · $140.76M · $6.09M · $85.53K · $999.00 · <$0.01 · $0.00 · —
// A value that is not known prints an em dash, never zero.
export function compactUsd(value) {
  const number = Number(value);
  if (value == null || value === '' || !Number.isFinite(number)) return '—';
  const magnitude = Math.abs(number);
  const sign = number < 0 ? MINUS : '';
  if (magnitude === 0) return '$0.00';
  // A nonzero amount never reads as zero, and a negative one keeps its sign.
  if (magnitude < 0.01) return `${sign}<$0.01`;
  for (const [size, suffix] of BANDS) {
    if (magnitude >= size) return `${sign}$${(magnitude / size).toFixed(2)}${suffix}`;
  }
  return `${sign}$${magnitude.toFixed(2)}`;
}

// The full stored precision, for a title, a focus announcement or a details row.
// Cents are kept on every amount: an exact figure that rounded a million to whole
// dollars would not be exact.
export const exactUsd = value => {
  const number = Number(value);
  if (value == null || value === '' || !Number.isFinite(number)) return '—';
  const magnitude = Math.abs(number);
  // A known zero reads as a zero, in the same shape as the compact figure.
  if (number === 0) return '$0.00';
  const digits = magnitude >= 1 ? 2 : 6;
  // Below the printed precision the figure says so instead of rounding to zero:
  // a nonzero movement is never presented as an exact zero.
  if (number !== 0 && magnitude < 10 ** -digits) return `${number < 0 ? MINUS : ''}<$0.000001`;
  const text = magnitude.toLocaleString('en-US', { minimumFractionDigits: digits === 2 ? 2 : 0, maximumFractionDigits: digits });
  return `${number < 0 ? MINUS : ''}$${text}`;
};

// A figure carries both readings, so a component can never print one without the
// other being available.
export const figurePair = value => ({ compact: compactUsd(value), exact: exactUsd(value) });

// A count with thousands separators, for populations beside a value.
export const countText = value => {
  const number = Number(value);
  if (value == null || !Number.isFinite(number)) return '—';
  return number.toLocaleString('en-US');
};