import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { openInvestigation, readInvestigationParts, readSavedPage } from '@/lib/investigation-store.server';
import { cyberAvatars } from '@/lib/cyber-avatars';
import { validInvestigatorAlias } from '@/lib/investigator-alias';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const cursor = z.string().max(2048).optional();
const entities = context => context.getBase44().asServiceRole.entities;
const store = context => entities(context).PublishedInvestigation;

function publishedIdentity(user) {
  const alias = typeof user.investigator_alias === 'string' ? user.investigator_alias.trim() : '';
  return {
    published_alias: validInvestigatorAlias(alias) ? alias : '',
    published_avatar: cyberAvatars.some(item => item.id === user.cyber_avatar) ? user.cyber_avatar : '',
  };
}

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
    const identity = publishedIdentity(context.user);
    const published = existing
      ? existing.published_alias === identity.published_alias && existing.published_avatar === identity.published_avatar
        ? existing : await entity.update(existing.id, identity)
      : await entity.create({ ...key, ...identity, wallet: saved.wallet, tier: saved.tier, depth: saved.depth });
    return { id: published.id, created: !existing };
  });

export const listPublishedInvestigations = createServerFn().middleware([requireUser])
  .validator(z.object({ cursor }))
  .handler(async ({ context, data }) => {
    const page = await store(context).list({ sort: '-created_date', limit: 20, cursor: data.cursor });
    const sources = [...new Set(page.items.filter(item => !item.published_avatar).map(item => item.source_id))];
    const owned = sources.length ? await entities(context).Investigation.filter({ id: { $in: sources }, owner_id: context.user.id }, { limit: sources.length }) : { items: [] };
    const mine = new Set(owned.items.map(item => item.id));
    return { items: page.items.map(item => ({ ...fields(item), canApplyProfile: !item.published_avatar && mine.has(item.source_id) })), has_more: page.has_more, next_cursor: page.next_cursor };
  });

export const applyPublishedProfile = createServerFn({ method: 'POST' }).middleware([requireUser])
  .validator(z.object({ id }))
  .handler(async ({ context, data }) => {
    const publications = store(context);
    const { items: [record] } = await publications.filter({ id: data.id }, { limit: 1 });
    if (!record) return { error: 'This publication is unavailable.' };
    const { items: [owned] } = await entities(context).Investigation.filter({ id: record.source_id, owner_id: context.user.id }, { limit: 1 });
    if (!owned) return { error: 'This publication is unavailable.' };
    const identity = publishedIdentity(context.user);
    if (!identity.published_avatar) return { error: 'Choose and save a robot avatar first.' };
    await publications.update(record.id, identity);
    return { id: record.id };
  });

export const readPublishedInvestigation = createServerFn().middleware([requireUser])
  .validator(z.object({ id, cursor }))
  .handler(async ({ context, data }) => {
    const { items: [record] } = await store(context).filter({ id: data.id }, { limit: 1 });
    if (!record) return null;
    const page = await readInvestigationParts(context, record.source_id, data.cursor, record.page_count, 60);
    return {
      investigation: fields(record),
      page: { has_more: page.has_more, next_cursor: page.next_cursor, items: page.items.map(({ page_index, address, before, batch, part, parts, content, created_date }) => ({ page_index, address, before, batch, part, parts, content, created_date })) },
    };
  });