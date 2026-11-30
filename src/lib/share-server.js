import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { activeTracePass } from '@/lib/trace-pass.server';
import { caseShare, caseRows } from '@/lib/share-case';
import { caseShareId, reportKey, shareId, sharePayload, sharePlatform, traceShareId } from '@/lib/share-schema';

const store = context => context.getBase44().asServiceRole.entities;
async function find(context, id) {
  const { items } = await store(context).SharedReport.filter({ share_id: id }, { limit: 1 });
  return items[0];
}
export const loadSharedReport = createServerFn().validator(shareId).handler(async ({ data, context }) => {
  if (caseShareId.test(data)) return null;
  return (await find(context, data))?.payload ?? null;
});
export const hasSharedReport = createServerFn().validator(shareId).handler(async ({ data, context }) =>
  traceShareId.test(data) && !!await find(context, data));
export const getShareCount = createServerFn().validator(shareId).handler(({ data, context }) =>
  store(context).ReportShareEvent.count({ trace_id: data }));

export const popularSharedReports = createServerFn().handler(async ({ context }) => {
  const entities = store(context);
  const { rows } = await entities.ReportShareEvent.aggregate({ groupBy: 'trace_id', sort: '-count', limit: 5 });
  const ids = rows.map(row => row.trace_id).filter(id => /^[a-f0-9]{32}$/.test(id));
  const { items } = ids.length ? await entities.SharedReport.filter({ share_id: { $in: ids } }, { limit: 10 }) : { items: [] };
  return rows.flatMap(({ trace_id: id, count }) => {
    if (caseShareId.test(id)) return [{ id, count, label: id === 'case-001' ? 'Binance hot wallet case file' : `Binance case node ${Number(id.split('-').at(-1)) + 1}` }];
    const report = items.find(item => item.share_id === id)?.payload;
    return report ? [{ id, count, label: `${report.title} · ${report.wallet.slice(0, 5)}…${report.wallet.slice(-5)}` }] : [];
  });
});

export const listInvestigationShares = createServerFn().middleware([requireUser])
  .validator(z.object({ cursor: z.string().max(3000).optional() }))
  .handler(async ({ data, context }) => {
    const page = await context.getBase44().entities.InvestigationShare.filter({ owner_id: context.user.id }, { sort: '-created_date', limit: 20, cursor: data.cursor });
    return { has_more: page.has_more, next_cursor: page.next_cursor, items: page.items.map(({ share_id, wallet, created_date }) => ({ share_id, wallet, created_date })) };
  });

export const publishSharedReport = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ id: shareId, report: sharePayload }))
  .handler(async ({ data: { id, report }, context }) => {
    const pass = await activeTracePass(context);
    if (!pass || (pass.tier === 'snapshot' && (report.graph || report.steps.length)) || (pass.tier !== 'full' && report.narrative.length)) {
      throw new Error('An active pass for this sharing format is required.');
    }
    if (id !== await reportKey(report)) throw new Error('Report preview changed. Open sharing again.');
    const entities = store(context);
    const reportCreated = !await find(context, id);
    if (reportCreated) await entities.SharedReport.create({ share_id: id, payload: report });
    if (report.title === 'Solana wallet trace') {
      const key = { owner_id: context.user.id, share_id: id };
      const { items } = await entities.InvestigationShare.filter(key, { limit: 1 });
      if (!items.length) await entities.InvestigationShare.create({ ...key, wallet: report.wallet });
      return { id, created: !items.length };
    }
    return { id, created: reportCreated };
  });

export const publishCaseShare = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ id: z.string().length(32).regex(traceShareId), tier: z.enum(['deep', 'full']), node: z.number().int().min(0).max(caseRows.length - 1).nullable() }))
  .handler(async ({ data: { id, tier, node }, context }) => {
    const pass = await activeTracePass(context);
    if (pass?.tier !== 'full' && !(pass?.tier === 'deep' && tier === 'deep')) throw new Error('An active pass for this sharing format is required.');
    const report = caseShare(tier, node);
    if (id !== await reportKey(report)) throw new Error('Report preview changed. Open sharing again.');
    if (!await find(context, id)) await store(context).SharedReport.create({ share_id: id, payload: { ...report, caseNode: node } });
    return id;
  });

export const recordReportShare = createServerFn({ method: 'POST' })
  .validator(z.object({ id: shareId, platform: sharePlatform }))
  .handler(async ({ data: { id, platform }, context }) => {
    const special = platform === 'png' || platform === 'thread';
    if (!caseShareId.test(id) || special) {
      const user = await context.getBase44().auth.me();
      if (special && (await activeTracePass({ ...context, user }))?.tier !== 'full') throw new Error('Full Investigation is required.');
      if (!caseShareId.test(id) && !await find(context, id)) throw new Error('Shared report not found.');
    }
    await store(context).ReportShareEvent.create({ trace_id: id, platform, shared_at: new Date().toISOString() });
    return null;
  });