// Read-only reproduction of the audit's HYLO figures with the production modules.
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const alias = {
  name: 'alias',
  setup(builder) {
    builder.onResolve({ filter: /^@\// }, async args => {
      const result = await builder.resolve(path.join('src', args.path.slice(2)), {
        kind: args.kind, resolveDir: root, importer: args.importer,
      });
      return result.errors.length ? { errors: result.errors } : { path: result.path };
    });
    builder.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
    builder.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
  },
};
const entry = `
export * from '@/lib/value-moved-analytics';
export { labelIndex } from '@/lib/entity-labels';
export { bridges } from '@/lib/bridges';
export { reconcileBridges } from '@/lib/bridge-reconciliation';
export { bridgeHops } from '@/lib/bridge-hops';
export { poisoning } from '@/lib/trace-insights';
export { summarizeCounterparties } from '@/lib/counterparty-scope';
export { decodeInvestigationPages } from '@/lib/investigation-journal';
`;
const built = await build({
  stdin: { contents: entry, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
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

const analyticsOf = includeChurn => m.buildValueAnalytics({
  rows: decorated, wallet: WALLET, labelFor, bridgeNameFor, includeChurn, hops, evidence,
});
const a = analyticsOf(false);
const aChurn = analyticsOf(true);
const prepared = m.prepareRows(decorated, WALLET, m.exitFinder(labelFor, bridgeNameFor, bridge.byLocator));
const cp = m.summarizeCounterparties(prepared.rows, WALLET, { churn: prepared.churn });

const t = a.totals;
const subject = decorated.filter(r => r.from_address === WALLET || r.to_address === WALLET);
const pricedSubject = subject.filter(r => r.confidence !== 'unpriced');
const out = {
  commit: null,
  wallet: WALLET,
  storedTransactions: trace.rows.length,
  pagesDone: trace.investigation.pages_done,
  pagesStoredInFixture: (trace.pages ?? []).length,
  pricedRows: rows.length,
  priced: rows.filter(r => r.confidence !== 'unpriced').length,
  unpriced: rows.filter(r => r.confidence === 'unpriced').length,
  subjectLegs: subject.length,
  subjectPriced: pricedSubject.length,
  subjectUnpriced: subject.length - pricedSubject.length,
  totalsKeys: Object.keys(t),
  totals: t,
  exitsKeys: Object.keys(a.exits ?? {}),
  exits: a.exits,
  churn: { legs: prepared.churn.size, pairs: prepared.churnPairs.length, tx: new Set([...prepared.churn].map(k => String(k).split('|')[0])).size },
  churnAnalytics: aChurn.totals,
  bridgeMetrics: bridge.metrics,
  counterparties: { total: cp.byAddress.size, netUsd: [...cp.byAddress.values()].reduce((s, e) => s + Math.max(0, (e.outUsd ?? 0) - (e.inUsd ?? 0)), 0) },
};
console.log(JSON.stringify(out, null, 1));
