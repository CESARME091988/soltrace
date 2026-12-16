// The canonical transfer identity.
//
// One transfer leg is identified by its chain, its transaction signature, its own
// instruction index inside that transaction, its asset, its endpoints and its
// exact raw amount. Nothing downstream may identify a leg by an address pair or a
// rounded amount: two legs of one transaction can share both and still be two
// different transfers.
//
// `transferLocator` is the short form used to join a stored price row back to the
// leg it was computed from. It is unique per leg because a transaction cannot hold
// two transfers at the same index.

export const SOL_MINT = 'SOL';
export const WRAPPED_SOL_MINT = 'So11111111111111111111111111111111111111112';
export const CHAIN = 'solana';

// The asset a leg moved. Native SOL and wrapped SOL stay distinct here: they are
// different instructions even though the value view treats them as one asset.
export const assetOf = row => String(row?.mint ?? row?.token ?? '') || 'unknown';

const integerText = value => {
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  if (typeof value === 'string' && /^-?\d+$/.test(value)) return BigInt(value).toString();
  return null;
};

// The exact amount when base units are present, otherwise the shortest exact
// representation of the stored decimal. Never a formatted or rounded figure.
export function rawAmountOf(row) {
  const units = integerText(row?.units);
  if (units !== null) return units;
  const amount = Number(row?.amount);
  return Number.isFinite(amount) ? String(amount) : 'unavailable';
}

// The transfer's own index inside its transaction: stored rows carry hop_index,
// retrieved legs carry legIndex, the transaction panel carries index.
export function hopOf(row) {
  const index = row?.hopIndex ?? row?.hop_index ?? row?.legIndex ?? row?.index;
  return Number.isInteger(index) ? index : 0;
}

export const signatureOf = row => String(row?.signature ?? row?.sig ?? '');

export const transferLocator = row => `${signatureOf(row)}:${hopOf(row)}`;

export function transferIdentity(row, { chain = CHAIN } = {}) {
  return [
    chain,
    signatureOf(row),
    hopOf(row),
    assetOf(row),
    String(row?.from ?? row?.from_address ?? ''),
    String(row?.to ?? row?.to_address ?? ''),
    rawAmountOf(row),
  ].join('|');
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