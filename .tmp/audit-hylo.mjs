import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
const root = process.cwd();
const alias = { name: 'alias', setup(b) {
  b.onResolve({ filter: /^@\// }, async a => { const r = await b.resolve(path.join('src', a.path.slice(2)), { kind: a.kind, resolveDir: root, importer: a.importer }); return r.errors.length ? { errors: r.errors } : { path: r.path }; });
  b.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
} };
const entry = `export * from '@/lib/value-moved-analytics';\nexport { labelIndex } from '@/lib/entity-labels';\nexport { bridges } from '@/lib/bridges';\nexport { bridgeHops } from '@/lib/bridge-hops';\nexport { poisoning } from '@/lib/trace-insights';`;
const built = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent' });
const m = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
const raw = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-priced.json', 'utf8'));
const ROWS = Array.isArray(raw) ? raw : (raw.rows ?? []);
const trace = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-trace.json', 'utf8'));
const WALLET = trace.investigation.wallet;
const LABELS = m.labelIndex();
const BP = new Map(m.bridges.flatMap(b => (b.programs ?? []).map(p => [p, b.name])));
const labelFor = a => LABELS.get(a) ?? null;
const bridgeNameFor = a => BP.get(a) ?? null;
const view = { root: WALLET, rows: trace.rows };
const hidden = m.poisoning(view).hidden;
const hops = m.bridgeHops(view, { hidden });
const evidence = new Map(trace.rows.map(r => [r.sig, { programs: r.programs ?? [], type: r.type ?? '', source: r.source ?? '' }]));
const a = m.buildValueAnalytics({ rows: ROWS, wallet: WALLET, labelFor, bridgeNameFor, hops, evidence });
const t = a.totals;
const prepared = m.prepareRows(ROWS, WALLET, m.exitFinder(labelFor, bridgeNameFor, a.bridge?.byLocator ?? null, a.bridge?.refundLocators ?? null));
const info = m.churnInfo(prepared.rows, prepared.churn);
const cls = m.churnClasses(prepared.rows, prepared.churn, prepared.churnSource, evidence);
const keys = ['grossUsd','netMovedUsd','movedOutUsd','movedInUsd','netOutUsd','receivedUsd','netDrainedUsd','churnUsd','churnCount','transactionGrossUsd','thirdPartyUsd','pricedCount','unpricedCount','transferCount','exitedUsd','exitedBridgesUsd','exitedExchangesUsd','exitedCounterpartiesUsd','exitedNotTracedUsd','exitedNotTracedCount','exitedBridgeCount','verifiedFlashLoanUsd','unresolvedPotentialUsd','unresolvedCount','valuationConflictCount'];
const out = {}; for (const k of keys) out[k] = t[k];
console.log(JSON.stringify({
  rows: ROWS.length,
  rowsPriced: ROWS.filter(r => r.confidence !== 'unpriced').length,
  rowsUnpriced: ROWS.filter(r => r.confidence === 'unpriced').length,
  hops: { total: hops.length, out: hops.filter(h => h.direction === 'out').length, in: hops.filter(h => h.direction === 'in').length, unresolved: hops.filter(h => h.direction === 'unresolved').length, bridges: [...new Set(hops.map(h => h.bridgeId))] },
  hidden: hidden.size,
  churn: { legs: info.legs, txCount: info.txCount, usd: info.usd, seconds: info.seconds, classes: cls.counts },
  totals: out,
  bridge: { requests: a.bridge?.requests?.length ?? 0, metrics: a.totals.bridgeMetrics },
}, null, 1));
