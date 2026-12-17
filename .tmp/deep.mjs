import fs from 'node:fs';
import { load } from './harness.mjs';

const m = await load(['@/lib/bridge-hops', '@/lib/value-moved-analytics', '@/lib/entity-labels', '@/lib/bridges', '@/lib/trace-insights', '@/lib/transfer-identity']);
const data = JSON.parse(fs.readFileSync('.tmp/hylo.json', 'utf8'));
const labels = JSON.parse(fs.readFileSync('.tmp/labels.json', 'utf8'));
const priced = JSON.parse(fs.readFileSync('.tmp/priced.json', 'utf8'));
const index = m.labelIndex(labels.public, labels.private);
const wallet = data.investigation.wallet;
const bridgeNameByProgram = new Map(m.bridges.flatMap(b => (b.programs ?? []).map(p => [p, b.name])));
const labelFor = a => index.get(a) ?? null;
const bridgeNameFor = a => bridgeNameByProgram.get(a) ?? null;
const sol = r => (['SOL', 'So11111111111111111111111111111111111111112'].includes(r.mint) && r.symbol !== 'SOL' ? { ...r, symbol: 'SOL' } : r);
const decorated = priced.map(sol);

const prepared = m.prepareRows(decorated, wallet, m.exitFinder(labelFor, bridgeNameFor));
console.log('reconcile', JSON.stringify(prepared.reconcile));
const totals = m.totalsOf(prepared.rows, prepared.churn, prepared.reconcile, { potential: prepared.potential, valuationConflicts: prepared.valuationConflicts });
console.log('totals', JSON.stringify(totals, null, 1));

const sig = data.rows.find(r => r.sig.startsWith('4Q8YuFG2')).sig;
const legs = prepared.rows.filter(r => r.signature === sig);
console.log('\nMAYAN priced legs', legs.length);
for (const r of legs) {
  console.log(JSON.stringify({
    mint: (r.mint || '').slice(0, 8), symbol: r.symbol, amount: r.amount, value: r.value_usd, conf: r.confidence,
    from: r.from_address, to: r.to_address, hopIndex: r.hop_index, dir: r.direction,
    destGroup: JSON.stringify(m.destinationGroup ? m.destinationGroup(r.to_address, labelFor, bridgeNameFor) : 'n/a'),
    churn: prepared.churn.has(m.transferKey(r)),
  }));
}
const final = m.traceToFinal(prepared.rows, prepared.churn, wallet, labelFor, bridgeNameFor);
console.log('final', JSON.stringify(final));
