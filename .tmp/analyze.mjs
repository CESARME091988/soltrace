import fs from 'node:fs';
import { load } from './harness.mjs';

const m = await load(['@/lib/bridge-hops', '@/lib/value-moved-analytics', '@/lib/entity-labels', '@/lib/bridges', '@/lib/trace-insights']);
const data = JSON.parse(fs.readFileSync('.tmp/hylo.json', 'utf8'));
const labels = JSON.parse(fs.readFileSync('.tmp/labels.json', 'utf8'));
const priced = JSON.parse(fs.readFileSync('.tmp/priced.json', 'utf8'));
const index = m.labelIndex(labels.public, labels.private);
const wallet = data.investigation.wallet;
const bridgeNameByProgram = new Map(m.bridges.flatMap(b => (b.programs ?? []).map(p => [p, b.name])));
const labelFor = a => index.get(a) ?? null;
const bridgeNameFor = a => bridgeNameByProgram.get(a) ?? null;

const hops = m.bridgeHops({ root: wallet, rows: data.rows }, { hidden: new Set() });
console.log('HOPS', hops.length);
for (const h of hops.slice().sort((a, b) => a.time - b.time)) {
  console.log([new Date(h.time * 1000).toISOString(), h.bridgeId, h.direction, h.token === 'SOL' ? 'SOL' : h.token.slice(0, 6), h.units, h.decimals, h.program || '-', h.signature].join(' | '));
}

// The Mayan transaction in full
const target = data.rows.find(r => r.sig.startsWith('4Q8YuFG2'));
console.log('\nTARGET', target.sig, new Date(target.time * 1000).toISOString(), 'source', target.source, 'type', target.type, 'failed', target.failed);
console.log('programs', target.programs);
console.log('orders', JSON.stringify(target.orders));
console.log('deltas', JSON.stringify(target.deltas));
console.log('transfers');
target.transfers.forEach((t, i) => console.log(' ', i, t.a, '->', t.b, t.token === 'SOL' ? 'SOL' : t.token.slice(0, 8), t.units, t.decimals, (Number(t.units) / 10 ** t.decimals).toFixed(6)));

// How the financial engine classifies that leg
const rows = priced;
const withSol = r => (['SOL', 'So11111111111111111111111111111111111111112'].includes(r.mint) && r.symbol !== 'SOL' ? { ...r, symbol: 'SOL' } : r);
const decorated = rows.map(withSol);
const analytics = m.buildValueAnalytics({ rows: decorated, wallet, labelFor, bridgeNameFor });
console.log('\nTOTALS', JSON.stringify(analytics.totals, null, 1).slice(0, 2600));
const final = m.traceToFinal(m.prepareRows(decorated, wallet, m.exitFinder(labelFor, bridgeNameFor)).rows, new Set(), wallet, labelFor, bridgeNameFor);
console.log('FINAL', JSON.stringify(final));
