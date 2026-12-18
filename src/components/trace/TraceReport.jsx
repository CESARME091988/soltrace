import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { traceFindings } from '@/lib/trace-findings';
import ShareReport from '@/components/share/ShareReport';
import TracePdfDownload from '@/components/trace/TracePdfDownload';
import { useWalletBalances } from '@/hooks/useWalletBalances';
import useLabelBook from '@/hooks/useLabelBook';
import TraceFindings from '@/components/trace/TraceFindings';
import TraceWindowNote from '@/components/trace/TraceWindowNote';
import WalletChronology from '@/components/trace/WalletChronology';
import { observedRange, traceScope } from '@/lib/trace-scope';
import { dayKey, zoneLabel, clockText, ZONE_OPTIONS } from '@/lib/trace-time';
import { traceDepthLabel, tokenName, short } from '@/lib/trace-model';
import { buildVerdict, keyMoments, openLeads, nextSteps } from '@/lib/case-verdict';
import { buildCaseFlow } from '@/lib/case-flow';
import { afterReplay, replayEdgeTotals, replayEventsFor } from '@/lib/case-flow-replay';
import Verdict from '@/components/trace/casefile/Verdict';
import MoneyFlowHero from '@/components/trace/casefile/MoneyFlowHero';
import FlowDrawer from '@/components/trace/casefile/FlowDrawer';
import Chapter from '@/components/trace/casefile/Chapter';
import ChapterNav from '@/components/trace/casefile/ChapterNav';
import AutoPrice from '@/components/trace/casefile/AutoPrice';
import CounterpartyBars from '@/components/trace/overview/CounterpartyBars';
import BridgeVerifyForm from '@/components/trace/BridgeVerifyForm';
import '@/components/trace/casefile/casefile.css';
import DocIdentity from '@/components/workspace/DocIdentity';
import TraceHoldings from '@/components/trace/TraceHoldings';
import TraceHistory from '@/components/trace/TraceHistory';
import { destinationSummary } from '@/lib/bridge-destination';
import { markChurn } from '@/lib/pass-through';
import { withMemoText } from '@/lib/trace-memo';
import TraceCounterparties from '@/components/trace/TraceCounterparties';
import NetworkWorkbench from '@/components/trace/network/NetworkWorkbench';
import TraceTransfers from '@/components/trace/TraceTransfers';
import TraceSignals from '@/components/trace/TraceSignals';
import TraceBridges from '@/components/trace/TraceBridges';
import TraceTimeline from '@/components/trace/TraceTimeline';
import CasePanel from '@/components/trace/CasePanel';
import TraceCaseExport from '@/components/trace/TraceCaseExport';
import { bridgeTotals, likelyDeposits, poisoning, withoutRows, buildTimeline, largestFlows, timelineGaps, tradedMints, usdValue, formatUsd, amountText } from '@/lib/trace-insights';
import { bridgeHops, applyEnrichment, outboundHops, inboundHops } from '@/lib/bridge-hops';
import useBridgeEnrichment from '@/hooks/useBridgeEnrichment';
import { counterpartyForwarding } from '@/lib/trace-forwarding';
import { buildCaseReport } from '@/lib/case-report';
import { getCaseData, saveCaseFile, addCaseEvent, deleteCaseEvent } from '@/lib/case-data';
import { getTokenSymbols, getValueMoved } from '@/lib/value-moved';
import ValueMovedCard from '@/components/trace/ValueMovedCard';
import PricedTransfersTable from '@/components/trace/PricedTransfersTable';
import { addPrivateLabel, deletePrivateLabel } from '@/lib/labels';
import { getSolPrice } from '@/lib/prices';
import '@/components/trace/insights.css';
import '@/components/trace/cross-chain.css';
import useCrossChain from '@/hooks/useCrossChain';
import useEvmWallet from '@/hooks/useEvmWallet';
import { applyCrossChain, crossChainTimelineEntries } from '@/lib/cross-chain';
import EvmWalletDrawer from '@/components/trace/EvmWalletDrawer';
import { useGrokBot } from '@/components/grok/GrokBotProvider';
import { buildGrokContext } from '@/lib/grok-context';
import { useFeedback } from '@/components/feedback/FeedbackProvider';
import { Bot } from 'lucide-react';
import TraceNarrator from '@/components/trace-guide/TraceNarrator';
import TraceTransactionPanel from '@/components/trace/TraceTransactionPanel';
import { selectTransfer as selectTransferLeg } from '@/lib/transfer-select';
import useLiveNarration from '@/hooks/useLiveNarration';
import OverviewDashboard from '@/components/trace/overview/OverviewDashboard';
import { counterpartyRanking, overviewActivity, overviewSentences, overviewSignals, overviewValue } from '@/lib/overview-model';
import { metricById } from '@/lib/financial-metrics';
import { financialCoverage } from '@/lib/financial-coverage';
import { transferLocator } from '@/lib/transfer-identity';

const sources = [
  'Finalized Solana transactions read through Helius. Nothing beyond the retrieved pages is inferred.',
  'Entity labels combine a curated public table with labels you add privately. A label is an attribution from its listed source, not a finding of this trace.',
  'Current balances are read from Solana mainnet at the time shown in Holdings and are separate from historical transfers.',
  'An association in a transaction does not establish ownership of a wallet.',
];

export default function TraceReport(props) {
  const view = useMemo(() => ({ ...props.view, rows: props.view.rows.map(withMemoText) }), [props.view]);
  return <TraceReportContent key={view.root} {...props} view={view}/>;
}

function TraceReportContent({ reportRef, view, busy, wait, onResume, onTrace, canResume, pdfAllowed, graphAllowed, tier, investigationId, name, readOnly, modules, onGuideContext, onSelection, onPriced, onLive, onDestinations, value, pricedApi }) {
  const balances = useWalletBalances({ wallet: view.root });
  const { labels, labelFor } = useLabelBook();
  const queryClient = useQueryClient();
  const solPrice = useQuery({ queryKey: ['sol-price'], queryFn: () => getSolPrice(), staleTime: 600000, retry: false });
  const caseQuery = useQuery({ queryKey: ['case-data', investigationId], queryFn: () => getCaseData({ data: { investigationId } }), enabled: !!investigationId, staleTime: 30000, retry: false });
  // Value moved stays absent (and the document unchanged) until an investigation is priced.
  // A published copy carries its pricing with it, so a viewer reads the same
  // figures without a request and without the owner's records.
  const ownsValue = value === undefined;
  const valueQuery = useQuery({ queryKey: ['value-moved', investigationId], queryFn: () => getValueMoved({ data: { investigationId } }), enabled: !!investigationId && ownsValue, staleTime: 0, refetchOnMount: 'always', retry: 2 });
  // The figures are written by the run that just finished, so a single refetch can
  // arrive before the record carries them. Reading until the summary appears lets
  // the panel settle on its own instead of staying on the unpriced state.
  const refreshPriced = async () => {
    if (!investigationId) return;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = await valueQuery.refetch();
      if (result.data?.summary) return true;
      if (result.data?.error === 'not_found') return false;
      await new Promise(resolve => setTimeout(resolve, 900));
    }
  };
  const priced = ownsValue ? (valueQuery.data ?? null) : value;
  // A price belongs to one transfer leg, so the lookup is that leg's own locator
  // (its signature plus its index inside the transaction). An address pair is not
  // an identity: one transaction can carry several legs between the same wallets.
  const priceFor = useMemo(() => {
    const chips = priced?.chips;
    if (!chips) return null;
    return row => chips[transferLocator({
      signature: row.signature ?? row.sig,
      hopIndex: row.hopIndex ?? row.hop_index ?? row.legIndex,
    })] ?? null;
  }, [priced]);
  const saveCase = useServerFn(saveCaseFile);
  const addEvent = useServerFn(addCaseEvent);
  const removeEvent = useServerFn(deleteCaseEvent);
  const addLabel = useServerFn(addPrivateLabel);
  const removeLabel = useServerFn(deletePrivateLabel);
  const [saving, setSaving] = useState(false);
  const [destinations, setDestinations] = useState({});
  const [caseDraft, setCaseDraft] = useState(null);
  // A destination picked in the value sankey filters the priced transfers table.
  const [valueFilter, setValueFilter] = useState(null);
  // A wallet picked in the priced table focuses the money flow graph.
  const [moneyFocus, setMoneyFocus] = useState(null);
  const [replayTime, setReplayTime] = useState(null);
  const [timelineJump, setTimelineJump] = useState(0);
  const grokBot = useGrokBot();
  // The feedback form offers this wallet as optional context while a trace is open.
  const { setTrace: setFeedbackTrace } = useFeedback();
  useEffect(() => {
    setFeedbackTrace(view.root);
    return () => setFeedbackTrace(null);
  }, [view.root, setFeedbackTrace]);

  const poisoned = useMemo(() => poisoning(view), [view]);
  const clean = useMemo(() => withoutRows(view, poisoned.hidden), [view, poisoned]);
  const full = useMemo(() => traceFindings(clean), [clean]);
  const [day, setDay] = useState(null);
  // UTC everywhere unless the reader asks for local time; every label says which.
  const [zone, setZone] = useState('utc');
  // One list the whole document counts from, so the header, the history bars and
  // the chronology can never disagree on a total, a range or an active day.
  const scope = useMemo(() => traceScope(view, { zone, poisoned }), [view, zone, poisoned]);
  const scoped = useMemo(() => day ? { ...clean, rows: clean.rows.filter(row => dayKey(row.time, zone) === day) } : clean, [clean, day, zone]);
  const findings = useMemo(() => day ? traceFindings(scoped) : full, [full, scoped, day]);
  // The Timing card and the transfer history print this one range.
  const range = useMemo(() => observedRange(findings.peers, zone), [findings.peers, zone]);
  // The History bars read the same transfer list, taken before the day filter so
  // choosing a day never collapses the chart.
  const fullRange = useMemo(() => observedRange(full.peers, zone), [full.peers, zone]);
  // One transaction is counted once on the day it happened: the day buckets come
  // from the same transaction list as the header total, so no day can ever exceed
  // the number of transactions analysed.
  const historyDays = scope.days;
  const historyPeak = historyDays.reduce((best, item) => (item.count > (best?.count ?? -1) ? item : best), null);
  // The transfers table keeps the poisoning rows so the toggle can reveal them.
  const allPeers = useMemo(() => traceFindings(view).peers, [view]);
  const tablePeers = useMemo(() => day
    ? traceFindings({ ...view, rows: view.rows.filter(row => dayKey(row.time, zone) === day) }).peers
    : allPeers, [view, day, zone, allPeers]);
  // Detection runs on the dust-filtered rows; destination details resolve in
  // the background and never block the document.
  const hops = useMemo(() => bridgeHops(clean, { hidden: poisoned.hidden }), [clean, poisoned]);
  // Only the newest hops resolve automatically; older ones wait for a request.
  const [enrichCap, setEnrichCap] = useState(50);
  const bridgeLookup = useBridgeEnrichment(hops, enrichCap);
  const allHops = useMemo(() => applyEnrichment(hops, bridgeLookup.rows), [hops, bridgeLookup.rows]);
  const bridged = useMemo(() => outboundHops(allHops), [allHops]);
  const bridgedIn = useMemo(() => inboundHops(allHops), [allHops]);
  const bridgeSum = useMemo(() => bridgeTotals(bridged), [bridged]);
  // Cross-chain follow-up. With no outbound bridge hops the queue is empty, so a
  // Solana-only trace makes no extra requests and renders as before.
  const crossChainReference = useMemo(() => [view.root, ...[...full.peers.keys()].slice(0, 10)], [view.root, full]);
  const crossChainState = useCrossChain(bridged, crossChainReference);
  const linkedHops = useMemo(
    () => applyCrossChain(allHops, crossChainState.rows, crossChainState.wallets),
    [allHops, crossChainState.rows, crossChainState.wallets],
  );
  const linkedBridged = useMemo(() => outboundHops(linkedHops), [linkedHops]);
  // One bridge scope for every surface: what was detected, and how many
  // destinations the lookup actually resolved.
  const bridgeSummary = useMemo(() => destinationSummary(linkedHops), [linkedHops]);
  const crossChainTimeline = useMemo(
    () => crossChainTimelineEntries(linkedBridged, crossChainState.wallets),
    [linkedBridged, crossChainState.wallets],
  );
  const evmWallet = useEvmWallet(crossChainReference);
  const readForwarding = useServerFn(counterpartyForwarding);
  const forwardingTargets = useMemo(() => {
    const price = solPrice.data ?? null;
    return [...full.peers]
      .filter(([address, flows]) => flows.out.length && !['cex_hot', 'cex_deposit', 'bridge'].includes(labelFor(address)?.category))
      .map(([address, flows]) => ({
        address,
        since: Math.min(...flows.out.map(f => f.t.time)),
        usd: flows.out.reduce((sum, f) => sum + (usdValue(f.token, f.units, f.decimals, price) ?? 0), 0),
      }))
      .filter(target => target.usd >= 1000)
      .sort((a, b) => b.usd - a.usd)
      .slice(0, 6)
      .map(({ address, since }) => ({ address, since }));
  }, [full, labelFor, solPrice.data]);
  const forwardingQuery = useQuery({
    queryKey: ['counterparty-forwarding', view.root, forwardingTargets.map(target => target.address).join(',')],
    queryFn: () => readForwarding({ data: { targets: forwardingTargets } }),
    enabled: forwardingTargets.length > 0,
    staleTime: Infinity,
    retry: false,
  });
  const forwarding = useMemo(() => new Map(Object.entries(forwardingQuery.data?.rows ?? {})), [forwardingQuery.data]);
  const deposits = useMemo(() => likelyDeposits(clean, labelFor, forwarding, solPrice.data ?? null), [clean, labelFor, forwarding, solPrice.data]);
  const timeline = useMemo(() => buildTimeline(clean, labelFor, solPrice.data ?? null), [clean, labelFor, solPrice.data]);
  // A pass-through leg moves value through the wallet without keeping any of it.
  // The matched legs are tagged, and every counterparty they involve is held out
  // of the rankings and the largest-flow lines, so a round trip can never read as
  // an exit or as the biggest movement in the file.
  const churn = useMemo(() => markChurn(timeline), [timeline]);
  const entries = useMemo(() => timeline.map(entry => (churn.keys.has(entry.key) ? { ...entry, churn: true } : entry)), [timeline, churn]);
  const churnPeers = churn.peers;
  const largest = useMemo(() => largestFlows(entries.filter(entry => !entry.churn && !churnPeers.has(entry.counterparty))), [entries, churnPeers]);
  // Memos the subject signed itself. A memo in a transaction that moved no token
  // is still the wallet's own statement, so it is listed even with no leg.
  const memos = useMemo(() => view.rows
    .filter(row => row.memo && !row.failed)
    .map(row => ({ signature: row.sig, time: row.time, memo: row.memo, bySubject: row.bySubject === true }))
    .sort((a, b) => b.time - a.time), [view]);
  const gaps = useMemo(() => timelineGaps(entries, labelFor), [entries, labelFor]);
  const caseFile = caseQuery.data?.file ?? null;
  const events = caseQuery.data?.events ?? [];
  const [peer, setPeer] = useState(null);
  const [filament, setFilament] = useState(null);
  const partial = view.remaining > 0;
  // Two counterparties carrying most of one token's observed outflow. Built from
  // the same flows the report prints; null when no such concentration exists.
  const concentration = useMemo(() => {
    const tokens = new Map();
    for (const [, flows] of full.peers) {
      for (const flow of flows.out) {
        const entry = tokens.get(flow.token) ?? { decimals: 0, total: 0n, peers: new Map() };
        entry.decimals = Math.max(entry.decimals, flow.decimals);
        tokens.set(flow.token, entry);
      }
    }
    let best = null;
    for (const [token, entry] of tokens) {
      for (const [address, flows] of full.peers) {
        const sum = flows.out
          .filter(flow => flow.token === token)
          .reduce((total, flow) => total + BigInt(flow.units) * 10n ** BigInt(entry.decimals - flow.decimals), 0n);
        if (sum > 0n) { entry.peers.set(address, sum); entry.total += sum; }
      }
      if (entry.total <= 0n || entry.peers.size < 2) continue;
      const top = [...entry.peers.values()].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0)).slice(0, 2);
      const share = Number(((top[0] + top[1]) * 100n) / entry.total);
      if (share >= 50 && (!best || share > best.share)) best = { token: tokenName(token), share };
    }
    return best;
  }, [full]);
  // Narration for the lifecycle, fed by state this report already holds.
  const live = useMemo(() => ({
    pages: view.pages,
    budget: view.budget,
    remaining: view.remaining,
    stopped: !!view.stopped,
    busy,
    wait,
    complete: !busy && !view.stopped && view.remaining === 0 && view.pages > 0,
    budgetReached: /Page budget reached/.test(view.msg ?? ''),
    peers: full.peers.size,
    txns: new Set(view.rows.map(row => row.sig)).size,
    // Queued wallets, not unread pages, and assets counted in their own units.
    queued: view.remaining,
    assets: new Set(entries.map(entry => entry.token)).size,
    bridges: linkedBridged.length,
    deposits: deposits.length,
    priced: priced?.summary ? { pricedCount: priced.summary.pricedCount, unpricedCount: priced.summary.unpricedCount } : null,
    enrichmentDone: hops.length > 0 && bridgeLookup.pending === 0,
    concentration,
  }), [view, busy, wait, full, entries, linkedBridged, deposits, priced, hops, bridgeLookup.pending, concentration]);
  const liveLine = useLiveNarration(live);

  // A selected transfer inside one transaction, with the context it replaced so
  // returning restores exactly what was open before.
  const [transfer, setTransfer] = useState(null);
  const [transferReturn, setTransferReturn] = useState(null);
  const selectTransfer = descriptor => {
    const row = view.rows.find(item => item.sig === descriptor.signature);
    if (!row) return;
    // Signature plus the transfer's own index. When that evidence cannot
    // identify one leg, none is chosen and the panel asks which one to inspect.
    const { legs, leg, ambiguous } = selectTransferLeg(row, descriptor);
    if (!legs.length) return;
    setTransferReturn(current => current ?? { peer, filament });
    setTransfer({ row, legs, legId: leg?.id ?? null, ambiguous });
    if (descriptor.peer) setFilament(`path:${descriptor.direction}:${descriptor.peer}`);
  };
  const closeTransfer = () => {
    setTransfer(null);
    if (transferReturn) { setPeer(transferReturn.peer); setFilament(transferReturn.filament); }
    setTransferReturn(null);
  };
  const selectedLeg = transfer?.legId ? transfer.legs.find(item => item.id === transfer.legId) ?? null : null;
  const legChip = transfer && selectedLeg ? priceFor?.({ signature: transfer.row.sig, hopIndex: selectedLeg.index }) ?? null : null;
  const pickAddress = address => { setPeer(current => current === address ? null : address); setFilament(null); };
  const pickFilament = id => setFilament(current => current === id ? null : id);
  const clear = () => { setPeer(null); setFilament(null); };

  // The panel's unsaved pins, notes and summary are what the exports carry.
  const activeCase = useMemo(() => caseDraft ? { ...caseFile, ...caseDraft } : caseFile, [caseFile, caseDraft]);
  const report = useMemo(() => buildCaseReport({
    view: clean,
    findings: full,
    caseFile: activeCase,
    labels,
    insights: { bridged: linkedBridged, bridgedIn, deposits, timeline: entries, memos, largest, events, poisoning: poisoned.attempts.length, bridgeReconcile: priced?.bridge ?? null },
    destinations,
    balances: balances.data,
    crossChain: { hops: linkedBridged, wallets: crossChainState.wallets },
    valueMoved: priced?.summary ?? null,
  }), [clean, full, activeCase, labels, linkedBridged, bridgedIn, deposits, entries, memos, largest, events, destinations, balances.data, poisoned, crossChainState.wallets, priced]);

  async function handleSave(patch) {
    setSaving(true);
    try {
      await saveCase({ data: { id: caseFile?.id, investigationId, wallet: view.root, ...patch } });
      await queryClient.invalidateQueries({ queryKey: ['case-data', investigationId] });
      toast.success('Case file saved.');
    } catch {
      toast.error('The case file could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddEvent(payload) {
    await addEvent({ data: { investigationId, ...payload } });
    await queryClient.invalidateQueries({ queryKey: ['case-data', investigationId] });
  }

  async function handleDeleteEvent(id) {
    await removeEvent({ data: { id } });
    await queryClient.invalidateQueries({ queryKey: ['case-data', investigationId] });
  }

  async function handleAddLabel(payload) {
    await addLabel({ data: { ...payload, investigation_id: investigationId } });
    await queryClient.invalidateQueries({ queryKey: ['label-book'] });
    toast.success('Private label added.');
  }

  async function handleDeleteLabel(id) {
    await removeLabel({ data: { id } });
    await queryClient.invalidateQueries({ queryKey: ['label-book'] });
  }

  const rootLabel = labelFor(view.root);
  // The brief names the traded token with its symbol, so the mint is resolved
  // once per trace instead of printed as a truncated address.
  const symbolMints = useMemo(() => tradedMints(full.peers, 3), [full]);
  const symbolsQuery = useQuery({
    queryKey: ['token-symbols', symbolMints.join(',')],
    queryFn: () => getTokenSymbols({ data: { mints: symbolMints } }),
    enabled: symbolMints.length > 0,
    staleTime: Infinity,
    retry: false,
  });
  const tokenSymbols = useMemo(() => ({ ...(priced?.tokens ?? {}), ...(symbolsQuery.data ?? {}) }), [priced, symbolsQuery.data]);
  const grokContext = useMemo(() => buildGrokContext({
    view: clean,
    findings: full,
    entries,
    hops: linkedHops,
    labelFor,
    name,
    partial,
    crossChain: { rows: crossChainState.rows, wallets: crossChainState.wallets },
    tokenSymbols,
  }), [clean, full, entries, linkedHops, labelFor, name, partial, crossChainState.rows, crossChainState.wallets, tokenSymbols]);
  // Keep an open handoff in step with the resolver: a destination that lands
  // after the dialog opened replaces the snapshot it started with.
  useEffect(() => { grokBot.refresh(grokContext); }, [grokContext, grokBot]);
  // Opening a section from anywhere else in the document, without losing the
  // full-page view when that is the one in use.
  // TRACE and the tables still ask for sections by their old names; each one now
  // lives inside a chapter, so a section request is a scroll to that chapter.
  const CHAPTER_OF = {
    value: 'where-it-went', priced: 'where-it-went', bridges: 'where-it-went',
    counterparties: 'who-it-touched', transfers: 'who-it-touched',
    signals: 'still-unknown',
    summary: 'what-happened', holdings: 'what-happened', history: 'what-happened', timeline: 'what-happened',
    case: 'case', report: 'case',
  };
  const focusSection = id => document.getElementById(CHAPTER_OF[id] ?? id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const focusWallet = address => {
    setPeer(address);
    setFilament(null);
    focusSection('counterparties');
  };
  // Picking a band also focuses that wallet in the money flow, so the section
  // stays where it is and the graph opens on the wallet.
  const filterDestination = group => {
    setValueFilter({ id: group.id, label: group.label, addresses: group.addresses });
  };
  const focusMoneyFlow = address => {
    if (!address) return;
    setMoneyFocus({ address, at: Date.now() });
    focusSection('value');
  };
  const pinWallet = node => {
    if (!node?.address || !investigationId) return;
    const pins = activeCase?.pins ?? [];
    if (pins.some(pin => pin.address === node.address)) {
      toast.success('That wallet is already pinned.');
      return;
    }
    handleSave({ pins: [...pins, { address: node.address, role: 'unknown', note: '' }] });
  };

  // The Overview's figures, derived from the same calculations the document
  // prints. Nothing here requests a price or re-reads a page.
  const overview = useMemo(() => {
    const value = overviewValue({ totals: priced?.analytics?.totals ?? null, summary: priced?.summary ?? null });
    // One ranking over the priced engine's own per-address totals, so a share and
    // the strip's total are the same population on the same basis. When no pricing
    // run is stored the historical list is null and the ranking says so.
    const ranking = counterpartyRanking({
      entries,
      labelFor,
      priced: priced?.summary ? (priced.counterparties ?? []) : null,
      // The array is only eligible together with the scope that produced it.
      scope: priced?.counterpartyScope ?? null,
      stale: !!priced?.stale,
      pending: valueQuery.isPending,
      // Pass-through counterparties rank under their own collapsed row.
      churnPeers,
    });
    const counterparties = ranking.rows;
    const activity = overviewActivity(entries, zone);
    const subjectTransactions = new Set(entries.map(entry => entry.signature)).size;
    const { signals, unknown } = overviewSignals({
      value, counterparties, scope: ranking.scope, gaps, poisoning: poisoned.attempts.length, deposits,
      bridged: linkedBridged, repeated: full.repeated, concentration, largest: largest[0] ?? null,
      dayCount: activity.length,
    });
    const sentences = overviewSentences({
      value, counterparties, pages: view.pages ?? 0, largest: largest[0] ?? null, unknown,
      // The brief speaks about the complete direct counterparty population, not
      // the rows the compact ranking chose to print.
      population: ranking.all.length,
      metrics: { subjectTransactions },
    });
    const evidence = [];
    if (priced?.summary) evidence.push({ label: 'Value evidence', module: 'value' });
    if (counterparties.length) evidence.push({ label: 'Counterparty evidence', module: 'counterparties' });
    if (activity.length) evidence.push({ label: 'Timeline', module: 'timeline' });
    if (signals.length) evidence.push({ label: 'Signal evidence', module: 'signals' });
    // One coverage presentation for every surface that prints a share.
    const coverage = financialCoverage({
      totals: priced?.analytics?.totals ?? null,
      summary: priced?.summary ?? null,
      scope: priced?.counterpartyScope ?? null,
      stale: !!priced?.stale,
      pending: valueQuery.isPending,
    });
    return { value, counterparties, ranking, scope: ranking.scope, activity, signals, unknown, sentences, evidence, coverage };
  }, [entries, priced, labelFor, zone, gaps, poisoned, deposits, linkedBridged, full, concentration, largest, view.pages, valueQuery.isPending, churnPeers]);

  // What the reader picked in the Overview, so TRACE explains that selection
  // instead of repeating the module's own text.
  const overviewPick = useMemo(
    () => (peer ? overview.ranking.all.find(row => row.address === peer) ?? null : null),
    [peer, overview],
  );

  // What an unpriced investigation can still state: observed counts, assets and
  // bridge evidence. Presentation facts read from the trace this document already
  // holds, never a financial figure.
  const observedFacts = useMemo(() => ({
    pages: view.pages ?? 0,
    transactions: new Set(entries.map(entry => entry.signature)).size,
    legs: entries.length,
    counterparties: full.peers.size,
    assetCount: new Set(entries.map(entry => entry.token)).size,
    assets: [...new Set(entries.map(entry => tokenName(entry.token)))].slice(0, 6),
    bridges: bridgeSummary,
  }), [view.pages, entries, full, bridgeSummary]);

  const sections = [
    ...(investigationId || priced?.summary ? [{
      id: 'value',
      title: 'Money flow',
      note: 'Historical USD value at the time each transfer moved, with the price source and confidence of each data point.',
      body: <div className="doc-body"><ValueMovedCard investigationId={investigationId} value={priced} loading={ownsValue && valueQuery.isPending} readError={ownsValue && valueQuery.isError} onRefresh={refreshPriced} disabled={!!readOnly} onFilterDestination={filterDestination} focusRequest={moneyFocus} onTrace={onTrace} onPinWallet={investigationId && !readOnly ? pinWallet : undefined} observed={observedFacts} onSection={focusSection}
        /></div>,
    }] : []),
    {
      id: 'summary',
      title: 'Investigation summary',
      note: day ? `Showing ${day} ${zoneLabel(zone)}. Holdings are current; sharing and export cover the full trace.` : 'What the retrieved transactions show about this wallet.',
      body: <div className="doc-body space-y-4">
        <TraceWindowNote value={view.window}/>
        <OverviewDashboard data={{ ...overview, day }} busy={busy} onWallet={pickAddress} onEvidence={focusWallet} onModule={focusSection} onDay={next => { setDay(next); clear(); }}/>
        <details className="ov-more">
          <summary>Full findings and chronology</summary>
          <TraceFindings findings={findings} partial={partial} range={range} zone={zone}/>
          <WalletChronology peers={findings.peers} root={view.root} zone={zone} range={range}/>
        </details>
      </div>,
    },
    {
      id: 'signals',
      title: 'Signals',
      note: 'Deposit-address and poisoning checks run on the retrieved pages only.',
      body: <div className="doc-body"><TraceSignals deposits={deposits} poisoning={poisoned} labelFor={labelFor} zone={zone}/></div>,
    },
    { id: 'holdings', title: 'Holdings', note: 'Current Solana balances for the searched wallet.', body: <div className="doc-body"><TraceHoldings query={balances} zone={zone}/></div> },
    ...(historyDays.length ? [{
      id: 'history',
      title: 'History',
      note: `Finalized direct transfers to or from the searched wallet, grouped by ${zoneLabel(zone)} day.${poisoned.attempts.length ? ` Excludes ${poisoned.attempts.length} lookalike dust ${poisoned.attempts.length === 1 ? 'transfer' : 'transfers'}.` : ''}`,
      body: <div className="doc-body"><TraceHistory days={historyDays} activeDays={scope.activeDays} peak={historyPeak} zone={zone} selected={day} onSelect={next => { setDay(next); clear(); }}/></div>,
    }] : []),
    ...(clean.rows.length && graphAllowed !== false ? [{
      id: 'counterparties',
      title: 'Counterparties',
      note: 'Searched wallet at the center, direct counterparties in the first ring, bridges in violet. Green filaments are inflows, red are outflows.',
      // The workspace module draws with the same canvas, layout and camera as the
      // active investigation, with the full investigation controls beside it. The
      // printable report keeps its own inline map.
      body: modules
        ? <NetworkWorkbench view={scoped} peers={findings.peers} bridged={linkedHops} labelFor={labelFor} priced={priced} lookalikes={poisoned.lookalikes} selected={peer} onSelect={pickAddress} onEvmWallet={evmWallet.openWallet} onSection={focusSection}/>
        : <TraceCounterparties key={day ?? 'all'} view={scoped} peers={findings.peers} bridged={linkedHops} labelFor={labelFor} address={peer} filament={filament} onAddress={pickAddress} onFilament={pickFilament} onEvmWallet={evmWallet.openWallet} priced={priced} lookalikes={poisoned.lookalikes} zone={zone}/>,
    }] : []),
    // In the workspace the Money Flow module owns the priced evidence table, in
    // its Evidence tab. The printable report keeps its own copy; the workspace
    // must never render two tables, one filtered and one not.
    ...(priced?.summary && (investigationId || pricedApi) && !modules ? [{
      id: 'priced',
      title: 'Priced transfers',
      note: 'Every transfer with its USD value at the time it moved. Exact is a price point within the hour, nearest is the closest published point, unpriced has no price data for that time.',
      body: <div className="doc-body"><PricedTransfersTable replayTime={replayTime} churnKeys={churn.keys} investigationId={investigationId} pricedApi={pricedApi} groupFilter={valueFilter} onClearGroup={() => setValueFilter(null)} onFocusWallet={focusMoneyFlow} wallet={view.root} zone={zone}/></div>,
    }] : []),
    {
      id: 'timeline',
      title: 'Timeline',
      note: 'Every direct flow in chronological order, with gaps between funding and exits. Add events from other chains to compare timing.',
      body: <div className="doc-body"><TraceTimeline replayTime={replayTime} replayJump={timelineJump} entries={entries} gaps={gaps} largest={largest} events={events} memos={memos} bridges={linkedHops} crossChainEntries={crossChainTimeline} labelFor={labelFor} onAddEvent={handleAddEvent} onDeleteEvent={handleDeleteEvent} busy={busy} chips={priced?.chips ?? null} root={view.root} zone={zone}/></div>,
    },
    {
      id: 'transfers',
      title: 'Transfers',
      note: 'Select a row to highlight its map connection, or open Solscan to inspect the transaction. Select a wallet on the map to filter this table.',
      body: <div className="doc-body">
        <TraceTransfers replayTime={replayTime} churnKeys={churn.keys} key={day ?? 'all'} peers={tablePeers} address={peer} filament={filament} onFilament={pickFilament} onTransfer={selectTransfer} onTrace={onTrace} onClear={clear} labelFor={labelFor} poisoning={poisoned} priceFor={priceFor} solPrice={solPrice.data ?? null} zone={zone}/>
        {partial && !busy && !readOnly && <div className="trace-meter">
          <p>Review these results before deciding whether to fetch more pages.</p>
          <button className="action" type="button" disabled={wait || !canResume} onClick={onResume}>{wait ? 'Waiting for rate limit…' : 'Continue trace'}</button>
        </div>}
      </div>,
    },
    {
      id: 'bridges',
      title: 'Bridged out',
      note: 'Bridge transfers detected from the programs a transaction invoked. Destination details come from the bridge lookup where one is public; the address is confirmed on the bridge explorer.',
      // The verification form lives once, in "What's still unknown": this table
      // only reports what was detected and what the lookup resolved.
      body: <div className="doc-body"><TraceBridges replayTime={replayTime} hops={linkedHops} totals={bridgeSum} destinations={destinations} enriching={bridgeLookup.pending > 0} olderPending={hops.length > enrichCap} onResolveOlder={() => setEnrichCap(hops.length)} crossChain={{ wallets: crossChainState.wallets, pending: crossChainState.pending, status: crossChainState.status }} onOpenWallet={evmWallet.openWallet} onHint={crossChainState.addHint} zone={zone}/></div>,
    },
    ...(investigationId && !readOnly ? [{
      id: 'case',
      title: 'Case notes and pinned wallets',
      note: 'Pins, roles and notes are private to your account and flow into the case report.',
      body: <div className="doc-body"><CasePanel key={caseFile?.id ?? 'new'} view={clean} file={caseFile} labelFor={labelFor} labels={labels} onSave={handleSave} onAddLabel={handleAddLabel} onDeleteLabel={handleDeleteLabel} onDraft={setCaseDraft} busy={saving}/></div>,
    }] : []),
    {
      id: 'report',
      title: 'Case report',
      note: 'A clean, shareable record of this trace. PDF, PNG summary card and Markdown.',
      body: <div className="doc-body"><TraceCaseExport report={report} snapshot={{ root: clean.root, peers: full.peers, labels }}/></div>,
    },
  ];

  // What the Trace guide is allowed to talk about. It is derived from the same
  // figures this document prints, and publishing it changes nothing here.
  const guideContext = useMemo(() => {
    const signatures = new Set(view.rows.map(row => row.sig));
    const focusedPeer = peer ? full.peers.get(peer) : null;
    const focusedTimes = focusedPeer ? [...focusedPeer.in, ...focusedPeer.out].map(flow => flow.t?.time).filter(Boolean) : [];
    // A selected transfer row carries the direction and counterparty of that
    // path; every leg that settled in it is listed, so two transfers sharing one
    // signature are shown together.
    const path = typeof filament === 'string' ? filament.split(':') : [];
    const selection = path.length >= 3 && path[0] === 'path' && (path[1] === 'in' || path[1] === 'out')
      ? (() => {
        const direction = path[1];
        const address = path.slice(2).join(':');
        const legs = (full.peers.get(address)?.[direction] ?? []).map(flow => ({
          signature: flow.t.sig,
          token: flow.token,
          units: flow.units,
          decimals: flow.decimals,
          time: flow.t.time,
        }));
        return { direction, peer: address, label: labelFor(address)?.entity ?? '', legs, shared: legs.length > 1 && new Set(legs.map(leg => leg.signature)).size === 1 };
      })()
      : null;
    const top = largest[0] ?? null;
    return {
      investigationId: investigationId ?? null,
      wallet: view.root,
      name: name || '',
      partial,
      pages: view.pages ?? 0,
      remaining: view.remaining ?? 0,
      transactions: signatures.size,
      legs: entries.length,
      peers: full.peers.size,
      failed: view.rows.filter(row => row.failed).length,
      from: range?.first ?? null,
      to: range?.last ?? null,
      activeDays: range?.activeDays ?? 0,
      largest: top ? { inbound: top.inbound, token: top.token, units: top.units, decimals: top.decimals, usd: top.usd ?? null, counterparty: top.counterparty, signature: top.signature, time: top.time } : null,
      priced: priced?.summary ? {
        totalUsd: priced.summary.totalUsd,
        pricedCount: priced.summary.pricedCount,
        unpricedCount: priced.summary.unpricedCount,
        toExchangesUsd: priced.summary.toExchangesUsd,
        toBridgesUsd: priced.summary.toBridgesUsd,
        tracePages: priced.summary.tracePages,
        // The reconciled bridge population behind those figures.
        bridgeRequests: priced.summary.bridgeRequests ?? null,
        bridgeVerifiedSettlements: priced.summary.bridgeVerifiedSettlements ?? null,
        bridgeRefundedRequests: priced.summary.bridgeRefundedRequests ?? null,
        bridgeNetOutstandingUsd: priced.summary.bridgeNetOutstandingUsd ?? null,
      } : null,
      bridgeCount: linkedBridged.length,
      poisoning: poisoned.attempts.length,
      deposits: deposits.length,
      focused: focusedPeer ? {
        address: peer,
        label: labelFor(peer)?.entity ?? '',
        in: focusedPeer.in.length,
        out: focusedPeer.out.length,
        first: focusedTimes.length ? Math.min(...focusedTimes) : null,
      } : null,
      selection,
      // What the reader picked in the Overview: TRACE explains that selection
      // rather than repeating the module's own text.
      overview: overviewPick ? {
        address: overviewPick.address,
        label: overviewPick.label,
        share: overviewPick.share,
        count: overviewPick.count,
        inCount: overviewPick.inCount,
        outCount: overviewPick.outCount,
        direction: overviewPick.direction,
        usd: overviewPick.usd,
        valued: overviewPick.valued,
        priced: overviewPick.priced,
        unpriced: overviewPick.unpriced,
        basis: overviewPick.basis,
        tokens: overviewPick.tokens,
      } : null,
      // The coverage presentation every surface shares, and the complete
      // counterparty population behind the ranked display.
      pricingState: overview.coverage.stateLabel,
      pricingCoverage: overview.coverage.success?.percent ?? null,
      coverage: overview.coverage.items,
      coverageHeadline: overview.coverage.headline,
      counterparties: {
        total: overview.ranking.scope.total,
        displayed: overview.ranking.scope.displayed,
        remaining: overview.ranking.scope.remaining,
        priced: overview.ranking.scope.pricedPeers,
        unpriced: overview.ranking.scope.unpricedPeers,
        excluded: overview.ranking.scope.excluded,
      },
      metrics: ['grossUsd', 'receivedUsd', 'netOutUsd', 'netMovedUsd', 'netDrainedUsd', 'exitedUsd', 'churnUsd']
        .map(id => metricById(id))
        .filter(Boolean)
        .map(({ id, label, definition, churn, sign }) => ({ id, label, definition, churn, sign })),
      // Everything TRACE may speak about that changes without the page count
      // moving: the filter, the zone, the open transaction and the bridge scope.
      day: day ?? null,
      zone,
      transfer: transfer ? { signature: transfer.row.sig, legId: transfer.legId, ambiguous: !!transfer.ambiguous } : null,
      bridges: bridgeSummary,
      sections: sections.map(section => ({ id: section.id, title: section.title })),
    };
  }, [investigationId, name, view, partial, entries, full, range, zone, largest, priced, linkedBridged, poisoned, deposits, labelFor, peer, filament, sections, day, transfer, bridgeSummary, labels, overviewPick, overview]);

  // The workspace reads the same figures and the same selected wallet this
  // document already holds, so no second calculation exists.
  useEffect(() => { onGuideContext?.(guideContext); }, [guideContext, onGuideContext]);
  useEffect(() => {
    const flows = peer ? full.peers.get(peer) : null;
    onSelection?.(peer ? { address: peer, label: labelFor(peer)?.entity ?? null, in: flows?.in.length ?? 0, out: flows?.out.length ?? 0 } : null);
  }, [peer, full, labelFor, onSelection]);
  // The priced payload already carries the analytics totals the value card
  // prints, so the strip shows the same figures without another request.
  useEffect(() => {
    onPriced?.(priced ? {
      summary: priced.summary ?? null,
      totals: priced.analytics?.totals ?? null,
      // The reconciled per-address rows travel with the scope that produced them,
      // and only when a pricing run is stored. A consumer that shows a dollar
      // figure beside a wallet must validate the scope first; without it the
      // array is not a valuation.
      counterparties: priced.summary ? (priced.counterparties ?? null) : null,
      counterpartyScope: priced.summary ? (priced.counterpartyScope ?? null) : null,
      // The request-level bridge reconciliation, so every surface reads the same
      // requests, states and net figures.
      bridge: priced.bridge ?? null,
      stale: !!priced.stale,
    } : null);
  }, [priced, onPriced]);
  useEffect(() => { onLive?.(liveLine); }, [liveLine, onLive]);
  // How many bridge destinations the lookup actually resolved, so the results
  // page and the file state the same count.
  useEffect(() => { onDestinations?.(bridgeSummary); }, [bridgeSummary, onDestinations]);

  // TRACE asks the document to open a section or focus a wallet; both use the
  // controls that already exist here, so nothing is remounted.
  useEffect(() => {
    const onGuide = event => {
      const detail = event.detail ?? {};
      if (detail.type === 'section' && detail.id) focusSection(detail.id);
      if (detail.type === 'wallet' && detail.address) focusWallet(detail.address);
    };
    window.addEventListener('soltrace:trace-guide', onGuide);
    return () => window.removeEventListener('soltrace:trace-guide', onGuide);
  }, []);

  const figures = [
    `${view.pages} ${view.pages === 1 ? 'page' : 'pages'}`,
    scope.note,
    traceDepthLabel(view.depth),
    `${bridged.length} bridged out`,
  ];

  // The case file reads from the same derived figures the tables print: the
  // verdict, the six opening moments, the open leads and the flow model.
  const [flowNode, setFlowNode] = useState(null);
  // A figure that is still being priced is shown as a skeleton, never as zero.
  const [autoPricing, setAutoPricing] = useState(true);
  const readyToPrice = !!investigationId && ownsValue && !readOnly && !busy && view.pages > 0 && valueQuery.isFetchedAfterMount && valueQuery.isSuccess && !priced?.summary;
  const pricingPending = !!investigationId && ownsValue && !priced?.summary && (valueQuery.isFetching || (readyToPrice && autoPricing));
  const totals = priced?.analytics?.totals ?? null;
  const verdict = useMemo(() => buildVerdict({
    entries, bridged: linkedHops, priced, totals, balances: balances.data, zone, partial,
    pending: pricingPending, churnPeers,
  }), [entries, linkedHops, priced, totals, balances.data, zone, partial, pricingPending, churnPeers]);
  const moments = useMemo(() => keyMoments({ entries, bridged: linkedHops, zone, churnPeers, memos }), [entries, linkedHops, zone, churnPeers, memos]);
  const leads = useMemo(() => openLeads({ bridged: linkedHops, entries, priced, deposits, tokenSymbols }), [linkedHops, entries, priced, deposits, tokenSymbols]);
  const steps = useMemo(() => nextSteps({ bridged: linkedHops, entries, priced, deposits, concentration }), [linkedHops, entries, priced, deposits, concentration]);
  const flow = useMemo(() => buildCaseFlow({ root: view.root, entries, bridged: linkedHops, deposits, labelFor, priced, churnPeers }), [view.root, entries, linkedHops, deposits, labelFor, priced, churnPeers]);
  const unresolvedHops = useMemo(() => linkedHops.filter(hop => hop.direction !== 'in' && !hop.crossChain?.dest), [linkedHops]);
  const exitsOrdered = useMemo(() => verdict.exits.slice().sort((a, b) => Number(!!b.crossChain?.dest) - Number(!!a.crossChain?.dest)), [verdict]);
  const body = id => sections.find(section => section.id === id)?.body ?? null;
  const chapters = [
    { id: 'what-happened', title: 'What happened' },
    { id: 'where-it-went', title: 'Where it went' },
    { id: 'who-it-touched', title: 'Who it touched' },
    { id: 'still-unknown', title: "What's still unknown" },
    { id: 'next-steps', title: 'Next steps' },
    { id: 'case', title: 'Case file' },
  ];
  const replayEvents = useMemo(() => replayEventsFor({ nodes: flow.nodes, rows: view.rows, memos, exits: linkedBridged, root: view.root }), [flow.nodes, view.rows, memos, linkedBridged, view.root]);
  const networkView = useMemo(() => replayTime == null ? scoped : { ...scoped, rows: scoped.rows.filter(row => row.time > 0 && row.time <= replayTime) }, [scoped, replayTime]);
  const networkPeers = useMemo(() => replayTime == null ? findings.peers : traceFindings(networkView).peers, [networkView, findings.peers, replayTime]);
  const networkHops = useMemo(() => replayTime == null ? linkedHops : linkedHops.filter(hop => hop.time > 0 && hop.time <= replayTime), [linkedHops, replayTime]);
  const networkPrices = useMemo(() => replayTime == null || !priced ? priced : { ...priced, edgeTotals: replayEdgeTotals(networkPeers, priced.chips ?? {}) }, [priced, networkPeers, replayTime]);
  const network = clean.rows.length && graphAllowed !== false
    ? <TraceCounterparties key={day ?? 'all'} view={networkView} peers={networkPeers} bridged={networkHops} labelFor={labelFor} address={peer} filament={filament} onAddress={pickAddress} onFilament={pickFilament} onEvmWallet={evmWallet.openWallet} priced={networkPrices} lookalikes={poisoned.lookalikes} zone={zone}/>
    : null;

  // Module view: the same sections the document prints, one module at a time,
  // inside the workspace centre. Nothing here recomputes anything.
  if (modules) {
    const shown = modules.map(id => sections.find(section => section.id === id)).filter(Boolean);
    // The network module is the only one whose content is a surface rather than a
    // document, so it is given the whole centre instead of a fixed height.
    const fills = shown.length === 1 && shown[0].id === 'counterparties';
    return <div className="ws-module" data-fill={fills || undefined} aria-label="Investigation module">
      {transfer && <TraceTransactionPanel wallet={view.root} transaction={transfer.row} legs={transfer.legs} leg={selectedLeg} ambiguous={transfer.ambiguous} chip={legChip} labelFor={labelFor} bridged={linkedBridged} zone={zone} onClose={closeTransfer} onSelectLeg={id => setTransfer(current => ({ ...current, legId: id, ambiguous: false }))} onFocusWallet={focusWallet} onSection={focusSection} onTrace={onTrace} onPin={investigationId && !readOnly ? pinWallet : undefined}/>}
      {shown.length ? shown.map(section => <section key={section.id} className="ws-module-section">
        <header>
          <h3>{section.title}</h3>
          <p>{day && ['counterparties', 'transfers', 'history'].includes(section.id) ? `${day} ${zoneLabel(zone)} · ${section.note}` : section.note}</p>
        </header>
        {section.body}
      </section>) : <p className="ws-module-empty">This module has nothing to show for this investigation.</p>}
    </div>;
  }

  return <section ref={reportRef} id="trace-report" tabIndex={-1} className="cf" aria-label="Investigation case file">
    <Verdict paragraph={verdict.paragraph} facts={verdict.facts} sources={sources} partial={partial} pending={pricingPending}>
      <MoneyFlowHero model={flow} onNode={setFlowNode} pending={pricingPending} solPrice={solPrice.data} events={replayEvents}
        replayTime={replayTime} onReplayTime={setReplayTime} onTimelineEvidence={() => setTimelineJump(value => value + 1)}/>
    </Verdict>
    {readyToPrice && <AutoPrice key={investigationId} investigationId={investigationId} onDone={refreshPriced} onRunning={setAutoPricing}/>}
    <ChapterNav items={chapters} onExport={() => document.getElementById('case')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}/>
    <DocIdentity title={name || (partial ? 'Wallet trace · partial' : 'Wallet trace')} address={view.root} chain="Solana" label={rootLabel?.entity ?? 'No label'}
      figures={figures}
      note={partial ? 'Partial capture: every chapter reflects the pages retrieved so far.' : null}
      actions={<>
        <button type="button" className="action inline-flex items-center gap-2" onClick={() => grokBot.open(grokContext)}><Bot size={16} aria-hidden="true"/> Send to Grok Bot</button>
        {!readOnly && <ShareReport key={view.root} view={view} tier={tier} investigationId={investigationId} busy={busy}/>}
        {pdfAllowed && !busy && view.rows.length > 0 && <TracePdfDownload key={view.root} view={view} balances={balances.data} checkingBalances={balances.isPending}/>}
      </>}/>
    <TraceNarrator context={guideContext} live={liveLine}/>
    <div className="cf-tabs" role="group" aria-label="Time zone">
      {ZONE_OPTIONS.map(([value, label]) => <button key={value} type="button" aria-selected={zone === value} onClick={() => { setZone(value); setDay(null); }}>{label}</button>)}
    </div>
    {network && <details className="cf-reading"><summary>Network view</summary><div className="cf-hero-network">{network}</div></details>}
    {flowNode && <FlowDrawer key={flowNode.id} node={flowNode} zone={zone} onClose={() => setFlowNode(null)} onPin={investigationId && !readOnly ? address => pinWallet({ address }) : undefined}/>}
    <div className="cf-chapters">
      <Chapter id="what-happened" number="01" title="What happened" revealEvidence={timelineJump}
        summary={moments.length ? `The moments that set the shape of this trace, from the first funding to the last transfer read.` : 'No transfer has been read for this wallet yet.'}
        trace={moments.length ? `These are the ${moments.length} moments worth opening with. Every flow sits behind the toggle below, in the order it settled.` : null}
        evidence={<>{body('history')}{body('timeline')}{body('holdings')}</>}
        evidenceLabel="Show full timeline, holdings and history">
        <ol className="cf-moments">
          {moments.map(moment => <li key={moment.key} data-replay-future={afterReplay(moment.time, replayTime) || undefined}>
            <time dateTime={new Date(moment.time * 1000).toISOString()}>{dayKey(moment.time, zone)}<br/>{clockText(moment.time, zone)}</time>
            <div><b>{moment.kind}</b><p>{moment.text}</p></div>
          </li>)}
        </ol>
        {!moments.length && <p className="cf-empty">The capture has not read a transfer yet.</p>}
      </Chapter>

      <Chapter id="where-it-went" number="02" title="Where it went"
        summary={verdict.exits.length
          ? `${verdict.exits.length} exits were detected from the programs the transactions invoked. ${verdict.resolved.length} ${verdict.resolved.length === 1 ? 'carries' : 'carry'} an identified destination and ${verdict.unresolved} ${verdict.unresolved === 1 ? 'does' : 'do'} not.`
          : 'No bridge exit was detected in the pages read.'}
        trace={verdict.churnUsd ? `${formatUsd(verdict.churnUsd)} of the movement is pass-through churn and is listed separately, never as an exit.` : null}
        evidence={<>{body('bridges')}{body('priced')}</>}
        evidenceLabel="Show evidence">
        {exitsOrdered.length ? <ol className="cf-moments">
          {exitsOrdered.slice(0, 6).map(hop => {
            const dest = hop.crossChain?.dest;
            return <li key={hop.key} data-replay-future={afterReplay(hop.time, replayTime) || undefined}>
              <time dateTime={new Date(hop.time * 1000).toISOString()}>{dayKey(hop.time, zone)}<br/>{clockText(hop.time, zone)}</time>
              <div><b>{dest ? 'Traced destination' : 'Unresolved'}</b>
                <p>{amountText(hop.units, hop.decimals, hop.token)} through {hop.bridgeName ?? hop.bridge?.name}{dest ? ` → ${dest.chainName} ${dest.addressShort ?? short(dest.address)}` : ', destination not identified'}.</p></div>
            </li>;
          })}
        </ol> : <p className="cf-empty">No exit to list in these pages.</p>}
        {exitsOrdered.length > 6 && <p className="cf-empty">Showing the 6 highest-priority of {exitsOrdered.length}. Every exit is in the table behind the toggle.</p>}
      </Chapter>

      <Chapter id="who-it-touched" number="03" title="Who it touched"
        summary={`${overview.ranking.all.length} direct counterparties are ranked by net movement with in and out shown separately.${overview.ranking.churn.length ? ` ${overview.ranking.churn.length} pass-through ${overview.ranking.churn.length === 1 ? 'counterparty is' : 'counterparties are'} listed separately for likely flash loan or churn activity.` : ''}`}
        trace={concentration ? `Two counterparties carry ${concentration.share}% of the observed ${concentration.token} outflow: identify them before drawing a route.` : null}
        evidence={body('transfers')}
        evidenceLabel="Show every transfer">
        <CounterpartyBars rows={overview.ranking.rows} other={overview.ranking.other} churn={overview.ranking.churn} scope={overview.ranking.scope}
          onWallet={pickAddress} onEvidence={focusWallet} onViewAll={() => focusSection('counterparties')}/>
      </Chapter>

      <Chapter id="still-unknown" number="04" title="What's still unknown"
        summary={leads.length ? `${leads.length} open leads remain: what the retrieved pages cannot answer yet, each stated as a check to run.` : 'Nothing is left open in these pages: every exit carries a destination and every transfer carries a price.'}
        trace={leads.length ? 'A lead is not a finding. Each one names the evidence that is missing, never a conclusion.' : null}
        evidence={body('signals')}
        evidenceLabel="Show deposit and poisoning checks">
        <ul className="cf-leads">
          {leads.map(lead => {
            const address = lead.deposits?.[0]?.address ?? lead.hops?.find(hop => hop.crossChain?.dest)?.crossChain.dest.address ?? null;
            return <li key={lead.id}>
              <div>
                <h3>{lead.title}</h3>
                <p>{lead.body}</p>
                {lead.tokens && <p className="mono">{lead.tokens.map(item => `${item.count}× ${item.token}`).join(' · ')}</p>}
                {lead.deposits && <p className="mono">{lead.deposits.slice(0, 3).map(deposit => short(deposit.address)).join(' · ')}</p>}
              </div>
              {address && investigationId && !readOnly && <button type="button" onClick={() => pinWallet({ address })}>Pin to case</button>}
            </li>;
          })}
        </ul>
        {!leads.length && <p className="cf-empty">No open lead in these pages.</p>}
        {unresolvedHops.length > 0 && <BridgeVerifyForm hops={unresolvedHops} destinations={destinations}
          onDestination={(key, value) => setDestinations(current => ({ ...current, [key]: value }))} zone={zone}/>}
      </Chapter>

      <Chapter id="next-steps" number="05" title="Next steps"
        summary="The checks that would move this case forward, in the order they are worth running.">
        <ol className="cf-steps">{steps.map(step => <li key={step}>{step}</li>)}</ol>
      </Chapter>

      <section className="cf-case" id="case" aria-labelledby="case-title">
        <div className="cf-chapter-head">
          <span className="cf-chapter-num">06</span>
          <h2 id="case-title">Case file</h2>
        </div>
        <p className="cf-chapter-summary">Notes, pinned wallets and the exports. They are private to your account and travel with the case report.</p>
        <div className="cf-chapter-body">
          {body('case')}
          {body('report')}
        </div>
      </section>
    </div>
    <EvmWalletDrawer state={evmWallet} onClose={evmWallet.close}/>
  </section>;
}