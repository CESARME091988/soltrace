export function decodeInvestigationPages(parts) {
  const batches = new Map();
  for (const record of parts) {
    if (!batches.has(record.batch)) batches.set(record.batch, []);
    batches.get(record.batch).push(record);
  }
  const pages = new Map();
  const candidates = [...batches.values()].sort(([a], [b]) => a.created_date.localeCompare(b.created_date) || a.batch.localeCompare(b.batch));
  for (const batch of candidates) {
    const [head] = batch;
    if (pages.has(head.page_index) || batch.length !== head.parts) continue;
    batch.sort((a, b) => a.part - b.part);
    if (!batch.every((record, index) => record.part === index)) continue;
    const page = JSON.parse(batch.flatMap(record => record.content).join(''));
    pages.set(head.page_index, { ...page, index: head.page_index, address: head.address, before: head.before });
  }
  return [...pages.values()].sort((a, b) => a.index - b.index);
}