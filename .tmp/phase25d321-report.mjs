// Population report for Phase 2.5D.3.2.1: the committed explorer model, run over
// the synthetic fixtures and over the sanitized HYLO fixtures.
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const alias = {
  name: 'app-alias',
  setup(plugin) {
    plugin.onResolve({ filter: /^@\// }, async args => {
      const result = await plugin.resolve(path.join('src', args.path.slice(2)), { kind: args.kind, resolveDir: root, importer: args.importer });
      return result.errors.length ? { errors: result.errors } : { path: result.path };
    });
    plugin.onResolve({ filter: /\.css$/ }, () => ({ path: 'css-stub', namespace: 'stub' }));
    plugin.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: '', loader: 'js' }));
  },
};

const bundled = await build({
  stdin: { contents: `export * from '@/lib/money-flow-explorer'; export * from '@/lib/money-flow';`, resolveDir: root, loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx' }, plugins: [alias], logLevel: 'silent',
});
const m = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
const { buildExplorerModel, initialFilters, normalizeLegs, pricingState, buildMoneyFlow } = m;

const usd = value => `$${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function report(label, model) {
  const view = model.view;
  const drawnLegs = view.edges.reduce((sum, edge) => sum + edge.events.length, 0);
  const drawnUsd = view.edges.reduce((sum, edge) => sum + edge.usd, 0);
  const internalUsd = view.internal.reduce((sum, entry) => sum + entry.usd, 0);
  const eligibleUsd = model.legs.reduce((sum, entry) => sum + (entry.usd ?? 0), 0);
  const subject = view.nodes.find(node => node.subject);
  const contextUsd = view.edges.filter(edge => edge.direction === 'context').reduce((sum, edge) => sum + edge.usd, 0);
  const reasons = Object.entries(model.excluded?.reasons ?? {}).map(([key, value]) => `${key}=${value}`).join(', ') || 'none';
  console.log(`\n=== ${label} ===`);
  console.log(`normalized legs        ${model.allLegs.length}`);
  console.log(`eligible legs          ${model.legs.length}`);
  console.log(`filtered out           ${model.summary.filteredOut} (${reasons})`);
  console.log(`direct counterparties  ${model.summary.direct}`);
  console.log(`context wallets        ${model.summary.context}`);
  console.log(`shown individually     ${view.population.shown}`);
  console.log(`grouped wallets        ${view.population.grouped}`);
  console.log(`Other nodes            ${view.population.otherNodes}`);
  console.log(`external ribbons       ${view.edges.length}`);
  console.log(`internal movements     ${view.represented.internalLegs}`);
  console.log(`legs represented       ${drawnLegs} drawn + ${view.represented.internalLegs} internal = ${drawnLegs + view.represented.internalLegs}`);
  console.log(`value eligible         ${usd(eligibleUsd)}`);
  console.log(`value represented      ${usd(drawnUsd + internalUsd)} (ribbons ${usd(drawnUsd)} + internal ${usd(internalUsd)})`);
  console.log(`subject movement       in ${usd(subject?.inUsd)} · out ${usd(subject?.outUsd)}`);
  console.log(`context ribbon value   ${usd(contextUsd)}`);
  console.log(`pricing availability   ${model.summary.pricing} · unpriced legs ${model.summary.unpricedLegs ?? 0}`);
}

// The committed synthetic fixture: 140 inbound, 12 outbound, one bidirectional
// pair and 20 context legs that never touch the subject.
const WALLET = 'SuBjEcTwAlLeT111111111111111111111111111111';
const leg = (index, from, to, value, extra = {}) => ({
  signature: `sig-${index}`, hopIndex: 0, mint: 'mint-sol', symbol: 'SOL', amount: value / 100,
  from, to, usd: value, priced: true, confidence: 'exact', time: 1000 + index, ...extra,
});
function synthetic() {
  const legs = [];
  let index = 0;
  for (let i = 0; i < 140; i += 1) legs.push(leg(index += 1, `IN${String(i).padStart(3, '0')}`, WALLET, 1000));
  for (let i = 0; i < 12; i += 1) legs.push(leg(index += 1, WALLET, `OUT${String(i).padStart(3, '0')}`, 500));
  legs.push(leg(index += 1, 'BIDIR', WALLET, 900));
  legs.push(leg(index += 1, WALLET, 'BIDIR', 800));
  for (let i = 0; i < 20; i += 1) legs.push(leg(index += 1, `CTXA${i}`, `CTXB${i}`, 5));
  return legs;
}
report('synthetic 174-leg fixture, smart density', buildExplorerModel({
  legs: synthetic(), wallet: WALLET, labels: new Map(), filters: initialFilters(),
  density: 10, metric: 'usd', width: 1280, height: 520,
}));

// The original independent case: 156 counterparties receiving $100 each.
const many = Array.from({ length: 156 }, (_, i) => ({
  signature: `m${i}`, hopIndex: 0, mint: 'mint-sol', symbol: 'SOL', amount: 1,
  from: 'SuBjEcT', to: `PAYEE${String(i).padStart(3, '0')}`, usd: 100, priced: true, confidence: 'exact', time: 1000 + i,
}));
report('156 counterparties x $100, smart density', buildExplorerModel({
  legs: many, wallet: 'SuBjEcT', labels: new Map(), filters: initialFilters(),
  density: 'smart', metric: 'usd', width: 1440, height: 760,
}));

// HYLO: the sanitized fixtures, through the committed flow builder.
const trace = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-trace.json', 'utf8'));
const priced = JSON.parse(fs.readFileSync('src/tests/fixtures/hylo-priced.json', 'utf8'));
const wallet = trace.investigation.wallet;
const rows = priced.map(row => ({ ...row, direction: row.direction ?? (row.from_address === wallet ? 'out' : 'in') }));
const flow = buildMoneyFlow(rows, { wallet, labelFor: () => null, bridgeNameFor: () => null });
console.log(`\nHYLO fixture: ${rows.length} priced rows · flow legs ${flow.legs.length} · normalized ${normalizeLegs(flow.legs, wallet).length} · pricing ${pricingState(normalizeLegs(flow.legs, wallet))}`);

report('HYLO, screen defaults (round trips excluded)', buildExplorerModel({
  legs: flow.legs, wallet, labels: new Map(), filters: initialFilters(),
  density: 'smart', metric: 'usd', width: 1440, height: 760,
}));
report('HYLO, every stored leg', buildExplorerModel({
  legs: flow.legs, wallet, labels: new Map(), filters: { ...initialFilters(), churn: true, programs: true },
  density: 'all', metric: 'usd', width: 1440, height: 900,
}));