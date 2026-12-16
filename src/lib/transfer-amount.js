// The amount contract: integer base units as a decimal string, plus the token's
// own decimals. formatUnits enforces that contract and throws when it is broken,
// so every new caller checks first and prints "Amount unavailable" rather than
// guessing a precision or substituting zero.
import { formatUnits } from '@/components/Amount';
import { tokenName } from '@/lib/trace-model';

export const AMOUNT_UNAVAILABLE = 'Amount unavailable';

// Integer base units as a BigInt, or null when the value is not an integer.
export function baseUnits(value) {
  const units = value?.units;
  if (typeof units === 'bigint') return units;
  if (typeof units === 'number' && !Number.isSafeInteger(units)) return null;
  const text = String(units ?? '');
  return /^-?\d+$/.test(text) ? BigInt(text) : null;
}

export function validAmount(value) {
  const decimals = value?.decimals;
  return Number.isInteger(decimals) && decimals >= 0 && decimals <= 255 && baseUnits(value) !== null;
}

// "1.25 SOL", or "Amount unavailable" when the transfer carries no usable
// amount. Never a zero, never an assumed nine decimals.
export function amountText(value) {
  if (!validAmount(value)) return AMOUNT_UNAVAILABLE;
  try {
    const text = formatUnits(String(value.units), value.decimals);
    return value.token ? `${text} ${tokenName(value.token)}` : text;
  } catch {
    return AMOUNT_UNAVAILABLE;
  }
}