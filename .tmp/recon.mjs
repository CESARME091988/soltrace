import fs from 'node:fs';
import { load } from './harness.mjs';

const m = await load(['@/lib/bridge-hops', '@/lib/value-moved-analytics', '@/lib/bridge-reconciliation', '@/lib/entity-labels', '@/lib/bridges', '@/lib/trace-insights']);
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

const hops = m.bridgeHops({ root: wallet, rows: data.rows }, { hidden: new Set() });
const evidence = new Map(data.rows.map(r => [r.sig, { programs: r.programs ?? [], type: r.type ?? '', source: r.source ?? '' }]));
const analytics = m.buildValueAnalytics({ rows: decorated, wallet, labelFor, bridgeNameFor, hops, evidence });
const t = analytics.totals;
console.log('hops', hops.length, 'directions', JSON.stringify(hops.reduce((a, h) => (a[h.direction] = (a[h.direction] ?? 0) + 1, a), {})));
console.log('bridgeMetrics', JSON.stringify(t.bridgeMetrics, null, 1));
console.log('exitedUsd', t.exitedUsd, 'bridges', t.exitedBridgesUsd, 'initiated', t.bridgeInitiatedUsd, 'refunded', t.bridgeRefundedUsd, 'net', t.bridgeNetOutstandingUsd, 'settled', t.bridgeSettledUsd);
console.log('churnClasses', JSON.stringify(t.churnClasses), 'verifiedUsd', t.verifiedFlashLoanUsd);
console.log('gross', t.grossUsd, 'netMoved', t.netMovedUsd, 'priced', t.pricedCount, 'unpriced', t.unpricedCount);

const recon = m.reconcileBridges({ hops, rows: decorated, wallet });
const mayan = recon.requests.find(r => r.signature.startsWith('4Q8YuFG2'));
console.log('MAYAN request', JSON.stringify(mayan, null, 1));
const late = recon.requests.find(r => r.signature.startsWith('oEwtveAp'));
console.log('22:30:12 request', JSON.stringify(late, null, 1));
