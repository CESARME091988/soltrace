import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';

const page = result => (Array.isArray(result) ? result : result?.items ?? []);
const roles = ['funder', 'subject', 'intermediary', 'bridge', 'exit', 'deposit', 'unknown'];
const chains = ['solana', 'ethereum', 'base', 'arbitrum', 'polygon', 'bnb', 'bitcoin', 'tron', 'other'];
const id = z.string().min(1).max(64);

const note = z.object({
  target: z.string().min(1).max(140),
  target_type: z.enum(['node', 'transaction']),
  body: z.string().min(1).max(1200),
  created_at: z.string().max(40).optional(),
});

export const getCaseData = createServerFn().middleware([requireUser])
  .validator(z.object({ investigationId: id }))
  .handler(async ({ context, data }) => {
    const base44 = context.getBase44();
    const [files, events] = await Promise.all([
      base44.entities.CaseFile.filter({ investigation_id: data.investigationId }, { limit: 1 }),
      base44.entities.CaseEvent.filter({ investigation_id: data.investigationId }, { sort: 'at', limit: 200 }),
    ]);
    return { file: page(files)[0] ?? null, events: page(events) };
  });

export const saveCaseFile = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({
    id: id.optional(),
    investigationId: id,
    wallet: z.string().min(1).max(64),
    summary: z.string().max(4000).optional(),
    pins: z.array(z.object({
      address: z.string().min(1).max(120),
      role: z.enum(roles),
      note: z.string().max(600).optional(),
    })).max(100).optional(),
    notes: z.array(note).max(200).optional(),
  }))
  .handler(async ({ context, data }) => {
    const payload = {
      investigation_id: data.investigationId,
      wallet: data.wallet,
      summary: data.summary ?? '',
      pins: data.pins ?? [],
      notes: data.notes ?? [],
    };
    const entity = context.getBase44().entities.CaseFile;
    if (data.id) return entity.update(data.id, payload);
    const existing = page(await entity.filter({ investigation_id: data.investigationId }, { limit: 1 }))[0];
    return existing ? entity.update(existing.id, payload) : entity.create(payload);
  });

export const addCaseEvent = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({
    investigationId: id,
    chain: z.enum(chains),
    at: z.string().min(10).max(40),
    amount_usd: z.number().nonnegative().max(1e15).optional(),
    token: z.string().max(24).optional(),
    address: z.string().max(120).optional(),
    note: z.string().min(1).max(600),
  }))
  .handler(async ({ context, data }) => {
    const record = await context.getBase44().entities.CaseEvent.create({
      investigation_id: data.investigationId,
      chain: data.chain,
      at: new Date(data.at).toISOString(),
      note: data.note,
      ...(data.amount_usd == null ? {} : { amount_usd: data.amount_usd }),
      ...(data.token ? { token: data.token } : {}),
      ...(data.address ? { address: data.address } : {}),
    });
    return { id: record.id };
  });

export const deleteCaseEvent = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ id }))
  .handler(async ({ context, data }) => {
    await context.getBase44().entities.CaseEvent.delete(data.id);
    return { ok: true };
  });