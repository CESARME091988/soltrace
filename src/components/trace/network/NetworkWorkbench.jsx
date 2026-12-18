import { useEffect, useMemo, useState } from 'react';
import NetworkStage from '@/components/trace/network/NetworkStage';
import { buildNetworkGraph } from '@/lib/network-graph';
import { bridges as bridgeCatalogue } from '@/lib/bridges';
import {
  DEFAULT_FILTERS, FILTER_OPTIONS, LABEL_MODES, SIZE_MODES, WALLET_LIMITS, networkView,
} from '@/lib/network-view';
import '@/components/trace/network/workbench.css';

// The workspace's Network module.
//
// It draws with the same canvas, layout and camera as the active investigation,
// and adds the controls a full investigation needs: a wallet limit per direction,
// label density, the node-size metric and evidence filters. Nothing analytical is
// computed here: the population comes from the adapter, the value from the
// reconciled pricing run, and the selection from the report that owns it.
export default function NetworkWorkbench({
  view, peers, bridged = [], labelFor, priced, lookalikes = [], selected, onSelect, onEvmWallet, onSection, transactionsAnalyzed, bridgeSummary,
}) {
  const [limit, setLimit] = useState(15);
  const [labelMode, setLabelMode] = useState('smart');
  const [sizeBy, setSizeBy] = useState('transfers');
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  // The stage's own selection follows the report's, but a group can be opened
  // without pretending it is a wallet.
  const [own, setOwn] = useState(selected ?? null);
  useEffect(() => { setOwn(selected ?? null); }, [selected]);

  // Programs and token mints seen in the trace: infrastructure, not
  // counterparties, so they only appear when the reader asks for them.
  const infra = useMemo(() => {
    const programs = new Set(bridgeCatalogue.flatMap(bridge => bridge.programs ?? []));
    const mints = new Set();
    for (const row of view.rows) {
      for (const program of row.programs ?? []) programs.add(program);
      for (const flow of row.transfers) if (flow.token && flow.token !== 'SOL') mints.add(flow.token);
    }
    return new Set([...programs, ...mints]);
  }, [view.rows]);

  // The adapter's own output: address-keyed wallets, one edge per observed
  // direction, dollars only where the pricing run supplied them.
  const graph = useMemo(() => buildNetworkGraph({
    root: view.root,
    peers,
    labelFor,
    priced: priced?.summary ? (priced.counterparties ?? []) : null,
  }), [view.root, peers, labelFor, priced]);

  // Bridge exits and resolved cross-chain destinations are evidence the peer map
  // does not hold, so they are added as their own nodes with the direction the
  // hop recorded.
  const extra = useMemo(() => {
    const nodes = new Map();
    for (const hop of bridged) {
      const inbound = hop.direction === 'in';
      const chain = inbound
        ? (hop.sourceChain || '')
        : (hop.crossChain?.dest?.chainName || hop.destChain || hop.order?.chainName || '');
      const id = chain ? `bridge:${hop.bridge.id}:${chain}` : `bridge:${hop.bridge.id}`;
      const current = nodes.get(id) ?? {
        id,
        address: id,
        kind: 'bridge',
        direction: inbound ? 'in' : 'out',
        inCount: 0,
        outCount: 0,
        count: 0,
        txCount: 0,
        label: chain ? (inbound ? `${chain} → ${hop.bridge.name}` : `${hop.bridge.name} → ${chain}`) : hop.bridge.name,
        classification: 'bridge',
      };
      current.count += 1;
      current.txCount += 1;
      if (inbound) current.inCount += 1; else current.outCount += 1;
      current.direction = current.inCount && current.outCount ? 'both' : inbound ? 'in' : 'out';
      nodes.set(id, current);
    }
    // A destination the bridge lookup resolved keeps its own node, so the reader
    // can open that wallet without leaving the network.
    for (const hop of bridged) {
      const dest = hop.crossChain?.dest;
      if (!dest) continue;
      const id = `evm:${dest.chainId}:${dest.address}`;
      if (nodes.has(id)) continue;
      nodes.set(id, {
        id,
        address: dest.address,
        kind: 'destination',
        direction: 'out',
        inCount: 0,
        outCount: 1,
        count: 1,
        txCount: 1,
        label: `${dest.chainName} · ${dest.addressShort ?? dest.address.slice(0, 6)}`,
        classification: 'bridge',
      });
    }
    return [...nodes.values()];
  }, [bridged]);

  const population = useMemo(() => {
    const flagged = new Set(lookalikes);
    return [
      ...graph.nodes.map(node => ({ ...node, review: flagged.has(node.address) || node.classification === 'scam' })),
      ...extra,
    ];
  }, [graph, extra, lookalikes]);

  const model = useMemo(() => networkView({
    graph: { ...graph, nodes: population },
    filters,
    limit,
    sizeBy,
    labelMode,
    selected: own,
    lookalikes,
    infra,
  }), [graph, population, filters, limit, sizeBy, labelMode, own, lookalikes, infra]);

  const pick = id => {
    if (!id) { setOwn(null); onSelect(null); return; }
    if (String(id).startsWith('cluster-')) { setOwn(id); return; }
    if (String(id).startsWith('evm:')) {
      const [, chainId, address] = String(id).split(':');
      onEvmWallet?.({ chainId: Number(chainId), address });
      return;
    }
    if (String(id).startsWith('bridge:')) { onSection?.('bridges'); return; }
    setOwn(id);
    onSelect(id);
  };

  const toggle = id => setFilters(current => ({ ...current, [id]: !current[id] }));
  const valueReady = graph.hasValue;

  return <div className="nw" aria-label="Network controls">
    <div className="nw-toolbar">
      <fieldset className="nw-group">
        <legend>Wallets</legend>
        {WALLET_LIMITS.map(option => <button key={option.id} type="button" aria-pressed={limit === option.id}
          title={`${option.label}. Inbound and outbound relationships are ranked separately.`}
          onClick={() => setLimit(option.id)}>{option.short}</button>)}
      </fieldset>
      <fieldset className="nw-group">
        <legend>Labels</legend>
        {LABEL_MODES.map(option => <button key={option.id} type="button" aria-pressed={labelMode === option.id}
          onClick={() => setLabelMode(option.id)}>{option.label}</button>)}
      </fieldset>
      <fieldset className="nw-group">
        <legend>Node size</legend>
        {SIZE_MODES.map(option => <button key={option.id} type="button" aria-pressed={sizeBy === option.id}
          disabled={option.id === 'value' && !valueReady}
          title={option.id === 'value' && !valueReady ? 'No priced transfer in this investigation yet, so value cannot size a node.' : option.label}
          onClick={() => setSizeBy(option.id)}>{option.label}</button>)}
      </fieldset>
      <fieldset className="nw-group nw-group--filters">
        <legend>Filters</legend>
        {FILTER_OPTIONS.map(option => <button key={option.id} type="button" aria-pressed={!!filters[option.id]}
          onClick={() => toggle(option.id)}>{option.label}</button>)}
      </fieldset>
    </div>

    <div className="nw-stage">
      <NetworkStage
        graph={{
          ...graph,
          // The whole population travels to the stage, so a wallet hidden by the
          // limit can still be promoted; only `drawn` reaches the canvas.
          nodes: population,
          counts: { ...graph.counts, ...model.counts },
        }}
        drawn={model.nodes}
        all={model.all}
        labelIds={model.labelIds}
        limit={model.limit}
        sizeControl={false}
        selected={own}
        onSelect={pick}/>
    </div>

    <p className="nw-note">
      {transactionsAnalyzed != null && `Transactions analyzed: ${transactionsAnalyzed}. `}
      {bridgeSummary?.detected > 0 && `${bridgeSummary.resolved} bridge destinations identified. `}
      {model.fallbackSized > 0
        ? `${model.fallbackSized} ${model.fallbackSized === 1 ? 'wallet has' : 'wallets have'} no priced transfer, so ${model.fallbackSized === 1 ? 'it is' : 'they are'} sized by transfer count. `
        : ''}
      {model.counts.limited > 0
        ? `${model.counts.limited} more ${model.counts.limited === 1 ? 'wallet is' : 'wallets are'} outside the current wallet limit. `
        : ''}
      Display settings never change the investigation: the figures above and the evidence list keep the full population.
    </p>
  </div>;
}