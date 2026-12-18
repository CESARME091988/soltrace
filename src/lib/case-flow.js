import { amountText } from '@/lib/trace-insights';
import { transferLocator } from '@/lib/transfer-identity';
import { short, tokenName } from '@/lib/trace-model';

// The follow-the-money model: five columns, every node carrying the rows that
// prove it. Line thickness is value, a solid line is traced, a dashed one is not,
// and churn is one greyed node that never joins the main chain.

const sum = list => list.reduce((total, item) => total + (item.usd ?? 0), 0);
const rowsOf = entries => entries.map(entry => ({
  key: entry.key,
  signature: entry.signature,
  time: entry.time,
  amount: amountText(entry.units, entry.decimals, entry.token),
  usd: entry.usd,
  price: entry.price,
  token: entry.token,
  quantity: Number(entry.units) / 10 ** entry.decimals,
  memo: entry.memo ?? '',
  counterparty: entry.counterparty,
  inbound: entry.inbound,
}));
const hopRows = hops => hops.map(hop => ({
  key: hop.key,
  signature: hop.signature,
  time: hop.time,
  amount: amountText(hop.units, hop.decimals, hop.token),
  usd: hop.usd,
  price: hop.price,
  token: hop.token,
  quantity: Number(hop.units) / 10 ** hop.decimals,
  memo: '',
  counterparty: hop.crossChain?.dest?.address ?? hop.destAddress ?? '',
  bridge: hop.bridgeName ?? hop.bridge?.name ?? '',
}));

export function buildCaseFlow({ root, entries = [], bridged = [], deposits = [], labelFor, priced = null, churnPeers = null }) {
  const pricedFlow = !!priced?.summary && !!priced.chips;
  const historical = leg => {
    const chip = priced?.chips?.[transferLocator(leg)];
    return chip?.c !== 'unpriced' && chip?.s !== 'current' && Number.isFinite(chip?.v) ? chip : null;
  };
  entries = entries.map(entry => {
    const price = historical(entry);
    return { ...entry, price, usd: price?.v ?? null };
  });
  const churnSet = churnPeers instanceof Set ? churnPeers : new Set(churnPeers ?? []);
  const out = entries.filter(entry => !entry.inbound && !entry.churn && !churnSet.has(entry.counterparty));
  const inbound = entries.filter(entry => entry.inbound && !entry.churn && !churnSet.has(entry.counterparty));
  const churn = entries.filter(entry => entry.churn || churnSet.has(entry.counterparty));
  const directByLeg = new Map(out.map(entry => [transferLocator(entry), entry]));
  const excludedLegs = new Set(churn.map(transferLocator));
  const matchedBridges = new Map();
  const exits = bridged.filter(hop => hop.direction !== 'in').flatMap(hop => {
    const locator = transferLocator({ signature: hop.signature, legIndex: hop.transferIndex });
    const matched = !hop.ambiguous && hop.transferIndex != null;
    if (matched && excludedLegs.has(locator)) return [];
    const direct = matched ? directByLeg.get(locator) : null;
    // Only exact, nonduplicated transfer identities can add USD to a bridge route.
    if (direct && matchedBridges.has(locator)) return [];
    if (direct) matchedBridges.set(locator, hop.bridgeName ?? hop.bridge?.name ?? 'Bridge');
    return [{ ...hop, token: direct?.token ?? hop.token, units: direct?.units ?? hop.units, decimals: direct?.decimals ?? hop.decimals, price: direct?.price ?? null, usd: direct?.usd ?? null }];
  });
  const nodes = [];
  const links = [];

  // Sources: who funded the wallet, largest first, the tail folded into one node.
  const sourceGroups = new Map();
  for (const entry of inbound) {
    const group = sourceGroups.get(entry.counterparty) ?? [];
    group.push(entry);
    sourceGroups.set(entry.counterparty, group);
  }
  const sources = [...sourceGroups.entries()]
    .map(([address, list]) => ({ address, list, usd: sum(list) }))
    .sort((a, b) => b.usd - a.usd);
  const keptSources = sources.slice(0, 3);
  for (const source of keptSources) {
    nodes.push({
      id: `src:${source.address}`, column: 0, state: 'traced', value: source.usd, count: source.list.length,
      label: labelFor?.(source.address)?.entity ?? short(source.address),
      sub: `${source.list.length} in`, rows: rowsOf(source.list),
    });
  }
  const rest = sources.slice(3);
  if (rest.length) {
    const list = rest.flatMap(source => source.list);
    nodes.push({ id: 'src:other', column: 0, state: 'traced', value: sum(list), count: list.length, label: `${rest.length} other funders`, sub: `${list.length} in`, rows: rowsOf(list) });
  }

  const subject = { id: 'subject', column: 1, state: 'traced', value: sum([...inbound, ...out]), label: short(root), sub: 'gross direct movement', rows: rowsOf([...inbound, ...out]) };
  nodes.push(subject);

  const tokens = new Set(out.map(entry => entry.token));
  nodes.push({
    id: 'swaps', column: 2, state: 'traced', value: sum(out), count: out.length,
    label: 'Outbound activity', sub: `${tokens.size} asset${tokens.size === 1 ? '' : 's'}`, rows: rowsOf(out),
  });
  if (churn.length) {
    nodes.push({ id: 'churn', column: 2, state: 'churn', value: sum(churn), count: churn.length, label: 'Pass-through churn', sub: 'excluded', rows: rowsOf(churn) });
    links.push({ from: 'subject', to: 'churn', value: sum(churn), state: 'churn' });
  }

  // Exits: bridge programs, exchange deposits, then the wallets that took value.
  const depositSet = new Set(deposits.map(deposit => deposit.address));
  for (const entry of out) if (['cex_hot', 'cex_deposit'].includes(labelFor?.(entry.counterparty)?.category)) depositSet.add(entry.counterparty);
  const isBridge = entry => matchedBridges.has(transferLocator(entry));
  const bridgeGroups = new Map();
  for (const hop of exits) {
    const name = hop.bridgeName ?? hop.bridge?.name ?? 'Bridge';
    const group = bridgeGroups.get(name) ?? [];
    group.push(hop);
    bridgeGroups.set(name, group);
  }
  const destOfHop = new Map();
  for (const [name, hops] of bridgeGroups) {
    const resolved = hops.filter(hop => hop.crossChain?.dest);
    const id = `exit:${name}`;
    for (const hop of hops) destOfHop.set(hop.key, hop.crossChain?.dest ?? null);
    nodes.push({
      id, column: 3, value: sum(hops), count: hops.length, label: name,
      sub: `${hops.length} exit${hops.length === 1 ? '' : 's'}${resolved.length ? ` · ${resolved.length} traced` : ''}`,
      state: resolved.length ? 'traced' : 'unresolved',
      rows: hopRows(hops),
    });
    links.push({ from: 'swaps', to: id, value: sum(hops), state: resolved.length ? 'traced' : 'unresolved' });
  }

  const depositGroups = new Map();
  for (const entry of out) {
    if (!depositSet.has(entry.counterparty) || isBridge(entry)) continue;
    const group = depositGroups.get(entry.counterparty) ?? [];
    group.push(entry);
    depositGroups.set(entry.counterparty, group);
  }
  for (const [address, list] of depositGroups) {
    const id = `exit:deposit:${address}`;
    nodes.push({
      id, column: 3, value: sum(list), count: list.length,
      label: labelFor?.(address)?.entity ?? 'Exchange deposit',
      sub: 'Exchange outflow', state: 'traced', rows: rowsOf(list),
    });
    links.push({ from: 'swaps', to: id, value: sum(list), state: 'traced' });
  }

  const walletGroups = new Map();
  for (const entry of out) {
    if (depositSet.has(entry.counterparty) || isBridge(entry)) continue;
    const group = walletGroups.get(entry.counterparty) ?? [];
    group.push(entry);
    walletGroups.set(entry.counterparty, group);
  }
  const wallets = [...walletGroups.entries()]
    .map(([address, list]) => ({ address, list, usd: sum(list) }))
    .sort((a, b) => b.usd - a.usd);
  const tail = wallets.slice(3).flatMap(wallet => wallet.list);
  if (tail.length) {
    const id = 'exit:wallet:other';
    nodes.push({ id, column: 3, value: sum(tail), count: tail.length, label: 'Other wallets', sub: `${wallets.length - 3} wallets`, state: 'traced', rows: rowsOf(tail) });
    links.push({ from: 'swaps', to: id, value: sum(tail), state: 'traced' });
  }
  for (const wallet of wallets.slice(0, 3)) {
    const id = `exit:wallet:${wallet.address}`;
    nodes.push({
      id, column: 3, value: wallet.usd, count: wallet.list.length,
      label: labelFor?.(wallet.address)?.entity ?? short(wallet.address),
      sub: `${wallet.list.length} out`, state: 'traced', rows: rowsOf(wallet.list),
    });
    links.push({ from: 'swaps', to: id, value: wallet.usd, state: 'traced' });
  }

  // Destinations: the addresses the bridge lookup resolved, and one node for
  // everything it could not.
  const destGroups = new Map();
  const unresolved = [];
  for (const hop of exits) {
    const dest = hop.crossChain?.dest;
    if (!dest) { unresolved.push(hop); continue; }
    const id = `dest:${dest.chainId ?? dest.chainName}:${dest.address}`;
    const group = destGroups.get(id) ?? { dest, hops: [] };
    group.hops.push(hop);
    destGroups.set(id, group);
  }
  for (const [id, group] of destGroups) {
    const from = [...new Set(group.hops.map(hop => `exit:${hop.bridgeName ?? hop.bridge?.name ?? 'Bridge'}`))];
    nodes.push({
      id, column: 4, value: sum(group.hops), count: group.hops.length, state: 'traced',
      label: `${group.dest.chainName} ${group.dest.addressShort ?? short(group.dest.address)}`,
      sub: `${group.hops.length} exit${group.hops.length === 1 ? '' : 's'}`, rows: hopRows(group.hops),
    });
    for (const exitId of from) {
      const legs = group.hops.filter(hop => `exit:${hop.bridgeName ?? hop.bridge?.name ?? 'Bridge'}` === exitId);
      links.push({ from: exitId, to: id, value: sum(legs), rows: hopRows(legs), count: legs.length, state: 'traced' });
    }
  }
  if (unresolved.length) {
    nodes.push({
      id: 'dest:unresolved', column: 4, value: sum(unresolved), count: unresolved.length, state: 'unresolved',
      label: 'Unresolved', sub: `${unresolved.length} destination${unresolved.length === 1 ? '' : 's'} unknown`, rows: hopRows(unresolved),
    });
    for (const name of new Set(unresolved.map(hop => hop.bridgeName ?? hop.bridge?.name ?? 'Bridge'))) {
      const legs = unresolved.filter(hop => (hop.bridgeName ?? hop.bridge?.name ?? 'Bridge') === name);
      links.push({ from: `exit:${name}`, to: 'dest:unresolved', value: sum(legs), rows: hopRows(legs), count: legs.length, state: 'unresolved' });
    }
  }

  links.push({ from: 'subject', to: 'swaps', value: sum(out), state: 'traced' });
  for (const node of nodes.filter(item => item.column === 0)) links.push({ from: node.id, to: 'subject', value: node.value, state: 'traced' });

  // One scale for every line, and a count-based fallback when nothing is priced.
  const magnitude = link => pricedFlow ? link.value : link.count ?? nodes.find(node => node.id === (link.to === 'subject' ? link.from : link.to))?.count ?? 0;
  const scale = Math.max(0.01, ...links.filter(link => link.state !== 'churn').map(magnitude));
  const weight = link => 1.2 + 12.8 * Math.sqrt(Math.min(1, magnitude(link) / scale));

  const byId = new Map(nodes.map(node => [node.id, node]));
  const observed = entries.filter(entry => entry.time > 0);
  const covered = observed.filter(entry => entry.price).length;
  const gecko = observed.filter(entry => ['coin_history', 'pool_ohlcv'].includes(entry.price?.s)).length;
  return {
    nodes, pricedFlow, coverage: { total: observed.length, covered, gecko, stale: !!priced?.stale },
    links: links.map(link => {
      const from = byId.get(link.from);
      const to = byId.get(link.to);
      return { ...link, id: `${link.from}→${link.to}`, label: `${from.id === 'subject' ? 'Subject wallet' : from.label} → ${to.id === 'subject' ? 'Subject wallet' : to.label}`,
        rows: link.rows ?? (to.id === 'subject' ? from.rows : to.rows), width: link.state === 'churn' ? 2 : weight(link) };
    }),
    outbound: rowsOf(out).filter(row => row.usd != null && row.time > 0),
    routes: Object.fromEntries(out.map(entry => [entry.key, matchedBridges.get(transferLocator(entry)) ?? (depositSet.has(entry.counterparty) ? 'CEX' : 'Wallets')])),
    tokenSummary: [...tokens].map(tokenName),
  };
}