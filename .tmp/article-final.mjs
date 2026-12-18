// Exact mirror of readValueMoved (value-moved.server.js) for the stored HYLO fixtures.
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
const root = process.cwd();
const alias = { name: 'alias', setup(b) {
  b.onResolve({ filter: /^@\// }, async a => { const r = await b.resolve(path.join('src', a.path.slice(2)), { kind: a.kind, resolveDir: root, importer: a.importer }); return r.errors.length ? { errors: r.errors } : { path: r.path }; });
  b.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
} };
const entry = `export * from '@/lib/value-moved-analytics'; export { labelIndex } from '@/lib/entity-labels'; export { bridges } from '@/lib/bridges'; export { reconcileBridges } from '@/lib/bridge-reconciliation'; export { bridgeHops } from '@/lib/bridge-hops'; export { poisoning } from '@/lib/trace-insights'; export { summarizeCounterparties } from '@/lib/counterparty-scope';`;
const built = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent' });
const m = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

const trace = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-trace.json', 'utf8'));
const priced = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-priced.json', 'utf8'));
const rows = Array.isArray(priced) ? priced : (priced.rows ?? []);
const WALLET = trace.investigation.wallet;
const SOL_MINTS = new Set(['SOL', 'So11111111111111111111111111111111111111112']);
const decorated = rows.map(r => (SOL_MINTS.has(r.mint) && r.symbol !== 'SOL' ? { ...r, symbol: 'SOL' } : r));
const view = { root: WALLET, rows: trace.rows };
const hidden = m.poisoning(view).hidden;
const hops = m.bridgeHops(view, { hidden });
const evidence = new Map(trace.rows.map(r => [r.sig, { programs: r.programs ?? [], type: r.type ?? '', source: r.source ?? '' }]));
const labels = m.labelIndex();
const bridgeProgram = new Map(m.bridges.flatMap(b => (b.programs ?? []).map(p => [p, b.name])));
const labelFor = a => labels.get(a) ?? null;
const bridgeNameFor = a => bridgeProgram.get(a) ?? null;
const bridge = m.reconcileBridges({ hops, rows: decorated, wallet: WALLET });
const analytics = m.buildValueAnalytics({ rows: decorated, wallet: WALLET, labelFor, bridgeNameFor, hops, evidence, includeChurn: false });
const prepared = m.prepareRows(decorated, WALLET, m.exitFinder(labelFor, bridgeNameFor, bridge.byLocator));
const churnRows = prepared.rows.filter(r => prepared.churn.has(m.transferKey(r)));
const times = churnRows.map(r => r.block_time).filter(Boolean).sort((a, b) => a - b);
const t = analytics.totals;
console.log(JSON.stringify({
  churnLegs: churnRows.length,
  churnPricedLegs: churnRows.filter(r => r.confidence !== 'unpriced').length,
  churnTransactions: new Set(churnRows.map(r => r.signature)).size,
  churnPairs: prepared.churnPairs.length,
  ambiguity: prepared.churnAmbiguities,
  spanSeconds: times.length ? times[times.length - 1] - times[0] : null,
  churnUsd: t.churnUsd,
  churnCount: t.churnCount,
  churnClasses: t.churnClasses,
  verifiedFlashLoanUsd: t.verifiedFlashLoanUsd,
  exited: { total: t.exitedUsd, bridges: t.exitedBridgesUsd, exchanges: t.exitedExchangesUsd, counterparties: t.exitedCounterpartiesUsd, notTraced: t.exitedNotTracedUsd, notTracedCount: t.exitedNotTracedCount, bridgeCount: t.exitedBridgeCount },
  gross: { subject: t.subjectGrossUsd, transaction: t.transactionGrossUsd },
  coverage: { subjectPriced: t.pricedCount, subjectUnpriced: t.unpricedCount, allPriced: t.transactionPricedCount, allUnpriced: t.transactionUnpricedCount },
  rows: rows.length, storedTx: trace.rows.length, pagesDone: trace.investigation.pages_done,
}, null, 1));
