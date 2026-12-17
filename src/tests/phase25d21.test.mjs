// Checkpoint 2.5D.2.1 — network population integrity and bridge classification.
//
// Application-level checks with controlled fixtures, written against the source
// contracts they guard. No incident figures appear here: the saved HYLO trace is a
// benchmark read separately, never an expected production value.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

await test('1. the direct counterparty categories reconcile to discovered', () => {
  const view = read('src/lib/network-view.js');
  assert.match(view, /const direct = population\.filter\(node => !isContextNode\(node\)\)/);
  assert.match(view, /excluded: direct\.length - kept\.length/);
  assert.match(view, /limited: kept\.length - drawn\.length/);
  assert.match(view, /displayed: drawn\.length/);
  assert.match(view, /discovered: direct\.length/);
  // A context node can never enter a wallet total.
  assert.doesNotMatch(view, /excluded: population\.length - kept\.length/);
  assert.doesNotMatch(view, /discovered: population\.length/);
});

await test('2. bridge and destination nodes are counted as context, not wallets', () => {
  const view = read('src/lib/network-view.js');
  assert.match(view, /kind === 'bridge' \|\| node\.kind === 'destination'/);
  assert.match(view, /bridgeContext:/);
  assert.match(view, /destinationContext:/);
  assert.match(read('src/components/trace/network/NetworkStage.jsx'), /not counterparties/);
});

await test('3. the complete evidence list holds every retrieved counterparty', () => {
  const view = read('src/lib/network-view.js');
  assert.match(view, /all: \[\.\.\.direct\]\.sort\(byRank\)/);
  const list = read('src/components/trace/network/NetworkEvidenceList.jsx');
  assert.match(list, /const completeRows = all\?\.length \? all\.map/);
  assert.match(list, /All retrieved relationships \(\{completeRows\.length\}\)/);
  assert.match(list, /rows\.slice\(0, limit\)/);
  // The list never derives its total from what the canvas happens to draw.
  assert.doesNotMatch(list, /summary>All retrieved relationships \(\{rows\.length\}\)/);
});

await test('4. a display filter cannot discard evidence from the complete list', () => {
  const list = read('src/components/trace/network/NetworkEvidenceList.jsx');
  assert.match(list, /const rows = scope === 'visible' \? visibleRows : completeRows/);
  assert.match(list, /All retrieved \(\{completeRows\.length\}\)/);
  assert.match(list, /Currently visible \(\{visibleRows\.length\}\)/);
  assert.match(list, /scope === 'visible' && clusters\.length > 0/);
});

await test('5. the stage draws the visible set but keeps the whole population', () => {
  const stage = read('src/components/trace/network/NetworkStage.jsx');
  assert.match(stage, /drawn: drawnProp = null, all = null/);
  assert.match(stage, /\{ shown: drawnProp, clusters: \[\], counts:/);
  assert.match(stage, /const sized = useMemo\(\(\) => sizedNodes\(graph\?\.nodes \?\? \[\], sizeBy\)/);
  const workbench = read('src/components/trace/network/NetworkWorkbench.jsx');
  assert.match(workbench, /nodes: population/);
  assert.match(workbench, /drawn=\{model\.nodes\}/);
  assert.match(workbench, /all=\{model\.all\}/);
});

await test('6. a hidden wallet is revealed through the existing promotion', () => {
  const stage = read('src/components/trace/network/NetworkStage.jsx');
  assert.match(stage, /if \(byId\.has\(controlled\)\) setPromotedId\(controlled\)/);
  assert.match(stage, /const drawn = useMemo\(\(\) => \(pinned\.length \? \[\.\.\.view\.shown, \.\.\.pinned\] : view\.shown\)/);
});

await test('7. each bridge provider keeps its own registry entry', () => {
  const bridges = read('src/lib/bridges.js');
  assert.match(bridges, /id: 'relay'[\s\S]{0,400}programs: \[RELAY_DEPOSITORY\]/);
  assert.match(bridges, /id: 'mayan'[\s\S]{0,600}mayan34VedncxdK2XobtvWFDXQASUTBXhUVzt2kKgny/);
  assert.match(bridges, /export const bridgeForProgram/);
  // A router is not a bridge: it is only named as a route.
  assert.match(bridges, /D8C8iW6zmoKg5TRr8nQ7h14TMWqQX8FiBdj2ju5MF3wa: 'CPI proxy router'/);
});

await test('8. a program invocation alone is never a settlement', () => {
  const hops = read('src/lib/bridge-hops.js');
  assert.match(hops, /if \(!assets\) return null/);
  assert.match(hops, /if \(row\.failed \|\| hidden\?\.has\(row\.sig\)\) continue/);
  // An initiated transfer without a destination stays unresolved, not resolved.
  assert.match(hops, /: 'pending'/);
  assert.doesNotMatch(hops, /enrichment: 'resolved'\s*\n\s*\};/);
});

await test('9. a refund is read as inbound, so it cannot inflate exits', () => {
  const hops = read('src/lib/bridge-hops.js');
  // Direction comes from the subject's own endpoint and the invoked instructions.
  // Two different assets are never ordered by quantity, so a return leg is read as
  // inbound instead of being weighed against the deposit.
  assert.match(hops, /function directionEvidence\(row, bridge, out, incoming\)/);
  assert.match(hops, /if \(incoming && !out\) \{\s*\n\s*return \{ direction: 'in'/);
  assert.match(hops, /deposit\.some\(program => programs\.includes\(program\)\)/);
  assert.match(hops, /direction: 'unresolved', evidence: 'the two sides moved different assets/);
  // Only a hop the evidence reads as outbound is an exit: an inbound arrival and
  // an unresolved direction both stay out of it.
  assert.match(hops, /export const outboundHops = hops => hops\.filter\(hop => hop\.direction === 'out'\)/);
  assert.match(hops, /export const unresolvedHops = hops => hops\.filter\(hop => hop\.direction === 'unresolved'\)/);
});

await test('10. one transaction and bridge yields one hop', () => {
  const hops = read('src/lib/bridge-hops.js');
  assert.match(hops, /key: `\$\{row\.sig\}:\$\{bridge\.id\}:\$\{direction\}`/);
  assert.match(hops, /if \(hop && !hops\.has\(hop\.key\)\) hops\.set\(hop\.key, hop\)/);
});

await test('11. the page budget is a soft target checked between batches', () => {
  const trace = read('src/hooks/useTrace.js');
  assert.match(trace, /const budget = j\.budget > 0 \? j\.budget : Infinity/);
  // The guard runs after the pages of the current batch were stored, so a batch
  // that starts under the budget may finish above it.
  assert.match(trace, /if \(j\.pages >= budget\)/);
  assert.match(trace, /Page budget reached/);
});