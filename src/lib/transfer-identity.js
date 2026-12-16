// The canonical transfer identity.
//
// A transfer is LOCATED by its chain, its transaction signature and its own index
// inside that transaction, and DESCRIBED by its asset, its endpoints and its exact
// amount. The two are kept apart on purpose: the location is what joins a stored
// price row back to the leg it was computed from, while the description is what
// proves two records really are the same transfer. A missing index is never turned
// into index zero, and a decimal amount and the exact base units it came from are
// the same amount, not two identities.

export const SOL_MINT = 'SOL';
export const WRAPPED_SOL_MINT = 'So11111111111111111111111111111111111111112';
export const CHAIN = 'solana';

// The only five relationships a transfer can have with the investigated wallet.
// `peer` is a transfer between two counterparties: context for the trace, never a
// subject receipt or payment. `unknown` is a record missing an endpoint.
export const DIRECTIONS = { IN: 'in', OUT: 'out', SELF: 'self', PEER: 'peer', UNKNOWN: 'unknown' };

export const assetOf = row => String(row?.mint ?? row?.token ?? '') || 'unknown';

const integerText = value => {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return BigInt(value.trim()).toString();
  return null;
};

// The exact base units a record carries, as canonical digits, or null when it
// carries none. Used to verify the decimals a valuation was computed with.
export const exactUnits = row => integerText(row?.units);

// The transfer's own index inside its transaction: stored rows carry hop_index,
// retrieved legs carry hopIndex, the transaction panel carries legIndex. An
// observed zero is a real index. Anything absent, negative, fractional or
// malformed is unknown and stays null.
export function observedIndex(row) {
  const raw = row?.hopIndex ?? row?.hop_index ?? row?.legIndex ?? row?.index;
  if (typeof raw === 'number') return Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
  if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
    const value = Number(raw.trim());
    return Number.isSafeInteger(value) ? value : null;
  }
  return null;
}

// Kept under its old name for callers that only need the value: it now answers
// null when the index was not observed, instead of inventing zero.
export const hopOf = observedIndex;
export const indexResolved = row => observedIndex(row) !== null;
export const signatureOf = row => String(row?.signature ?? row?.sig ?? '');

// signature:index, or signature:? when the index could not be established. The
// sentinel can never collide with an observed index, so an unresolved record is
// never joined to index zero's price.
export const transferLocator = row => `${signatureOf(row)}:${observedIndex(row) ?? '?'}`;
export const locatorResolved = locator => typeof locator === 'string' && locator.length > 2 && !locator.endsWith(':?');

const MAX_SCALE = 30;

// The stored decimal as plain digits.
//
// String() is the shortest text that round-trips to the same number, which is the
// decimal the record actually states: 0.8 stays "0.8" instead of the binary
// expansion toFixed would produce. Exponent notation (1e-7) is expanded, because
// no amount arithmetic can read it.
function decimalText(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  const text = String(number);
  if (!/e/i.test(text)) return text;
  const [mantissa, exponent] = text.toLowerCase().split('e');
  const power = Number(exponent);
  const [whole, fraction = ''] = mantissa.split('.');
  const digits = `${whole}${fraction}`;
  if (power >= 0) return `${digits}${'0'.repeat(Math.max(0, power - fraction.length))}`;
  const point = digits.length + power;
  if (point > 0) return `${digits.slice(0, point)}.${digits.slice(point)}`;
  return `0.${'0'.repeat(-point)}${digits}`;
}

// The scale (decimals) implied by an exact unit count and the decimal amount it
// produced. Derived from the two, never assumed: a mint whose decimals are
// unknown keeps a null scale rather than a guessed one.
function derivedScale(units, amount) {
  const human = Number(amount);
  const raw = Number(units);
  if (!(human > 0) || !(raw > 0) || !Number.isFinite(human) || !Number.isFinite(raw)) return null;
  const scale = Math.round(Math.log10(raw / human));
  if (scale < 0 || scale > MAX_SCALE) return null;
  if (Math.abs(raw / human / 10 ** scale - 1) > 1e-9) return null;
  return scale;
}

// The exact amount as (integer mantissa, decimal scale). Base units win when they
// are present; the stored decimal is the fallback for rows priced before units
// were recorded. null means the record carries no readable amount at all.
export function amountParts(row) {
  const units = integerText(row?.units);
  if (units !== null) {
    const mantissa = BigInt(units);
    if (mantissa < 0n) return null;
    const declared = Number(row?.decimals);
    const scale = Number.isInteger(declared) && declared >= 0 && declared <= MAX_SCALE
      ? declared
      : derivedScale(mantissa, row?.amount);
    return { mantissa, scale };
  }
  const text = decimalText(row?.amount);
  if (!text) return null;
  const [whole, fraction = ''] = text.split('.');
  const digits = `${whole}${fraction}`.replace(/^0+(?=\d)/, '') || '0';
  return { mantissa: BigInt(digits), scale: fraction.length };
}

// One comparable text for an amount, whatever representation produced it: 0.8 SOL
// reads "8e-1" whether it arrived as units 800000000 with 9 decimals or as the
// decimal 0.8. Trailing zeros are stripped so the two never differ.
export function canonicalAmount(row) {
  const parts = amountParts(row);
  if (!parts) return 'unknown';
  if (parts.scale === null) return `u${parts.mantissa}`;
  let { mantissa, scale } = parts;
  while (scale > 0 && mantissa % 10n === 0n) { mantissa /= 10n; scale -= 1; }
  return `${mantissa}e-${scale}`;
}

export const sameAmount = (a, b) => canonicalAmount(a) === canonicalAmount(b);

const chainOf = (row, fallback) => String(row?.chain ?? fallback ?? CHAIN);

// Everything that describes a transfer, in the form comparisons use.
export function transferContent(row, { chain } = {}) {
  return {
    chain: chainOf(row, chain),
    signature: signatureOf(row),
    index: observedIndex(row),
    asset: assetOf(row),
    from: String(row?.from ?? row?.from_address ?? ''),
    to: String(row?.to ?? row?.to_address ?? ''),
    amount: canonicalAmount(row),
  };
}

export const transferIdentity = (row, { chain } = {}) => {
  const content = transferContent(row, { chain });
  return [content.chain, content.signature, content.index ?? '?', content.asset, content.from, content.to, content.amount].join('|');
};

// The compact, storable form of the same identity: the location plus the asset
// and the canonical amount. The endpoints stay their own record columns.
export const transferFingerprint = row => {
  const content = transferContent(row);
  return [content.signature, content.index ?? '?', content.asset, content.amount].join(':');
};

const FIELDS = ['chain', 'signature', 'index', 'asset', 'from', 'to', 'amount'];

// Do two records describe the same transfer? Every identity attribute is compared,
// so a record that differs in any of them is a different transfer (or a conflict),
// never an overwrite.
export function compareTransfers(a, b, { chain } = {}) {
  const left = transferContent(a, { chain });
  const right = transferContent(b, { chain });
  return { same: FIELDS.every(field => left[field] === right[field]), differences: FIELDS.filter(field => left[field] !== right[field]) };
}

export const sameTransfer = (a, b, options) => compareTransfers(a, b, options).same;

// Who moved value to whom, relative to the investigated wallet. Only `in` and
// `out` are direct relationships with the subject; a transfer between two
// counterparties is context, and a transfer with a missing endpoint is unknown.
export function directionOf(row, wallet) {
  const from = String(row?.from_address ?? row?.from ?? '');
  const to = String(row?.to_address ?? row?.to ?? '');
  if (!from || !to || !wallet) return DIRECTIONS.UNKNOWN;
  if (from === to) return from === wallet ? DIRECTIONS.SELF : DIRECTIONS.PEER;
  if (from === wallet) return DIRECTIONS.OUT;
  if (to === wallet) return DIRECTIONS.IN;
  return DIRECTIONS.PEER;
}

// One row per transaction. A page boundary can return a transaction twice; it is
// still one transaction, and counting it twice would inflate every figure below.
export function uniqueRows(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows ?? []) {
    const signature = signatureOf(row);
    if (!signature || seen.has(signature)) continue;
    seen.add(signature);
    out.push(row);
  }
  return out;
}