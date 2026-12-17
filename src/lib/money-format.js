// One way to print money, everywhere.
//
// Rules: a value that is not known prints an em dash, never zero; an actual zero
// prints $0.00; a positive value under a cent prints <$0.01, so it is never
// confused with zero; a negative uses the true minus sign, not a hyphen; and the
// exact value is always available through `usdExact` for a title or details line.

export const MINUS = '\u2212';

const trimZeros = text => (text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text);

function magnitudeText(value) {
  const number = Math.abs(Number(value));
  if (number === 0) return '$0.00';
  if (number < 0.01) return '<$0.01';
  if (number < 1) return `$${trimZeros(number.toFixed(4))}`;
  if (number < 1e6) return `$${number.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `$${number.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

// $475.80 · −$11.24 · $0.0894 · <$0.01 · $0.00 · —
export function usd(value, { empty = '—' } = {}) {
  const number = Number(value);
  if (value == null || value === '' || !Number.isFinite(number)) return empty;
  const body = magnitudeText(number);
  return number < 0 ? `${MINUS}${body}` : body;
}

// +$48.05 · −$11.24 · $0.00 · — for a figure that is explicitly a movement.
export function usdSigned(value, { empty = '—' } = {}) {
  const number = Number(value);
  if (value == null || value === '' || !Number.isFinite(number)) return empty;
  if (number === 0) return '$0.00';
  return `${number > 0 ? '+' : MINUS}${magnitudeText(number)}`;
}

// The full stored precision, for a title attribute or a details line.
export function usdExact(value, { empty = '—' } = {}) {
  const number = Number(value);
  if (value == null || value === '' || !Number.isFinite(number)) return empty;
  const abs = Math.abs(number);
  const digits = abs >= 1 ? 6 : 12;
  return `${number < 0 ? MINUS : ''}$${trimZeros(abs.toFixed(digits))}`;
}

// The signed net figure read as a direction, not as a negative number.
//
// Net movement is outflow minus inflow: positive means more left the wallet than
// arrived, negative means more arrived than left, zero means the two sides are
// equal. The signed figure is kept for details, tooltips and machine-readable
// exports; the label never calls an outflow a loss.
export function netDirection(value) {
  const number = Number(value);
  if (value == null || value === '' || !Number.isFinite(number)) {
    return { label: 'Net observed movement', value: '—', signed: '—', tone: 'unknown', sign: 0 };
  }
  if (number === 0) return { label: 'Balanced', value: usd(0), signed: usdSigned(0), tone: 'balanced', sign: 0 };
  return number > 0
    ? { label: 'Net outflow', value: usd(number), signed: usdSigned(number), tone: 'outflow', sign: 1 }
    : { label: 'Net inflow', value: usd(Math.abs(number)), signed: usdSigned(number), tone: 'inflow', sign: -1 };
}

// "Net inflow $11.24" · "Net outflow $11.24" · "Balanced $0.00".
export const netText = value => {
  const view = netDirection(value);
  return view.label === 'Balanced' ? `Balanced ${view.value}` : `${view.label} ${view.value}`;
};

// A priced row prints its value; an unpriced row says so instead of claiming $0.
export const pricedText = (row, { empty = 'Unpriced' } = {}) => (
  row?.confidence === 'unpriced' || row?.c === 'unpriced' || row?.v == null && row?.value_usd == null
    ? empty
    : usd(row?.v ?? row?.value_usd)
);