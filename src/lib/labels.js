import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { labelCategories } from '@/lib/entity-labels';

const page = result => (Array.isArray(result) ? result : result?.items ?? []);
const categories = Object.keys(labelCategories);
const chains = ['solana', 'ethereum', 'bitcoin', 'tron', 'xrp', 'other'];

// The curated table is readable by everyone; private labels come back only for
// the signed-in owner because their read rule is scoped to the creator.
export const getLabelBook = createServerFn().middleware([requireUser]).handler(async ({ context }) => {
  const base44 = context.getBase44();
  const [entities, privateLabels] = await Promise.all([
    base44.entities.EntityLabel.list({ limit: 500 }),
    base44.entities.PrivateLabel.filter({ created_by_id: context.user.id }, { limit: 500 }),
  ]);
  return { entities: page(entities), private: page(privateLabels) };
});

export const addPrivateLabel = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({
    address: z.string().min(32).max(60),
    entity: z.string().min(1).max(60),
    category: z.enum(categories),
    chain: z.enum(chains).optional(),
    investigation_id: z.string().max(64).optional(),
  }))
  .handler(async ({ context, data }) => {
    const record = await context.getBase44().entities.PrivateLabel.create({
      address: data.address,
      entity: data.entity,
      category: data.category,
      chain: data.chain ?? 'solana',
      source: 'User label',
      ...(data.investigation_id ? { investigation_id: data.investigation_id } : {}),
    });
    return { id: record.id };
  });

export const deletePrivateLabel = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(async ({ context, data }) => {
    await context.getBase44().entities.PrivateLabel.delete(data.id);
    return { ok: true };
  });