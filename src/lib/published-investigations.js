import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from '@/lib/auth-middleware';
import { openInvestigation, readInvestigationParts, readSavedPage } from '@/lib/investigation-store.server';
import { buildCsv, readPricedPage, readValueMoved, withoutBigInt } from '@/lib/value-moved.server';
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

// The frozen pages were captured under the source investigation's own settings.
// Reading them back from the source keeps an existing publication identical to
// the saved investigation it came from without republishing.
const sourceOf = async (context, sourceId) => {
  const { items: [record] } = await entities(context).Investigation.filter({ id: sourceId }, { limit: 1 });
  return record ?? null;
};

// A publication resolves to the investigation that produced it. The published
// figures are derived from those same frozen pages, so a viewer reads what the
// owner reads and never the owner's account records.
const publishedSource = async (context, publicationId) => {
  const { items: [record] } = await store(context).filter({ id: publicationId }, { limit: 1 });
  if (!record) return null;
  const source = await sourceOf(context, record.source_id);
  return source ? { record, source } : null;
};

const sourceSettings = source => ({
  name: source?.name ?? '',
  page_budget: source?.page_budget ?? 0,
  window: source && (source.window_from || source.window_to || source.start_before)
    ? { from: source.window_from ?? '', to: source.window_to ?? '', startBefore: source.start_before ?? '' }
    : null,
});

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
    // The saved investigation's own name travels with every publication, so a
    // published investigation is titled what its owner titled it rather than by
    // its wallet address alone.
    const sources = [...new Set(page.items.map(item => item.source_id))];
    const saved = sources.length ? await entities(context).Investigation.filter({ id: { $in: sources } }, { limit: sources.length }) : { items: [] };
    const names = new Map(saved.items.map(item => [item.id, item.name ?? '']));
    const mine = new Set(saved.items.filter(item => item.owner_id === context.user.id).map(item => item.id));
    return { items: page.items.map(item => ({ ...fields(item), name: names.get(item.source_id) ?? '', canApplyProfile: !item.published_avatar && mine.has(item.source_id) })), has_more: page.has_more, next_cursor: page.next_cursor };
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
      investigation: { ...fields(record), ...sourceSettings(await sourceOf(context, record.source_id)) },
      page: { has_more: page.has_more, next_cursor: page.next_cursor, items: page.items.map(({ page_index, address, before, batch, part, parts, content, created_date }) => ({ page_index, address, before, batch, part, parts, content, created_date })) },
    };
  });

// The priced run of the published pages, read-only. Same engine, same rows: a
// viewer sees the value figures, charts and network sizing the owner sees.
export const readPublishedValue = createServerFn().middleware([requireUser])
  .validator(z.object({ id }))
  .handler(async ({ context, data }) => {
    const found = await publishedSource(context, data.id);
    if (!found) return null;
    return withoutBigInt(await readValueMoved(context.getBase44(), found.source.id, found.source.owner_id));
  });

export const listPublishedPriced = createServerFn().middleware([requireUser])
  .validator(z.object({
    id,
    cursor: z.string().max(2048).optional(),
    confidence: z.enum(['all', 'exact', 'nearest', 'unpriced']).optional(),
    sort: z.enum(['value', 'time', 'token']).optional(),
    token: z.string().max(64).optional(),
    minUsd: z.number().min(0).max(1e12).optional(),
    direction: z.enum(['all', 'in', 'out']).optional(),
    hideChurn: z.boolean().optional(),
    addresses: z.array(z.string().max(120)).max(80).optional(),
  }))
  .handler(async ({ context, data }) => {
    const found = await publishedSource(context, data.id);
    if (!found) return { items: [], next_cursor: null, has_more: false, tokens: [], total: 0 };
    const { id: publicationId, ...filters } = data;
    return readPricedPage(context.getBase44(), { ...filters, investigationId: found.source.id, ownerId: found.source.owner_id });
  });

export const exportPublishedPricedCsv = createServerFn().middleware([requireUser])
  .validator(z.object({ id }))
  .handler(async ({ context, data }) => {
    const found = await publishedSource(context, data.id);
    return found ? buildCsv(context.getBase44(), found.source.id, found.source.owner_id) : { csv: '', count: 0 };
  });