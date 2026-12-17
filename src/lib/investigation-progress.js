import { validWallet } from '@/lib/trace-model';

export function newTraceJob(root, depth, investigationId, budget = 0) {
  return { root, depth, investigationId, budget, stopped: false, window: null, q: [{ a: root, hop: 0 }], seen: new Set([root]), hops: new Map([[root, 0]]), accounts: new Map(), tx: new Map(), pages: 0 };
}

// The effective budget: zero means unlimited.
export const budgetOf = job => (job?.budget > 0 ? job.budget : Infinity);

// Retrieval may only start while the budget still allows it. This is checked
// before a page is requested, so resuming at the boundary cannot add one more
// page to a finished budget.
export const canRetrieve = job => !!job && !job.stopped && job.q.length > 0 && job.pages < budgetOf(job);

export const traceSnapshot = (job, msg = '') => ({ root: job.root, rows: [...job.tx.values()], accounts: new Map(job.accounts), hops: new Map(job.hops), pages: job.pages, budget: job.budget ?? 0, stopped: !!job.stopped, remaining: job.q.length, depth: job.depth, window: job.window ?? null, msg, preview: job.preview });

export function applyTracePage(job, page) {
  const wallet = job.q[0];
  if (!wallet || (page.next && wallet.before === page.next)) return false;
  for (const transaction of page.rows) {
    if (!job.tx.has(transaction.sig)) job.tx.set(transaction.sig, transaction);
    if (!job.accounts.has(wallet.a)) job.accounts.set(wallet.a, new Set());
    job.accounts.get(wallet.a).add(transaction.sig);
    if (job.depth !== 'unlimited' && wallet.hop + 1 >= job.depth) continue;
    for (const transfer of transaction.transfers) {
      const address = transfer.a === wallet.a ? transfer.b : transfer.b === wallet.a ? transfer.a : null;
      if (!address || job.seen.has(address) || !validWallet(address)) continue;
      job.seen.add(address);
      job.hops.set(address, wallet.hop + 1);
      job.q.push({ a: address, hop: wallet.hop + 1 });
    }
  }
  job.pages++;
  if (page.next) wallet.before = page.next;
  else job.q.shift();
  // The window's oldest transaction is reached: the trace ends here instead of
  // spending budget on history outside the requested dates.
  if (page.windowDone) job.q = [];
  return true;
}

export function replayInvestigation(investigation, pages) {
  const depth = investigation.depth === 'unlimited' ? 'unlimited' : Number(investigation.depth);
  const job = newTraceJob(investigation.wallet, depth, investigation.id, investigation.page_budget ?? 0);
  job.window = investigation.window ?? null;
  for (const page of pages) {
    const current = job.q[0];
    if (!current || page.index !== job.pages || current.a !== page.address || (current.before ?? '') !== page.before) break;
    if (!applyTracePage(job, page)) break;
  }
  return job;
}