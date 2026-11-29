import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { freePreviewHistory } from '@/lib/free-preview.server';
import { activeTracePass } from '@/lib/trace-pass.server';
import { createInvestigation, listInvestigations, openInvestigation, readInvestigationParts } from '@/lib/investigation-store.server';
import { tiers } from '@/lib/solana-tiers';
import { canTraceDepth, validWallet } from '@/lib/trace-model';

const cursor = z.string().max(2048).optional();
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export const startInvestigation = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ wallet: z.string().max(44).refine(validWallet), depth: z.literal([1, 3, 5, 'unlimited']), testTier: z.enum(['snapshot', 'deep', 'full']).optional() }))
  .handler(async ({ context, data }) => {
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