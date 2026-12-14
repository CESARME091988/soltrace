import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { readMoneyFlow, readWalletTransfers } from '@/lib/value-moved.server';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

// Owner only: the engine resolves the investigation by owner before reading rows.
export const getMoneyFlow = createServerFn().middleware([requireUser])
  .validator(z.object({ investigationId: id, includeChurn: z.boolean().optional() }))
  .handler(({ context, data }) => readMoneyFlow(context.getBase44(), data.investigationId, context.user.id, !!data.includeChurn));

export const getWalletTransfers = createServerFn().middleware([requireUser])
  .validator(z.object({ investigationId: id, address: z.string().max(120) }))
  .handler(({ context, data }) => readWalletTransfers(context.getBase44(), data.investigationId, context.user.id, data.address));