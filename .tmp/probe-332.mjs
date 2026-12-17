import path from 'node:path';
import { build } from 'esbuild';
const root = process.cwd();
const alias = { name: 'a', setup(p) {
  p.onResolve({ filter: /^@\// }, async a => { const r = await p.resolve(path.join('src', a.path.slice(2)), { kind: a.kind, resolveDir: root, importer: a.importer }); return r.errors.length ? { errors: r.errors } : { path: r.path }; });
  p.onResolve({ filter: /\.css$/ }, () => ({ path: 'css', namespace: 'stub' }));
  p.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
} };
const entry = `export * from '@/lib/financial-dashboard'; export * from '@/lib/financial-summary'; export * from '@/lib/net-direction';`;
const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent' });
const m = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const S = 'SUBJECTwallet111111111111111111111111111111', A = 'CounterpartyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', B = 'CounterpartyBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
const leg = (o = {}) => ({ signature: 'sig', hopIndex: 0, from: A, to: S, usd: 100, priced: true, time: 100, ...o });
const d = (legs, basis = 'churn-free') => m.buildFinancialDashboard({ legs, wallet: S, basis, topN: 5 });
const show = (name, model) => console.log(name, JSON.stringify({
  netState: model.netState, net: model.net, dir: model.direction?.key, dirLabel: model.direction?.label,
  eligible: model.transfers?.eligible, priced: model.transfers?.priced, unpriced: model.transfers?.unpriced,
  recv: model.received?.usd, sent: model.sent?.usd, populations: model.populations,
  cov: model.coverage, keys: Object.keys(model).slice(0, 30),
}));
show('empty', d([]));
show('unpriced', d([leg({ usd: null, priced: false, confidence: 'unpriced' })]));
show('zero', d([leg({ usd: 0, priced: true, confidence: 'exact' })]));
show('mixed', d([leg({ signature: 'S1' }), leg({ signature: 'T1', from: A, to: B, usd: 10 })]));
console.log('netHeadline null ->', m.netHeadline(null), '| magnitude ->', m.netMagnitude(null), '| dir ->', JSON.stringify(m.netDirection(null)));
const totals = { movedOutUsd: 1000, movedInUsd: 200, netMovedUsd: 800, pricedCount: 2, unpricedCount: 0, grossUsd: 1200, subjectGrossUsd: 1200, netOutUsd: 800, receivedUsd: 200, netDrainedUsd: 800, transactionGrossUsd: 1200, thirdPartyCount: 0, thirdPartyUsd: 0, selfCount: 0, selfUsd: 0, unknownCount: 0, confirmedTransfers: 2 };
const sum = m.buildFinancialSummary({ totals, bridge: null, coverage: { state: 'full' }, basis: 'churn-free' });
console.log('summary primary', JSON.stringify(sum.primary.map(f => [f.id, f.label, f.value, f.display])));
console.log('summary groups', JSON.stringify(sum.groups.map(g => [g.id, g.figures.map(f => [f.id, f.label, f.value])])));
const sum2 = m.buildFinancialSummary({ totals, bridge: { metrics: { uniqueRequests: 2, verifiedSettlements: 1, refundedRequests: 1, partiallyRefundedRequests: 0, unresolvedRequests: 0, outboundUsd: 500, outboundRefundedUsd: 120, outboundNetUsd: 380, outboundSettledUsd: 300, possibleRefundUsd: 100 } }, coverage: { state: 'full' }, basis: 'churn-free' });
console.log('summary2 all figures', JSON.stringify(sum2.primary.concat(sum2.groups.flatMap(g => g.figures)).map(f => [f.id, f.label, f.value])));
