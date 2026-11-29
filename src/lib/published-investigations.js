import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { openInvestigation, readInvestigationParts, readSavedPage } from '@/lib/investigation-store.server';
import { cyberAvatars } from '@/lib/cyber-avatars';
import { validInvestigatorAlias } from '@/lib/investigator-alias';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const cursor = z.string().max(2048).optional();
const store = context => context.getBase44().asServiceRole.entities.PublishedInvestigation;
const fields = ({ id, wallet, tier, depth, page_count, created_date, published_alias, published_avatar }) => ({ id, wallet, tier, depth, page_count, created_date, published_alias, published_avatar });

export const publishInvestigation = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ id, pages: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER) }))
  .handler(async ({ context, data }) => {
    const saved = await openInvestigation(context, data.id);
    if (!saved || !await readSavedPage(context, saved.id, data.pages - 1)) {
      return { error: 'The saved report is unavailable or hasn’t finished saving. Reopen it and try again.' };
    }
    const key = { source_id: saved.id, page_count: data.pages };
    const entity = store(context);
    const { items: [existing] } = await entity.filter(key, { limit: 1 });
    const alias = typeof context.user.investigator_alias === 'string' ? context.user.investigator_alias.trim() : '';
    const identity = {
      published_alias: validInvestigatorAlias(alias) ? alias : '',
      published_avatar: cyberAvatars.some(item => item.id === context.user.cyber_avatar) ? context.user.cyber_avatar : '',
    };
    const published = existing
      ? existing.published_alias === identity.published_alias && existing.published_avatar === identity.published_avatar
        ? existing : await entity.update(existing.id, identity)
      : await entity.create({ ...key, ...identity, wallet: saved.wallet, tier: saved.tier, depth: saved.depth });
    return { id: published.id };
  });

export const listPublishedInvestigations = createServerFn().middleware([requireUser])
  .validator(z.object({ cursor }))
  .handler(async ({ context, data }) => {
    const page = await store(context).list({ sort: '-created_date', limit: 20, cursor: data.cursor });
    return { items: page.items.map(fields), has_more: page.has_more, next_cursor: page.next_cursor };
  });

export const readPublishedInvestigation = createServerFn().middleware([requireUser])
  .validator(z.object({ id, cursor }))
  .handler(async ({ context, data }) => {
    const { items: [record] } = await store(context).filter({ id: data.id }, { limit: 1 });
    if (!record) return null;
    const page = await readInvestigationParts(context, record.source_id, data.cursor, record.page_count);
    return {
      investigation: fields(record),
      page: { has_more: page.has_more, next_cursor: page.next_cursor, items: page.items.map(({ page_index, address, before, batch, part, parts, content, created_date }) => ({ page_index, address, before, batch, part, parts, content, created_date })) },
    };
  });