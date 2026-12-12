import { formatUnits } from '@/components/Amount';
import { grokWalletUrl, stampUtc } from '@/lib/grok-bot';
import { isStable } from '@/lib/trace-insights';
import { tokenName } from '@/lib/trace-model';

const entityName = (labelFor, address) => labelFor?.(address)?.entity ?? '';

// Everything the brief and the JSON snapshot need, read from the trace that is
// already on screen. Nothing here fetches or publishes anything.
export function buildGrokContext({ view, findings, entries = [], hops = [], labelFor, name, partial }) {
  let funding = null;
  const mints = new Map();
  for (const [address, flows] of findings.peers) {
    for (const dir of ['in', 'out']) {
      for (const item of flows[dir]) {
        if (item.token !== 'SOL' && !isStable(item.token) && String(item.token).length >= 32) {
          mints.set(item.token, (mints.get(item.token) ?? 0) + 1);
        }
        if (dir !== 'in' || !(item.t.time > 0)) continue;
        if (!funding || item.t.time < funding.time) {
          funding = {
            address,
            label: entityName(labelFor, address),
            time: item.t.time,
            at: stampUtc(item.t.time),
            amount: `${formatUnits(item.units, item.decimals)} ${tokenName(item.token)}`,
          };
        }
      }
    }
  }

  const clusters = [...findings.peers]
    .map(([address, flows]) => ({
      address,
      label: entityName(labelFor, address),
      category: labelFor?.(address)?.category ?? '',
      count: flows.in.length + flows.out.length,
      inbound: flows.in.length,
      outbound: flows.out.length,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const destinations = new Map();
  for (const hop of hops) {
    if (hop.direction === 'in' || !hop.crossChain?.dest) continue;
    const dest = hop.crossChain.dest;
    const key = `${dest.chainName}:${dest.address}`;
    const existing = destinations.get(key);
    if (existing) { existing.exits += 1; continue; }
    destinations.set(key, {
      bridge: hop.bridgeName ?? '',
      chain: dest.chainName,
      address: dest.address,
      amount: `${formatUnits(hop.units, hop.decimals)} ${tokenName(hop.token)}`,
      signature: hop.signature,
      exits: 1,
    });
  }

  const flows = [...entries]
    .slice(0, 60)
    .reverse()
    .map(entry => ({
      time: entry.time,
      at: stampUtc(entry.time),
      direction: entry.inbound ? 'in' : 'out',
      amount: `${formatUnits(entry.units, entry.decimals)} ${tokenName(entry.token)}`,
      token: entry.token,
      counterparty: entry.counterparty,
      label: entry.label?.entity ?? '',
      signature: entry.signature,
    }));

  return {
    wallet: view.root,
    name: name || '',
    label: entityName(labelFor, view.root),
    tokenCA: [...mints].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
    url: grokWalletUrl(view.root),
    stats: {
      pages: view.pages,
      transactions: view.rows.length,
      partial: !!partial || view.remaining > 0,
    },
    funding: funding ? {
      address: funding.address,
      label: funding.label,
      at: funding.at,
      amount: funding.amount,
    } : null,
    clusters,
    bridges: [...destinations.values()].slice(0, 6),
    flows,
  };
}