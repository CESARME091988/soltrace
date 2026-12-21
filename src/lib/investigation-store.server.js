import { decodeInvestigationPages } from '@/lib/investigation-journal';

const store = context => context.getBase44().asServiceRole.entities;
const ownerScope = context => ({ owner_id: context.user.id, access_until: { $gt: new Date().toISOString() } });
const details = ({ id, name, wallet, tier, depth, access_until, created_date, page_budget, pages_done, status, notify_email, window_from, window_to, start_before }) => ({
  id, name: name ?? '', wallet, tier, depth, access_until, created_date, page_budget: page_budget ?? 200, pages_done: pages_done ?? 0, status: status ?? 'running', notify_email: !!notify_email,
  window: window_from || window_to || start_before ? { from: window_from ?? '', to: window_to ?? '', startBefore: start_before ?? '' } : null,
});

export async function createInvestigation(context, { name, wallet, depth, budget, notify, from, to, startBefore }, pass, accessUntil) {
  const record = await store(context).Investigation.create({
    owner_id: context.user.id, ...(name ? { name } : {}), wallet, depth: String(depth), tier: pass.tier, access_until: accessUntil,
    page_budget: budget ?? 200, pages_done: 0, status: 'running', notify_email: !!notify,
    ...(from ? { window_from: from } : {}), ...(to ? { window_to: to } : {}), ...(startBefore ? { start_before: startBefore } : {}),
  });
  return details(record);
}

// Background-job progress: the page count and status survive a closed tab, so a
// reopened investigation resumes from the last saved page.
export async function updateInvestigationProgress(context, id, pages, status) {
  const { items: [record] } = await store(context).Investigation.filter({ id, owner_id: context.user.id }, { limit: 1 });
  if (!record) return null;
  const patch = { ...(pages == null ? {} : { pages_done: pages }), ...(status ? { status } : {}) };
  if (Object.keys(patch).length) await store(context).Investigation.update(id, patch);
  return { ...details(record), ...patch };
}

export async function listInvestigations(context, cursor, tier) {
  const query = { ...ownerScope(context), ...(tier ? { tier } : {}) };
  let page;
  try {
    page = await store(context).Investigation.filter(query, { sort: '-created_date', limit: 20, cursor });
  } catch (error) {
    // A page marker belongs to the exact query that issued it. If the filter
    // changed between pages the marker is refused, so the list starts again from
    // the first page instead of failing for the reader.
    if (!cursor || !/cursor/i.test(String(error?.message ?? ''))) throw error;
    page = await store(context).Investigation.filter(query, { sort: '-created_date', limit: 20 });
  }
  return { ...page, items: page.items.map(details) };
}

export async function openInvestigation(context, id) {
  const { items: [record] } = await store(context).Investigation.filter({ id, ...ownerScope(context) }, { limit: 1 });
  return record ? details(record) : null;
}

// `limit` counts stored chunk records, not pages: a published report is read in
// bigger batches so a long trace needs far fewer round trips.
export function readInvestigationParts(context, id, cursor, pageCount, limit = 10) {
  const query = { investigation_id: id, ...(pageCount === undefined ? {} : { page_index: { $lt: pageCount } }) };
  return store(context).InvestigationPage.filter(query, { sort: 'page_index', limit, cursor });
}

export async function readSavedPage(context, id, index) {
  const page = await store(context).InvestigationPage.filter({ investigation_id: id, page_index: index }, { limit: 50 });
  return decodeInvestigationPages(page.items)[0] ?? null;
}

export async function saveInvestigationPage(context, investigation, input, page) {
  if (Date.parse(investigation.access_until) <= Date.now()) return false;
  // Bounded JSON fragments preserve transfers without exceeding entity field or record limits.
  const json = JSON.stringify(page);
  const batch = crypto.randomUUID();
  const parts = Math.ceil(json.length / 96000);
  const records = Array.from({ length: parts }, (_, part) => {
    const segment = json.slice(part * 96000, (part + 1) * 96000);
    const content = Array.from({ length: Math.ceil(segment.length / 12000) }, (_, i) => segment.slice(i * 12000, (i + 1) * 12000));
    return { investigation_id: investigation.id, page_index: input.pageIndex, address: input.address, before: input.before ?? '', batch, part, parts, content };
  });
  const entity = store(context).InvestigationPage;
  if (records.length === 1) await entity.create(records[0]);
  else await entity.bulkCreate(records);
  return true;
}