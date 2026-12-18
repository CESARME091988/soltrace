import { base58ToHex } from '@/lib/bridges';

const programs = new Set(['MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo']);

export function extractMemos(instructions, feePayer) {
  const memos = [];
  for (const ix of instructions) {
    if (!programs.has(ix.programId)) continue;
    let text = typeof ix.parsed === 'string' ? ix.parsed : '';
    if (!text && typeof ix.data === 'string' && ix.data.length <= 2048) {
      const hex = base58ToHex(ix.data);
      if (!hex) continue;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(hex.match(/../g), byte => parseInt(byte, 16))); }
      catch { continue; }
    }
    text = text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, 600);
    if (!text) continue;
    const authors = Array.isArray(ix.accounts) ? ix.accounts.filter(address => typeof address === 'string') : []; 
    // Without explicit memo signers, use the signer who submitted the transaction.
    memos.push({ text, authors: authors.length ? authors : feePayer ? [feePayer] : [] });
    if (memos.length === 16) break;
  }
  return memos;
}

export function traceMemos(view) {
  const seen = new Set();
  return view.rows.flatMap(row => {
    if (row.failed || !row.sig || seen.has(row.sig)) return [];
    seen.add(row.sig);
    return (row.memos ?? []).map((memo, index) => ({ ...memo, key: `${row.sig}:memo:${index}`, signature: row.sig, time: row.time, subject: memo.authors.includes(view.root) }));
  }).sort((a, b) => Number(b.subject) - Number(a.subject) || (b.time ?? 0) - (a.time ?? 0));
}