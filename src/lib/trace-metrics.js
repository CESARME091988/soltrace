// One set of counts for the whole investigation. Every surface that prints a
// figure reads it from here, and each figure names its scope, so a direct
// counterparty is never confused with an address that merely appeared in a
// retrieved transaction.
import { traceFindings } from '@/lib/trace-findings';
import { bridges } from '@/lib/bridges';
import { destinationIdentified } from '@/lib/bridge-destination';

const BRIDGE_PROGRAMS = new Set(bridges.flatMap(bridge => bridge.programs ?? []));

export const SCOPES = {
  counterparties: 'Direct counterparties',
  addresses: 'All observed addresses',
  assets: 'Direct assets',
  allAssets: 'All observed assets',
};

export function traceMetrics(view, { bridged = [] } = {}) {
  const rows = view?.rows ?? [];
  // A view without an account index is still valid: the findings engine only
  // uses it to keep transactions the wallet took part in.
  const findings = traceFindings({ root: view?.root, rows, accounts: view?.accounts ?? new Map() });
  // Every address and asset that appears anywhere in the retrieved pages,
  // including transfers between two other wallets.
  const addresses = new Set();
  const allAssets = new Set();
  for (const row of rows) {
    for (const flow of row.transfers ?? []) {
      if (flow.a) addresses.add(flow.a);
      if (flow.b) addresses.add(flow.b);
      if (flow.token) allAssets.add(flow.token);
    }
  }
  addresses.delete(view?.root);
  const legs = [...findings.peers.values()].reduce((sum, peer) => sum + peer.in.length + peer.out.length, 0);
  // Two different scopes, both printed and both labelled: every unique
  // transaction in the retrieved pages, and the ones this wallet took part in.
  // They are never reported as the same figure.
  const subjectTransactions = new Set([...findings.peers.values()]
    .flatMap(peer => [...peer.in, ...peer.out])
    .map(flow => flow.t?.sig)
    .filter(Boolean)).size;
  const bridgeList = bridged ?? [];
  const bridgeSignatures = new Set(bridgeList.map(hop => hop.signature).filter(Boolean));
  // A destination is resolved only when the bridge lookup returned it. Pending
  // and unavailable hops stay unresolved; they are never reported as zero.
  const bridgeResolved = bridgeList.filter(destinationIdentified).length;
  // A transaction that invoked a known bridge program. This is read from the
  // retrieved programs, never assumed.
  const bridgePrograms = rows.filter(row => (row.programs ?? []).some(program => BRIDGE_PROGRAMS.has(program))).length;
  return {
    pages: view?.pages ?? 0,
    budget: view?.budget ?? 0,
    remaining: view?.remaining ?? 0,
    // Unique transactions in the retrieved pages: the same figure the report
    // and the narrator print.
    transactions: new Set(rows.map(row => row.sig)).size,
    subjectTransactions,
    legs,
    counterparties: findings.peers.size,
    addresses: addresses.size,
    assets: findings.assets,
    allAssets: allAssets.size,
    bridgeTransfers: bridgeSignatures.size,
    bridgeResolved,
    bridgeUnresolved: bridgeList.length - bridgeResolved,
    bridgePrograms,
    inbound: findings.incoming,
    outbound: findings.outgoing,
    repeated: findings.repeated,
    failed: findings.failed,
    peers: findings.peers,
  };
}