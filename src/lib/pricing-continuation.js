// Which transfers a resumed pricing run still has to price.
//
// A stored row only counts as done when it describes the same transfer: same
// location, chain, asset, endpoints and exact amount. A row that merely shares a
// location with a different transfer never suppresses it, and a legacy row
// without base units still matches the same transfer once its units are known.
import { sameTransfer, transferLocator } from '@/lib/transfer-identity';

export function indexStored(storedRows) {
  const byLocator = new Map();
  for (const row of storedRows ?? []) {
    const locator = transferLocator(row);
    const list = byLocator.get(locator) ?? [];
    list.push(row);
    byLocator.set(locator, list);
  }
  return byLocator;
}

export function pendingItems(items, storedRows) {
  const byLocator = indexStored(storedRows);
  const pending = [];
  const done = [];
  for (const item of items ?? []) {
    const locator = item.locator ?? transferLocator(item);
    const existing = byLocator.get(locator);
    if (existing?.some(row => sameTransfer(row, item))) done.push(item);
    else pending.push(item);
  }
  return { pending, done };
}