import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { freePreviewHistory } from '@/lib/free-preview.server';
import { activeTracePass } from '@/lib/trace-pass.server';
import { createInvestigation, listInvestigations, openInvestigation, readInvestigationParts, updateInvestigationProgress } from '@/lib/investigation-store.server';
import { tiers } from '@/lib/solana-tiers';
import { canTraceDepth, validWallet } from '@/lib/trace-model';

const cursor = z.string().max(2048).optional();
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const startInvestigation = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({
    wallet: z.string().max(44).refine(validWallet),
    name: z.string().trim().max(60).optional(),
    depth: z.literal([1, 2, 3, 5, 'unlimited']),
    budget: z.union([z.literal(25), z.literal(100), z.literal(200), z.literal(500), z.literal(0)]).optional(),
    notify: z.boolean().optional(),
    testTier: z.enum(['snapshot', 'deep', 'full']).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    startBefore: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/).optional(),
  }))
  .handler(async ({ context, data }) => {
    if (data.from && data.to && data.from > data.to) return null;
    const pass = await activeTracePass(context, data.testTier);
    if (!pass || !canTraceDepth(data.depth, tiers[pass.tier].maxDepth)) return null;
    const accessUntil = pass.ownerTest ? new Date(Date.now() + tiers[pass.tier].hours * 3600000).toISOString() : pass.until;
    if (Date.parse(accessUntil) <= Date.now()) return null;
    return createInvestigation(context, data, pass, accessUntil);
  });

export const getInvestigationList = createServerFn().middleware([requireUser])
  .validator(z.object({ cursor, tier: z.enum(['free', 'snapshot', 'deep', 'full']).optional() }))
  .handler(async ({ context, data: { cursor, tier } }) => {
    const [page, free] = await Promise.all([
      tier === 'free' ? { items: [], has_more: false } : listInvestigations(context, cursor, tier),
      !cursor && (!tier || tier === 'free') ? freePreviewHistory(context) : null,
    ]);
    return { ...page, free };
  });

export const getInvestigation = createServerFn().middleware([requireUser])
  .validator(z.object({ id, cursor }))
  .handler(async ({ context, data }) => {
    const investigation = await openInvestigation(context, data.id);
    if (!investigation) return null;
    const page = await readInvestigationParts(context, investigation.id, data.cursor);
    return Date.parse(investigation.access_until) > Date.now() ? { investigation, page } : null;
  });

// Background-job state: written when a run starts, pauses, stops or completes so a
// closed tab never loses its place and the finish email has one place to fire.
export const recordTraceProgress = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ id, pages: z.number().int().min(0).max(100000), status: z.enum(['running', 'paused', 'stopped', 'complete']) }))
  .handler(async ({ context, data }) => {
    const investigation = await updateInvestigationProgress(context, data.id, data.pages, data.status);
    if (!investigation) return { ok: false };
    if (data.status === 'complete' && investigation.notify_email && context.user.email) {
      const short = `${investigation.wallet.slice(0, 5)}…${investigation.wallet.slice(-5)}`;
      await context.getBase44().asServiceRole.integrations.Core.SendEmail({
        to: context.user.email,
        subject: `SolTrace trace complete — ${investigation.name || short}`,
        body: `Your background trace of ${investigation.wallet} finished with ${data.pages} pages saved.\n\nReopen it: https://sol-trace.app/trace/${investigation.id}\n\nObservation, not attribution. On-chain data only; no wallet or person is accused.`,
        category: 'transactional',
      }).catch(() => null);
    }
    return { ok: true };
  });