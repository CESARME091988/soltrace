import { formatUnits } from '@/components/Amount';
import { layout } from '@/lib/trace-layout';
import { tokenName, totals, utc, validWallet } from '@/lib/trace-model';
import { poisoning } from '@/lib/trace-insights';
import { wallet as caseWallet } from '@/components/report/data';
import { circleNetworks } from '@/lib/circle-networks';

// The snapshot carries a bounded slice of the trace so the public page can show
// the same sections as the live one.
const MAX_TRANSFERS = 400;

function tokenTotals(incoming, outgoing) {
  const book = new Map();
  const row = token => {
    if (!book.has(token)) book.set(token, { token, inUnits: '0', inDecimals: 0, outUnits: '0', outDecimals: 0 });
    return book.get(token);
  };
  for (const t of totals(incoming)) { const r = row(t.token); r.inUnits = t.units; r.inDecimals = t.decimals; }
  for (const t of totals(outgoing)) { const r = row(t.token); r.outUnits = t.units; r.outDecimals = t.decimals; }
  return [...book.values()].slice(0, 40);
}

export function traceShare(view, tier, node, merged, bridges = []) {
  const members = (node?.members ?? [view.root]).filter(validWallet);
  if (!members.length) members.push(view.root);
  const ids = new Set(members);
  const scoped = node?.rows ?? view.rows;
  const transfers = scoped.flatMap(row => row.transfers);
  const related = transfers.filter(t => ids.has(t.a) || ids.has(t.b));
  const advanced = tier !== 'snapshot';
  const hopMap = view.hops ?? new Map([[view.root, 0]]);
  const visibleWallets = node ? new Set([...members, ...related.flatMap(t => [t.a, t.b])]) : null;
  const visited = [...hopMap].filter(([a]) => view.accounts.has(a) && (!visibleWallets || visibleWallets.has(a)));
  const maxHop = visited.reduce((max, [, hop]) => Math.max(max, hop), 0);
  const count = node ? related.length : transfers.length;
  const coverage = view.remaining ? 'Partial results.' : 'Completed at the selected depth.';
  const factAmounts = (label, entries) => totals(entries).slice(0, 4).map(t => `${label}: ${formatUnits(t.units, t.decimals)} ${tokenName(t.token)}`.slice(0, 220));
  const rowsByHop = new Map();
  for (const [a, hop] of visited) {
    if (!rowsByHop.has(hop)) rowsByHop.set(hop, []);
    rowsByHop.get(hop).push(a);
  }
  const graph = advanced ? (node?.graph ?? layout(view.rows, view.root, merged)) : null;
  const edges = graph?.edges.filter(e => validWallet(e.source) && validWallet(e.target) && (!node || e.source === node.id || e.target === node.id));
  const visibleNodes = node ? new Set([node.id, ...(edges ?? []).flatMap(e => [e.source, e.target])]) : null;
  const destinations = [...new Set(bridges.map(p => circleNetworks[p.domain] ?? `Circle domain ${p.domain}`))];
  const swaps = scoped.reduce((sum, row) => sum + (row.memecoinTrades?.length ?? 0), 0);
  const latest = scoped.reduce((n, row) => Math.max(n, row.time ?? 0), 0);
  const shareWallet = node && ids.has(node.id) ? node.id : members[0];
  const incoming = related.filter(t => !ids.has(t.a) && ids.has(t.b));
  const outgoing = related.filter(t => ids.has(t.a) && !ids.has(t.b));
  const hops = maxHop > 0 ? ` Histories reached ${maxHop} ${maxHop === 1 ? 'hop' : 'hops'} from the starting wallet.` : '';
  const summary = node ? `${count} loaded Solana transfers involving this ${members.length > 1 ? 'address group' : 'wallet'} across ${scoped.length} retrieved transactions.` : `${count} loaded Solana transfers across ${scoped.length} transactions.${hops}`;
  const found = poisoning({ root: shareWallet, rows: scoped });
  const groups = new Map();
  for (const attempt of found.attempts) {
    const group = groups.get(attempt.lookalike) ?? { lookalike: attempt.lookalike, real: attempt.real, count: 0, time: attempt.time ?? 0 };
    group.count += 1;
    if (attempt.time && (!group.time || attempt.time < group.time)) group.time = attempt.time;
    groups.set(attempt.lookalike, group);
  }
  const shared = [];
  for (const row of scoped) {
    if (row.failed) continue;
    for (const f of row.transfers) {
      if (!ids.has(f.a) && !ids.has(f.b)) continue;
      shared.push({ t: row.time ?? 0, from: f.a, to: f.b, token: f.token, units: f.units, decimals: f.decimals, sig: row.sig });
    }
  }
  shared.sort((a, b) => b.t - a.t);
  return {
    title: node ? 'Solana node detail' : 'Solana wallet trace', wallet: shareWallet, members: members.slice(0, 150), summary,
    facts: [coverage, `Networks: Solana mainnet${destinations.length ? `; loaded Circle destinations: ${destinations.slice(0, 5).join(', ')}${destinations.length > 5 ? ', and more' : ''}` : ''}. ${view.pages} history pages retrieved.`.slice(0, 220), ...(node?.label ? [node.label.slice(0, 220)] : []), ...(node && advanced ? [`Hop numbers are relative to the original starting wallet: ${view.root}.`] : []),
      ...factAmounts('Incoming', incoming), ...factAmounts('Outgoing', outgoing)],
    steps: advanced ? [...rowsByHop].sort(([a], [b]) => a - b).slice(0, 100).map(([hop, accounts]) => `${hop === 0 ? 'Starting wallet' : `Hop ${hop}`}: ${accounts.length} ${accounts.length === 1 ? 'wallet with loaded history' : 'wallets with loaded history'}. ${accounts.slice(0, 5).join(', ')}${accounts.length > 5 ? ', and more' : ''}`) : [],
    narrative: tier === 'full' ? [
      view.root === caseWallet ? `Starting point: ${view.root}, the listed Solana recipient of the reported Binance hot wallet transfers. The case file supplies that attribution; the retrieved trace shows subsequent associations.` : `Starting point: ${view.root}. This trace is not attributed to the Binance hot wallet.`,
      `Latest retrieved activity: ${utc(latest)}.`,
      ...bridges.slice(0, 35).map(p => `Circle: Solana → ${circleNetworks[p.domain] ?? `domain ${p.domain}`}. ${formatUnits(p.amount, 6)} USDC burned. ${p.mintTx ? `Destination mint reported: ${p.mintTx}.` : 'Destination mint not reported.'} Solana evidence: https://solscan.io/tx/${p.signature}`.slice(0, 450)),
      `${swaps} parsed Pump.fun or PumpSwap trades in the included transactions. Trade associations do not prove that the same tokens were resold.`,
      ...[...rowsByHop].sort(([a], [b]) => b - a).slice(0, 8).map(([hop, accounts]) => `Observed at ${hop ? `hop ${hop}` : 'the starting point'}: ${accounts.slice(0, 5).join(', ')}${accounts.length > 5 ? ` and ${accounts.length - 5} more` : ''}.`),
      'Observed endpoints are not proof of final destinations or of common ownership.',
    ] : [],
    graph: graph && {
      nodes: graph.nodes.filter(n => validWallet(n.id) && (!visibleNodes || visibleNodes.has(n.id))).map(n => ({ id: n.id, label: n.data.label.slice(0, 120), x: n.position.x, y: n.position.y, members: n.data.members.filter(validWallet).slice(0, 150) })),
      edges: edges.map(e => {
        const list = e.data?.transfers ?? [];
        const single = list[0];
        return {
          source: e.source, target: e.target, label: e.label.slice(0, 120),
          count: list.length || 1,
          time: list.reduce((max, f) => Math.max(max, f.t?.time ?? 0), 0),
          amount: list.length === 1 && single ? `${formatUnits(single.units, single.decimals)} ${tokenName(single.token)}`.slice(0, 60) : undefined,
        };
      }),
    },
    snapshot: {
      // The latest observed activity dates the snapshot, so the same trace always
      // hashes to the same share id.
      takenAt: latest,
      analyzed: shared.length,
      transfers: shared.slice(0, MAX_TRANSFERS),
      tokens: tokenTotals(incoming, outgoing),
      poison: { addresses: groups.size, dust: found.attempts.length, attempts: [...groups.values()].slice(0, 40), sigs: [...found.hidden].slice(0, 400) },
    },
  };
}