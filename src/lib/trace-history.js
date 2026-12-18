import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { canTraceDepth, validWallet, numeric } from '@/lib/trace-model';
import { requireUser } from '@/lib/auth-middleware';
import { activeTracePass } from '@/lib/trace-pass.server';
import { tiers } from '@/lib/solana-tiers';
import { includesCircleProgram } from '@/lib/trace-cctp.server';
import { bridges, rowOrders, base58ToHex } from '@/lib/bridges';
import { walletDeltas } from '@/lib/trace-balances';
import { memecoinTrades } from '@/lib/trace-memecoin.server';
import { openInvestigation, readSavedPage, saveInvestigationPage } from '@/lib/investigation-store.server';
import { windowTimestamps } from '@/lib/trace-window';

export const getTracePass = createServerFn().middleware([requireUser]).handler(({ context }) => activeTracePass(context));

const testTierInput = z.enum(['snapshot', 'deep', 'full']).optional();

// Routers and aggregators (Phantom, Jupiter, LI.FI, cpi_proxy) reach a bridge
// through CPI, so instructions are collected at any nesting depth, from both the
// enhanced-API shape (instructions[].innerInstructions[].instructions[]) and the
// raw RPC shape (innerInstructions[].instructions[]).
const collectInstructions = (node, out = []) => {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectInstructions(item, out);
    return out;
  }
  if (typeof node.programId === 'string') out.push(node);
  if (node.innerInstructions) collectInstructions(node.innerInstructions, out);
  if (node.instructions) collectInstructions(node.instructions, out);
  return out;
};
const instructionsOf = t => collectInstructions([t.instructions, t.innerInstructions, t.meta?.innerInstructions]);

// Bridge instruction data is kept only for known bridge programs, so Relay's
// order id and bridge detection both work from the saved row.
const bridgePrograms = new Set(bridges.flatMap(bridge => bridge.programs ?? []));
const bridgeInstructions = instructions => instructions
  .filter(instruction => bridgePrograms.has(instruction.programId) && instruction.data)
  .slice(0, 12)
  .map(instruction => ({ p: instruction.programId, d: instruction.data }));

// A "To date" window must not spend fully parsed transaction pages on newer
// history. getSignaturesForAddress returns 1000 signatures with their blockTime
// per call, so the walk jumps straight to the newest signature at or before the
// window's end. Capped so a very busy wallet stays responsive.
const SIGNATURE_PAGES = 50;

async function walkToWindow(key, address, toTs) {
  let cursor;
  for (let page = 0; page < SIGNATURE_PAGES; page++) {
    const body = { jsonrpc: '2.0', id: 1, method: 'getSignaturesForAddress', params: [address, { limit: 1000, commitment: 'finalized', ...(cursor ? { before: cursor } : {}) }] };
    let r;
    try { r = await fetch(`https://api-mainnet.helius-rpc.com/?api-key=${key}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); }
    catch { return { error: 'Helius did not respond while locating the time window. Resume to retry this page.' }; }
    if (!r.ok) return { error: r.status === 429 ? 'Helius rate limit reached while locating the time window. Your progress is saved for this search.' : 'Helius could not locate the time window. Resume to retry.', wait: r.status === 429 ? Math.min(3600, Math.max(5, Number(r.headers.get('retry-after')) || 10)) : 0 };
    const json = await r.json().catch(() => null);
    const list = Array.isArray(json?.result) ? json.result : [];
    if (!list.length) return { signature: cursor };
    const hit = list.find(item => typeof item.blockTime === 'number' && item.blockTime <= toTs);
    if (hit) return { signature: hit.signature };
    cursor = list.at(-1).signature;
  }
  return { signature: cursor };
}

export const getTraceAccess = createServerFn().middleware([requireUser])
  .validator(z.object({ testTier: testTierInput })).handler(({ context, data }) => ({ pass: activeTracePass(context, data.testTier) }));

export const historyPage = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({
  address: z.string().max(44).refine(validWallet), depth: z.literal([1, 3, 5, 'unlimited']),
  before: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/).optional(),
  investigationId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), pageIndex: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
})).handler(async ({ data, context }) => {
  const investigation = await openInvestigation(context, data.investigationId);
  if (!investigation) return { accessDenied: true, error: 'This saved investigation is no longer available.' };
  if (investigation.depth !== String(data.depth) || (data.pageIndex === 0 && (data.address !== investigation.wallet || data.before))) return { error: 'Invalid investigation checkpoint. Reopen the investigation to resume.' };
  const saved = await readSavedPage(context, investigation.id, data.pageIndex);
  if (saved) {
    if (Date.parse(investigation.access_until) <= Date.now()) return { accessDenied: true, error: 'This saved investigation is no longer available.' };
    if (saved.address !== data.address || saved.before !== (data.before ?? '')) return { error: 'This investigation changed in another tab. Reopen it to resume.' };
    return { rows: saved.rows, next: saved.next, ...(saved.windowDone ? { windowDone: true } : {}) };
  }
  if (!canTraceDepth(data.depth, tiers[investigation.tier].maxDepth)) return { accessDenied: true, error: 'This trace depth is not available for the saved investigation.' };
  const { secrets } = await import('base44:runtime');
  const key = secrets.get('HELIUS_API_KEY');
  if (!key) return { error: 'Live tracing needs a Helius API key. Add it in the secure setup form, then retry.' };
  // A starting signature is the first cursor; otherwise a "To date" window
  // fast-walks to the newest signature at or before that day.
  const { fromTs, toTs } = windowTimestamps(investigation.window);
  let before = data.before ?? (data.pageIndex === 0 ? investigation.window?.startBefore || undefined : undefined);
  if (!before && data.pageIndex === 0 && toTs !== null) {
    const walked = await walkToWindow(key, data.address, toTs);
    if (walked.error) return walked;
    before = walked.signature;
  }
  const u = new URL('https://api-mainnet.helius-rpc.com/v0/addresses/' + data.address + '/transactions');
  u.searchParams.set('api-key', key);
  u.searchParams.set('limit', '100');
  u.searchParams.set('token-accounts', 'balanceChanged');
  u.searchParams.set('commitment', 'finalized');
  if (before) u.searchParams.set('before-signature', before);
  let r;
  try { r = await fetch(u, { signal: AbortSignal.timeout(25000) }); }
  catch { return { error: 'Helius did not respond. Resume to retry this page.' }; }
  if (!r.ok) return { error: r.status === 429 ? 'Helius rate limit reached. Your progress is saved for this search.' : r.status === 401 || r.status === 403 ? 'Helius denied access. Check the mainnet key and plan permissions.' : 'Helius could not return this page. Resume to retry.', wait: r.status === 429 ? Math.min(3600, Math.max(5, Number(r.headers.get('retry-after')) || 10)) : 0 };
  const raw = await r.json();
  if (!Array.isArray(raw)) return { error: 'Unexpected history response from Helius.' };
  const full = investigation.tier === 'full';
  // A memo is part of the transaction, so it is captured once when the page is
  // read and stored with the row. Traces saved before this change carry none.
  // Both SPL Memo program ids are in use on mainnet, and a memo can sit in a
  // transaction that moves no token at all.
  const MEMO_PROGRAMS = new Set(['MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo']);
  // Memo data arrives either as the text itself or as base58 bytes of the same
  // text, depending on the shape the API returns, so both are read. A memo can
  // sit in a transaction that moves no token at all.
  const memoText = value => {
    if (typeof value !== 'string' || !value) return '';
    if (/^[\x20-\x7E]{1,200}$/.test(value)) return value.trim();
    const hex = base58ToHex(value);
    if (!hex) return '';
    try {
      const bytes = Uint8Array.from(hex.match(/../g).map(pair => parseInt(pair, 16)));
      const text = new TextDecoder().decode(bytes);
      return /^[\t\n\r\x20-\x7E]{1,200}$/.test(text) ? text.trim() : '';
    } catch {
      return '';
    }
  };
  const memoOf = t => {
    const direct = memoText(t.memo);
    if (direct) return direct.slice(0, 200);
    for (const ix of instructionsOf(t)) {
      if (!MEMO_PROGRAMS.has(ix.programId) && ix.program !== 'spl-memo') continue;
      const text = memoText(ix.parsed) || memoText(ix.data);
      if (text) return text.slice(0, 200);
    }
    return null;
  };
  // The fee payer is the signer Helius reports, so a memo is the subject's own
  // statement only when the subject paid for the transaction.
  const signerOf = t => t.feePayer ?? t.transaction?.message?.accountKeys?.[0]?.pubkey ?? t.transaction?.message?.accountKeys?.[0] ?? null;
  const rows = raw.map(t => {
    const transfers = [];
    if (!t.transactionError) {
      for (const v of t.nativeTransfers || []) if (v.fromUserAccount && v.toUserAccount && Number.isSafeInteger(v.amount)) transfers.push({ a: v.fromUserAccount, b: v.toUserAccount, token: 'SOL', units: String(v.amount), decimals: 9 });
      for (const v of t.tokenTransfers || []) if (v.fromUserAccount && v.toUserAccount && v.mint && Number.isFinite(v.tokenAmount) && v.tokenAmount >= 0) transfers.push({ a: v.fromUserAccount, b: v.toUserAccount, token: v.mint, ...numeric(v.tokenAmount) });
    }
    const instructions = instructionsOf(t);
    return {
      sig: t.signature,
      time: t.timestamp,
      memo: memoOf(t),
      bySubject: (signerOf(t) ?? data.address) === data.address,
      source: t.source,
      type: t.type,
      failed: !!t.transactionError,
      bridgeCandidate: full && !t.transactionError && includesCircleProgram(instructions),
      ...(full ? { memecoinTrades: memecoinTrades(t) } : {}),
      programs: [...new Set(instructions.map(instruction => instruction.programId))],
      orders: rowOrders(t.instructions),
      ix: bridgeInstructions(instructions),
      // Balance deltas catch bridges that burn or escrow inside their own
      // instruction, where no transfer row exists.
      deltas: walletDeltas(t, data.address),
      transfers,
    };
  });
  // A "From date" window drops older rows and ends pagination at once, so the page
  // budget is never spent walking past the window.
  const kept = fromTs === null ? rows : rows.filter(row => typeof row.time !== 'number' || row.time >= fromTs);
  const oldest = rows.reduce((min, row) => (typeof row.time === 'number' && row.time < min ? row.time : min), Infinity);
  const windowDone = fromTs !== null && oldest < fromTs;
  const page = { rows: kept, next: !windowDone && raw.length ? raw.at(-1).signature : null, ...(windowDone ? { windowDone: true } : {}) };
  if (!(page.next && page.next === data.before) && !await saveInvestigationPage(context, investigation, data, page)) {
    return { accessDenied: true, error: 'This saved investigation is no longer available.' };
  }
  return page;
});