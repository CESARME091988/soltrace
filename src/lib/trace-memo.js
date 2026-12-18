import { base58ToHex } from '@/lib/bridges';

export function decodeMemo(data) {
  if (typeof data !== 'string' || !data) return '';
  const hex = base58ToHex(data);
  if (!hex) return data;
  const bytes = Uint8Array.from(hex.match(/../g), pair => parseInt(pair, 16));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return data; }
}

// Captures made before memoEncoding was stored can still contain instruction data.
export function withMemoText(row) {
  if (!row.memo || row.memoEncoding === 'utf8') return row;
  return { ...row, memo: decodeMemo(row.memo), memoEncoding: 'utf8' };
}