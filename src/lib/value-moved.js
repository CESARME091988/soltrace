import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { buildCsv, keepValueMoved, readPricedPage, readValueMoved, resolveMintSymbols, runPricing, withoutBigInt } from '@/lib/value-moved.server';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

// Owner only: the engine resolves the investigation by owner before reading a
// single page or spending a price call.
export const priceInvestigation = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ investigationId: id, runId: z.string().max(64).optional() }))
  .handler(({ context, data }) => runPricing(context.getBase44(), { ...data, ownerId: context.user.id }));

export const getValueMoved = createServerFn().middleware([requireUser])
  .validator(z.object({ investigationId: id }))
  .handler(async ({ context, data }) => withoutBigInt(await readValueMoved(context.getBase44(), data.investigationId, context.user.id)));

// Mint symbols for the handoff brief's token contract line.
export const getTokenSymbols = createServerFn().middleware([requireUser])
  .validator(z.object({ mints: z.array(z.string().max(64)).max(5) }))
  .handler(({ context, data }) => resolveMintSymbols(context.getBase44(), data.mints));

export const listPricedTransfers = createServerFn().middleware([requireUser])
  .validator(z.object({
    investigationId: id,
    cursor: z.string().max(2048).optional(),
    confidence: z.enum(['all', 'exact', 'nearest', 'unpriced']).optional(),
    sort: z.enum(['value', 'time', 'token']).optional(),
    token: z.string().max(64).optional(),
    minUsd: z.number().min(0).max(1e12).optional(),
    direction: z.enum(['all', 'in', 'out']).optional(),
    hideChurn: z.boolean().optional(),
    addresses: z.array(z.string().max(120)).max(80).optional(),
  }))
  .handler(({ context, data }) => readPricedPage(context.getBase44(), { ...data, ownerId: context.user.id }));

export const exportValueMovedCsv = createServerFn().middleware([requireUser])
  .validator(z.object({ investigationId: id }))
  .handler(({ context, data }) => buildCsv(context.getBase44(), data.investigationId, context.user.id));

// Accept the stored figures for the trace as it stands, so the offer to
// re-price does not return until the trace grows again.
export const keepPricing = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ investigationId: id }))
  .handler(({ context, data }) => keepValueMoved(context.getBase44(), data.investigationId, context.user.id));