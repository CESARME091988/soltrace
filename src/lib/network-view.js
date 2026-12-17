// What the network draws, and nothing more.
//
// The population is decided once, by the adapter, from the retrieved transfers.
// This module only chooses which of those wallets the canvas shows, how large
// each one is drawn, and which of them carry a label. A display filter can hide a
// wallet from the canvas; it can never remove it from the investigation, from the
// evidence list or from any figure the workspace prints, and no setting here adds
// a wallet that was not retrieved.
import { sizeOf } from '@/lib/network-graph';

// The wallet limit is per direction, because a wallet's inbound and outbound
// relationships are two different populations: fifteen of each is a balanced
// view, fifteen in total would let one direction crowd out the other.
export const WALLET_LIMITS = [
  { id: 15, label: 'Top 15 per direction', short: 'Top 15' },
  { id: 30, label: 'Top 30 per direction', short: 'Top 30' },
  { id: 0, label: 'All counterparties', short: 'All' },
];

export const LABEL_MODES = [
  { id: 'smart', label: 'Smart' },
  { id: 'top', label: 'Top 15' },
  { id: 'all', label: 'All' },
  { id: 'off', label: 'Off' },
];

export const SIZE_MODES = [
  { id: 'transfers', label: 'Transfers' },
  { id: 'transactions', label: 'Transactions' },
  { id: 'value', label: 'Historical USD' },
];

// Every filter is an inclusion test on evidence the adapter already holds.
// Direction filters are independent toggles so a reader can isolate one side.
export const DEFAULT_FILTERS = {
  in: true,
  out: true,
  both: true,
  recognised: false,
  programs: false,
  bridges: false,
  review: false,
};

export const FILTER_OPTIONS = [
  { id: 'in', label: 'Incoming' },
  { id: 'out', label: 'Outgoing' },
  { id: 'both', label: 'Bidirectional' },
  { id: 'recognised', label: 'Recognised entities' },
  { id: 'programs', label: 'Programs & token accounts' },
  { id: 'bridges', label: 'Bridge-related' },
  { id: 'review', label: 'Review flags' },
];

const directionOn = (node, filters) => {
  if (node.direction === 'in') return filters.in;
  if (node.direction === 'out') return filters.out;
  if (node.direction === 'both') return filters.both;
  // A relationship whose direction the legs do not establish is never hidden by a
  // direction toggle alone: the reader has not filtered it out, it is unknown.
  return filters.in || filters.out || filters.both;
};

// `infra` is the set of program ids and token mints seen in the trace. They are
// infrastructure rather than counterparties, so they stay out of the network
// until the reader asks for them.
export function passesFilters(node, filters = DEFAULT_FILTERS, { lookalikes = null, infra = null } = {}) {
  if (!directionOn(node, filters)) return false;
  if (filters.recognised && !node.label) return false;
  if (filters.bridges && !(node.classification === 'bridge' || node.kind === 'bridge')) return false;
  if (filters.review && !(node.review || (lookalikes && lookalikes.has(node.address)))) return false;
  if (!filters.programs) {
    if (infra && infra.has(node.address)) return false;
    if (node.classification === 'protocol' || node.classification === 'dex_pool') return false;
  }
  return true;
}

// Reconciled historical value ranks first when it exists; transfer count is the
// fallback, so a wallet is never ranked as worth nothing for lack of a price.
const rankValue = node => (typeof node.usd === 'number' ? node.usd : -1);
const byRank = (a, b) => rankValue(b) - rankValue(a)
  || (b.count ?? 0) - (a.count ?? 0)
  || String(a.address ?? a.id).localeCompare(String(b.address ?? b.id), 'en');

export function limitPerDirection(nodes, limit = 15) {
  if (!limit || limit <= 0) return [...nodes].sort(byRank);
  const chosen = new Map();
  for (const node of [...nodes].filter(item => item.inCount > 0).sort(byRank).slice(0, limit)) chosen.set(node.id, node);
  for (const node of [...nodes].filter(item => item.outCount > 0).sort(byRank).slice(0, limit)) chosen.set(node.id, node);
  return [...chosen.values()].sort(byRank);
}

// Node size is a bounded logarithmic scale over the population actually drawn, so
// the largest counterparty stays a fraction of the subject instead of becoming
// the picture. An unpriced wallet under the value metric falls back to its
// transfer count and is reported as such, never sized as zero.
export function sizeNodes(nodes, sizeBy = 'transfers') {
  const values = nodes
    .map(node => sizeOf(node, sizeBy))
    .filter(value => typeof value === 'number' && value > 0);
  const max = values.length ? Math.max(...values) : 0;
  return nodes.map(node => {
    const raw = sizeOf(node, sizeBy);
    const fellBack = raw === null;
    const value = fellBack ? sizeOf(node, 'transfers') : raw;
    const share = max > 0 && typeof value === 'number' ? Math.log1p(Math.max(0, value)) / Math.log1p(max) : 0;
    return { ...node, size: 1 + 24 * share, sizedBy: fellBack ? 'transfers' : sizeBy };
  });
}

// Which wallets print a name. Smart labels always keep the subject, the selected
// wallet, recognised entities, bridge relationships and flagged evidence, then
// fill the remaining room with the largest relationships. The canvas drops any
// label that would collide, so this only decides priority.
export function labelSet({ nodes = [], mode = 'smart', selected = null, cap = 24 } = {}) {
  if (mode === 'off') return new Set();
  if (mode === 'all') return new Set(nodes.map(node => node.id));
  if (mode === 'top') return new Set([...nodes].sort(byRank).slice(0, 15).map(node => node.id));
  const ids = new Set();
  if (selected) ids.add(selected);
  const tier = node => {
    if (node.id === selected) return 0;
    if (node.label) return 1;
    if (node.classification === 'bridge' || node.kind === 'bridge') return 2;
    if (node.review) return 3;
    if (typeof node.usd === 'number') return 4;
    return 5;
  };
  for (const node of [...nodes].sort((a, b) => tier(a) - tier(b) || byRank(a, b))) {
    if (ids.size >= cap) break;
    ids.add(node.id);
  }
  return ids;
}

// A bridge or destination context node is evidence about a route, never a wallet
// the trace retrieved. The two populations are counted apart so a context node can
// never inflate a counterparty total.
const isContextNode = node => node.kind === 'bridge' || node.kind === 'destination'
  || String(node.id).startsWith('bridge:') || String(node.id).startsWith('evm:');

export function networkView({
  graph = null, filters = DEFAULT_FILTERS, limit = 15, sizeBy = 'transfers',
  labelMode = 'smart', selected = null, lookalikes = [], infra = null,
} = {}) {
  const population = graph?.nodes ?? [];
  const context = { lookalikes: new Set(lookalikes ?? []), infra };
  // The direct counterparties the trace retrieved, and the context nodes the
  // workspace adds for reading. Only the first is a wallet population.
  const direct = population.filter(node => !isContextNode(node));
  const contextNodes = population.filter(node => isContextNode(node));
  const kept = direct.filter(node => passesFilters(node, filters, context));
  const drawn = limitPerDirection(kept, limit);
  const nodes = sizeNodes([...drawn, ...contextNodes], sizeBy);
  return {
    nodes,
    // Every retrieved direct counterparty exactly once, whatever the display
    // settings hide. The complete evidence list reads this, never `nodes`.
    all: [...direct].sort(byRank),
    labelIds: labelSet({ nodes, mode: labelMode, selected }),
    // The stage groups whatever is left above its own drawing cap, so this is the
    // count it may group, not a wallet that was dropped.
    limit: Math.max(1, nodes.length),
    counts: {
      // The four direct categories are mutually exclusive and reconcile to
      // discovered: displayed + limited + excluded = discovered.
      discovered: direct.length,
      filtered: kept.length,
      excluded: direct.length - kept.length,
      limited: kept.length - drawn.length,
      displayed: drawn.length,
      // Context is printed on its own line and never added to a wallet total.
      context: contextNodes.length,
      bridgeContext: contextNodes.filter(node => node.kind === 'bridge' || String(node.id).startsWith('bridge:')).length,
      destinationContext: contextNodes.filter(node => node.kind === 'destination' || String(node.id).startsWith('evm:')).length,
    },
    fallbackSized: sizeBy === 'value' ? nodes.filter(node => node.sizedBy !== sizeBy).length : 0,
  };
}