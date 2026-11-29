import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { canTraceDepth, validWallet, numeric } from '@/lib/trace-model';
import { requireUser } from '@/lib/auth-middleware';
import { activeTracePass } from '@/lib/trace-pass.server';
import { claimFreePage, releaseFreePage, freePreviewStatus } from '@/lib/free-preview.server';
import { tiers } from '@/lib/solana-tiers';
import { includesCircleProgram } from '@/lib/trace-cctp.server';
import { memecoinTrades } from '@/lib/trace-memecoin.server';
import { openInvestigation, readSavedPage, saveInvestigationPage } from '@/lib/investigation-store.server';

export const getTracePass = createServerFn().middleware([requireUser]).handler(({ context }) => activeTracePass(context));

const testTierInput = z.enum(['snapshot', 'deep', 'full']).optional();

export const getTraceAccess = createServerFn().middleware([requireUser])
  .validator(z.object({ testTier: testTierInput })).handler(async ({ context, data }) => {
  const pass = await activeTracePass(context, data.testTier);
  return { pass, preview: pass ? null : await freePreviewStatus(context) };
});

export const historyPage = createServerFn({ method: 'POST' }).middleware([requireUser]).validator(z.object({
  address: z.string().max(44).refine(validWallet), depth: z.literal([1, 3, 5, 'unlimited']), testTier: testTierInput,
  before: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/).optional(),
  investigationId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).optional(), pageIndex: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
})).handler(async ({ data, context }) => {
  const investigation = data.investigationId ? await openInvestigation(context, data.investigationId) : null;
  if (data.investigationId && !investigation) return { accessDenied: true, error: 'This saved investigation is no longer available.' };
  if (investigation) {
    if (data.pageIndex === undefined || investigation.depth !== String(data.depth) || (data.pageIndex === 0 && (data.address !== investigation.wallet || data.before))) return { error: 'Invalid investigation checkpoint. Reopen the investigation to resume.' };
    const saved = await readSavedPage(context, investigation.id, data.pageIndex);
    if (saved) {
      if (Date.parse(investigation.access_until) <= Date.now()) return { accessDenied: true, error: 'This saved investigation is no longer available.' };
      if (saved.address !== data.address || saved.before !== (data.before ?? '')) return { error: 'This investigation changed in another tab. Reopen it to resume.' };
      return { rows: saved.rows, next: saved.next };
    }
  }
  const pass = investigation ?? await activeTracePass(context, data.testTier);
  let preview = null;
  let usageId = null;
  if (pass) {
    if (!canTraceDepth(data.depth, tiers[pass.tier].maxDepth)) return { accessDenied: true, error: 'This trace depth requires a higher tier.' };
  } else {
    if (!canTraceDepth(data.depth, 1)) return { accessDenied: true, error: 'The free preview traces one wallet. Upgrade for deeper traces.' };
    const claim = await claimFreePage(context, data.address);
    if (claim.denied) return { accessDenied: true, error: claim.denied, preview: claim.preview };
    preview = claim.preview;
    usageId = claim.usageId;
  }
  const refund = async payload => {
    await releaseFreePage(context, usageId);
    return payload;
  };
  const { secrets } = await import('base44:runtime');
  const key = secrets.get('HELIUS_API_KEY');
  if (!key) return refund({ error: 'Live tracing needs a Helius API key. Add it in the secure setup form, then retry.' });
  const u = new URL('https://api-mainnet.helius-rpc.com/v0/addresses/' + data.address + '/transactions');
  u.searchParams.set('api-key', key);
  u.searchParams.set('limit', '100');
  u.searchParams.set('token-accounts', 'balanceChanged');
  u.searchParams.set('commitment', 'finalized');
  if (data.before) u.searchParams.set('before-signature', data.before);
  let r;
  try { r = await fetch(u, { signal: AbortSignal.timeout(25000) }); }
  catch { return refund({ error: 'Helius did not respond. Resume to retry this page.' }); }
  if (!r.ok) return refund({ error: r.status === 429 ? 'Helius rate limit reached. Your progress is saved for this search.' : r.status === 401 || r.status === 403 ? 'Helius denied access. Check the mainnet key and plan permissions.' : 'Helius could not return this page. Resume to retry.', wait: r.status === 429 ? Math.min(3600, Math.max(5, Number(r.headers.get('retry-after')) || 10)) : 0 });
  const raw = await r.json();
  if (!Array.isArray(raw)) return refund({ error: 'Unexpected history response from Helius.' });
  const full = pass?.tier === 'full';
  const rows = raw.map(t => {
    const transfers = [];
    if (!t.transactionError) {
      for (const v of t.nativeTransfers || []) if (v.fromUserAccount && v.toUserAccount && Number.isSafeInteger(v.amount)) transfers.push({ a: v.fromUserAccount, b: v.toUserAccount, token: 'SOL', units: String(v.amount), decimals: 9 });
      for (const v of t.tokenTransfers || []) if (v.fromUserAccount && v.toUserAccount && v.mint && Number.isFinite(v.tokenAmount) && v.tokenAmount >= 0) transfers.push({ a: v.fromUserAccount, b: v.toUserAccount, token: v.mint, ...numeric(v.tokenAmount) });
    }
    return {
      sig: t.signature,
      time: t.timestamp,
      source: t.source,
      type: t.type,
      failed: !!t.transactionError,
      bridgeCandidate: full && !t.transactionError && includesCircleProgram(t.instructions),
      ...(full ? { memecoinTrades: memecoinTrades(t) } : {}),
      programs: [...new Set((t.instructions || []).map(i => i.programId).filter(Boolean))],
      transfers,
    };
  });
  const page = { rows, next: raw.length ? raw.at(-1).signature : null };
  if (investigation && !(page.next && page.next === data.before) && !await saveInvestigationPage(context, investigation, data, page)) {
    return { accessDenied: true, error: 'This saved investigation is no longer available.' };
  }
  return { ...page, preview };
});