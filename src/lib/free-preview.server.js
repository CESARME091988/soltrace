// Free preview allowance: one Solana wallet trace per account, at most PAGES
// transaction-history pages ever. The allowance is claimed one page at a time
// on the server, so a refresh, a retry or a different wallet cannot reset it.
export const FREE_PREVIEW_PAGES = 25;

const usage = context => context.getBase44().asServiceRole.entities.FreePreviewUsage;

const short = wallet => (wallet.length > 12 ? `${wallet.slice(0, 6)}…${wallet.slice(-6)}` : wallet);

function shape(record) {
  const pagesUsed = Math.min(record.pages_used ?? 0, FREE_PREVIEW_PAGES);
  return {
    pages: FREE_PREVIEW_PAGES,
    started: true,
    wallet: record.wallet ?? null,
    pagesUsed,
    remaining: FREE_PREVIEW_PAGES - pagesUsed,
    exhausted: pagesUsed >= FREE_PREVIEW_PAGES,
  };
}

const unused = {
  pages: FREE_PREVIEW_PAGES,
  started: false,
  wallet: null,
  pagesUsed: 0,
  remaining: FREE_PREVIEW_PAGES,
  exhausted: false,
};

// The account's allowance record is the oldest one it owns, so a duplicate
// created by a concurrent first request can never hand out a fresh budget.
async function allowance(context) {
  const { items: [record] } = await usage(context).filter(
    { owner_id: context.user.id },
    { sort: 'created_date', limit: 1 },
  );
  return record ?? null;
}

export async function freePreviewHistory(context) {
  const record = await allowance(context);
  return record?.pages_used > 0 ? { id: record.id, tier: 'free', wallet: record.wallet, depth: '1', created_date: record.started_at } : null;
}

export async function freePreviewStatus(context) {
  const record = await allowance(context);
  return record ? shape(record) : unused;
}

export async function claimFreePage(context, wallet) {
  const db = usage(context);
  let record = await allowance(context);
  if (!record) {
    await db.create({
      owner_id: context.user.id,
      wallet,
      pages_used: 0,
      status: 'in_progress',
      started_at: new Date().toISOString(),
    });
    record = await allowance(context);
  }
  if (!record) return { denied: 'The free preview could not be started. Try again.' };
  if (record.wallet && record.wallet !== wallet) {
    return {
      denied: `Your free preview is tied to ${short(record.wallet)}. Upgrade to trace another wallet.`,
      preview: shape(record),
    };
  }
  if ((record.pages_used ?? 0) >= FREE_PREVIEW_PAGES) {
    return { denied: 'Your free preview has used all its pages. Upgrade to keep tracing.', preview: shape(record) };
  }
  await db.updateMany({ id: record.id, pages_used: { $lt: FREE_PREVIEW_PAGES } }, { $inc: { pages_used: 1 } });
  const fresh = await db.get(record.id);
  const pagesUsed = fresh.pages_used ?? 0;
  // A concurrent request may have taken the last page: never serve above the cap.
  if (pagesUsed > FREE_PREVIEW_PAGES) {
    return { denied: 'Your free preview has used all its pages. Upgrade to keep tracing.', preview: shape(fresh) };
  }
  if (pagesUsed >= FREE_PREVIEW_PAGES) {
    await db.update(record.id, { status: 'used', completed_at: new Date().toISOString() });
  }
  return { usageId: record.id, preview: shape(fresh) };
}

// A page Helius never returned (rate limit, outage) is given back to the user.
export async function releaseFreePage(context, usageId) {
  if (!usageId) return;
  const db = usage(context);
  await db.updateMany({ id: usageId, pages_used: { $gt: 0 } }, { $inc: { pages_used: -1 } });
  const fresh = await db.get(usageId);
  if (fresh?.status === 'used' && (fresh.pages_used ?? 0) < FREE_PREVIEW_PAGES) {
    await db.update(usageId, { status: 'in_progress' });
  }
}