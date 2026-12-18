import { short, tokenName, totals, utc } from '@/lib/trace-model';
import { formatUnits } from '@/components/Amount';
import { formatUsd, amountText } from '@/lib/trace-insights';
import { categoryLabel } from '@/lib/entity-labels';
import { bridgeCounts } from '@/lib/bridge-hops';
import { canonicalReceived } from '@/lib/cross-chain';
import { windowLabel } from '@/lib/trace-window';

export const DISCLAIMER = 'Observation, not attribution. On-chain data only; no wallet or person is accused.';
export const FOOTER = 'Traced with SolTrace — sol-trace.app';

const amount = (units, decimals, token) => `${formatUnits(units, decimals)} ${tokenName(token)}`;

function flowIndex(rows) {
  const map = new Map();
  for (const row of rows) {
    if (row.failed) continue;
    for (const f of row.transfers) {
      if (f.a === f.b) continue;
      if (!map.has(f.b)) map.set(f.b, { in: [], out: [] });
      if (!map.has(f.a)) map.set(f.a, { in: [], out: [] });
      map.get(f.b).in.push(f);
      map.get(f.a).out.push(f);
    }
  }
  return map;
}

const totalsText = list => totals(list).slice(0, 2)
  .map(item => `${formatUnits(item.units, item.decimals)} ${tokenName(item.token)}`).join(' · ') || '—';

const receivedText = item => {
  const order = item.order;
  if (!order?.takeAmount) return '';
  return order.takeMeta ? `${formatUnits(order.takeAmount, order.takeMeta.decimals)} ${order.takeMeta.symbol}` : `${order.takeAmount} base units`;
};

// One shape for every bridge hop, inbound or outbound.
const hopRow = (item, destinations) => ({
  bridge: item.bridge.name,
  direction: item.direction === 'in' ? 'in' : 'out',
  sent: amount(item.units, item.decimals, item.token),
  received: canonicalReceived(item.crossChain) || receivedText(item) || item.receivedFormatted || '',
  destinations: item.bridge.destinations,
  destination: destinations[item.key] || item.crossChain?.dest?.address || item.destAddress || item.parsedDestination || 'Not recorded',
  chain: (item.direction === 'in' ? item.sourceChain : (item.crossChain?.dest?.chainName || item.destChain)) || item.order?.chainName || '',
  address: (item.direction === 'in' ? item.sourceAddress : (item.crossChain?.dest?.address || item.destAddress)) || '',
  confidence: item.crossChain?.resolution?.confidence ?? '',
  status: item.status || '',
  unavailable: item.enrichment === 'unavailable',
  signature: item.signature,
  explorer: item.explorerUrl,
  time: item.time,
});

export function buildCaseReport({ view, findings, caseFile, labels, insights, destinations, balances, crossChain, valueMoved }) {
  const flows = flowIndex(view.rows);
  const volume = new Map();
  for (const entry of insights.timeline) volume.set(entry.counterparty, (volume.get(entry.counterparty) ?? 0) + (entry.usd ?? 0));
  const wallet = (address, role, note) => {
    const flow = flows.get(address);
    const label = labels.get(address) ?? null;
    return {
      address,
      role,
      note: note ?? '',
      label,
      name: label?.entity ?? short(address),
      labelNote: label ? [categoryLabel(label.category), label.private ? 'private label' : 'built-in label'].join(' · ') : '',
      inText: flow ? totalsText(flow.in) : '—',
      outText: flow ? totalsText(flow.out) : '—',
    };
  };
  const pinned = (caseFile?.pins ?? []).map(pin => wallet(pin.address, pin.role, pin.note));
  const pinnedAddresses = new Set(pinned.map(item => item.address));
  const counterparts = [...volume.entries()]
    .filter(([address]) => !pinnedAddresses.has(address))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([address]) => wallet(address, 'counterparty'));
  // Cross-chain sections stay empty (and are omitted) unless a destination resolved.
  const mutedCount = Object.values(crossChain?.wallets ?? {}).reduce((sum, item) => sum + (item?.mutedCount ?? 0), 0);
  const destinationWallets = Object.values(crossChain?.wallets ?? {})
    .filter(item => item?.address && !item.deferred && !item.failed)
    .map(item => ({
      chain: item.chainName,
      address: item.address,
      type: item.isContract ? 'Contract' : 'Wallet',
      balance: item.nativeBalance,
      tokens: (item.tokens ?? []).join(', '),
      bridgedIn: item.bridgedIn,
      sentOut: item.sentOut,
      lastActivity: item.lastActivity ? utc(item.lastActivity) : '',
      explorer: item.explorerUrl,
    }));
  const evmMovement = (crossChain?.hops ?? []).filter(hop => hop.crossChain?.dest).map(hop => ({
    time: hop.time,
    chain: hop.crossChain.dest.chainName,
    address: hop.crossChain.dest.address,
    sent: hop.crossChain.reconciliation?.sentText ?? '',
    received: canonicalReceived(hop.crossChain),
    fee: hop.crossChain.reconciliation?.feeDeltaText ?? '',
    rate: hop.crossChain.reconciliation?.impliedRateText ?? '',
    status: hop.crossChain.reconciliation?.status ?? hop.crossChain.status ?? '',
    tx: hop.crossChain.receivedTxHash || hop.crossChain.destTxHash || '',
  }));
  return {
    title: `Case report · ${short(view.root)}`,
    memos: insights.memos ?? [],
    caseNumber: caseFile?.case_number ?? `ST-${view.root.slice(0, 4)}-${view.root.slice(-4)}`.toUpperCase(),
    wallet: view.root,
    window: windowLabel(view.window),
    generatedAt: new Date().toISOString(),
    summary: caseFile?.summary?.trim() || autoSummary(view, findings, insights),
    stats: {
      pages: view.pages,
      transactions: view.rows.length,
      inbound: findings.incoming,
      outbound: findings.outgoing,
      depth: view.depth,
      partial: view.remaining > 0,
      poisoning: insights.poisoning ?? 0,
      notes: (caseFile?.notes ?? []).length,
    },
    keyWallets: [...pinned, ...counterparts],
    topFlows: insights.largest.map(entry => ({
      time: entry.time,
      direction: entry.inbound ? 'In' : 'Out',
      amount: amount(entry.units, entry.decimals, entry.token),
      usd: formatUsd(entry.usd),
      counterparty: entry.counterparty,
      label: labels.get(entry.counterparty)?.entity ?? '',
      signature: entry.signature,
      memo: insights.memos?.length ? '' : entry.memo ?? '',
    })),
    bridges: insights.bridged.map(item => hopRow(item, destinations)),
    bridgesIn: (insights.bridgedIn ?? []).map(item => hopRow(item, destinations)),
    // The request-level reconciliation: one row per request with its own state, so
    // a refunded request is never read as a verified settlement.
    bridgeReconciliation: insights.bridgeReconcile ? {
      metrics: insights.bridgeReconcile.metrics,
      requests: insights.bridgeReconcile.requests.map(request => ({
        bridge: request.bridgeName,
        state: request.state,
        direction: request.direction,
        signature: request.signature,
        time: request.time,
        initiatedUsd: formatUsd(request.initiatedUsd),
        refundedUsd: request.refundedUsd ? formatUsd(request.refundedUsd) : '',
        netUsd: formatUsd(request.netOutstandingUsd),
        evidence: request.directionEvidence,
      })),
    } : null,
    deposits: insights.deposits.map(deposit => ({ address: deposit.address, confidence: deposit.confidence, reason: deposit.reason })),
    timeline: insights.timeline.slice(0, 40).map(entry => ({
      time: entry.time,
      direction: entry.inbound ? 'In' : 'Out',
      amount: amount(entry.units, entry.decimals, entry.token),
      usd: formatUsd(entry.usd),
      counterparty: entry.counterparty,
      label: labels.get(entry.counterparty)?.entity ?? '',
      signature: entry.signature,
      memo: insights.memos?.length ? '' : entry.memo ?? '',
    })),
    destinationWallets,
    evmMovement,
    evmMuted: mutedCount > 0 ? `${mutedCount} transfer${mutedCount === 1 ? '' : 's'} on the destination chains were hidden as likely address poisoning or fake tokens.` : '',
    // Absent until the investigation is priced, so an unpriced report is unchanged.
    valueMoved: valueMoved?.pricedCount ? {
      totalUsd: valueMoved.totalUsd,
      pricedCount: valueMoved.pricedCount,
      unpricedCount: valueMoved.unpricedCount,
      pricedAt: valueMoved.pricedAt,
      toExchangesUsd: valueMoved.toExchangesUsd,
      toBridgesUsd: valueMoved.toBridgesUsd,
      topWallets: (valueMoved.perWallet ?? []).slice(0, 5).map(entry => ({ name: entry.cluster || short(entry.address), usd: entry.usd })),
      attribution: 'Price data by CoinGecko — https://www.coingecko.com/',
    } : null,
    events: insights.events.map(event => ({ at: event.at, chain: event.chain, note: event.note, usd: event.amount_usd == null ? '' : formatUsd(event.amount_usd) })),
    notes: caseFile?.notes ?? [],
    balances: balances ? Object.entries(balances).filter(([key]) => ['SOL', 'USDC', 'USDT'].includes(key)).map(([key, value]) => `${key}: ${formatUnits(String(value), key === 'SOL' ? 9 : 6)}`) : [],
    disclaimer: DISCLAIMER,
    footer: FOOTER,
  };
}

function autoSummary(view, findings, insights) {
  const parts = [`${view.rows.length} finalized transactions across ${view.pages} pages for ${view.root}.`];
  if (findings.first !== Infinity) parts.push(`Observed activity runs ${utc(findings.first)} to ${utc(findings.last)}.`);
  parts.push(`${findings.incoming} inbound and ${findings.outgoing} outbound direct transfers with ${findings.peers.size} counterparties.`);
  if (insights.bridged.length) parts.push(`${insights.bridged.length} bridge transfer(s) leave Solana: ${bridgeCounts(insights.bridged).map(([name, count]) => `${count} via ${name}`).join(', ')}.`);
  if (insights.bridgedIn?.length) parts.push(`${insights.bridgedIn.length} bridge transfer(s) arrive on Solana: ${bridgeCounts(insights.bridgedIn).map(([name, count]) => `${count} via ${name}`).join(', ')}.`);
  if (insights.bridgeReconcile?.metrics?.uniqueRequests) parts.push(`${insights.bridgeReconcile.metrics.uniqueRequests} bridge request(s) reconciled: ${formatUsd(insights.bridgeReconcile.metrics.outboundUsd)} initiated, ${formatUsd(insights.bridgeReconcile.metrics.outboundRefundedUsd)} verified refunds, ${formatUsd(insights.bridgeReconcile.metrics.outboundNetUsd)} net outstanding.`);
  if (insights.deposits.length) parts.push(`${insights.deposits.length} wallet(s) look like exchange deposit addresses.`);
  const followed = insights.bridged.filter(hop => hop.crossChain?.dest);
  if (followed.length) parts.push(`${followed.length} bridge exit(s) were followed to ${[...new Set(followed.map(hop => hop.crossChain.dest.chainName))].join(', ')}.`);
  return parts.join(' ');
}

const stamp = seconds => (seconds ? utc(seconds) : 'Time unavailable');

export function reportMarkdown(report) {
  const lines = [];
  lines.push(`# ${report.title}`, '');
  lines.push(`**Case number:** ${report.caseNumber}  `);
  lines.push(`**Wallet:** \`${report.wallet}\`  `);
  lines.push(`**Generated:** ${new Date(report.generatedAt).toISOString()}  `);
  lines.push(`**Scope:** ${report.stats.pages} pages · ${report.stats.transactions} transactions · ${report.stats.inbound} in / ${report.stats.outbound} out transfers · depth ${report.stats.depth}${report.stats.partial ? ' · partial' : ''}  `);
  lines.push(`**Address poisoning:** ${report.stats.poisoning} lookalike dust attempt${report.stats.poisoning === 1 ? '' : 's'} hidden from the transfers table.  `);
  if (report.window) lines.push(`**${report.window}**  `);
  lines.push('');
  lines.push('## Summary', '', report.summary, '');
  if (report.valueMoved) {
    const moved = report.valueMoved;
    lines.push('## Value moved', '');
    lines.push(`**Total value moved:** ${formatUsd(moved.totalUsd)} · ${moved.pricedCount} priced transfer${moved.pricedCount === 1 ? '' : 's'} · ${moved.unpricedCount} unpriced  `);
    lines.push(`**Priced at transfer time:** ${moved.pricedAt ? new Date(moved.pricedAt).toISOString() : 'time unavailable'}  `);
    for (const wallet of moved.topWallets) lines.push(`- ${wallet.name} · ${formatUsd(wallet.usd)}`);
    if (moved.toExchangesUsd > 0) lines.push(`- Moved to exchanges · ${formatUsd(moved.toExchangesUsd)}`);
    if (moved.toBridgesUsd > 0) lines.push(`- Moved to bridges · ${formatUsd(moved.toBridgesUsd)}`);
    lines.push('', `_${moved.attribution}_`, '');
  }
  lines.push('## Key wallets', '');
  for (const wallet of report.keyWallets) {
    lines.push(`- **${wallet.name}**${wallet.labelNote ? ` (${wallet.labelNote})` : ''} · ${wallet.role} · in ${wallet.inText} · out ${wallet.outText}${wallet.note ? ` · ${wallet.note}` : ''} · \`${wallet.address}\``);
  }
  lines.push('', '## Top flows', '');
  for (const flow of report.topFlows) lines.push(`- ${stamp(flow.time)} · ${flow.direction} · ${flow.amount} (${flow.usd}) · \`${flow.counterparty}\`${flow.label ? ` · ${flow.label}` : ''}${flow.memo ? ` · memo "${flow.memo}"` : ''} · \`${flow.signature}\``);
  lines.push('', '## Bridges out', '');
  if (!report.bridges.length) lines.push('- No bridge transfers found.');
  for (const bridge of report.bridges) lines.push(`- ${bridge.bridge} · sent ${bridge.sent}${bridge.received ? ` · received ${bridge.received} after fees` : ''} · destination ${bridge.destination} (${bridge.destinations})${bridge.status ? ` · ${bridge.status}` : ''}${bridge.unavailable ? ' · destination details unavailable' : ''} · \`${bridge.signature}\``);
  lines.push('', '## Bridges in', '');
  if (!(report.bridgesIn ?? []).length) lines.push('- No bridge transfers received.');
  for (const bridge of report.bridgesIn ?? []) lines.push(`- ${bridge.bridge} · received ${bridge.sent} on Solana${bridge.chain ? ` · source ${bridge.chain}` : ''}${bridge.address ? ` · \`${bridge.address}\`` : ''}${bridge.status ? ` · ${bridge.status}` : ''} · \`${bridge.signature}\``);
  if (report.bridgeReconciliation) {
    const rec = report.bridgeReconciliation;
    lines.push('', '## Bridge reconciliation', '', `- ${rec.metrics.uniqueRequests} requests · ${formatUsd(rec.metrics.outboundUsd)} initiated · ${formatUsd(rec.metrics.outboundRefundedUsd)} verified refunds · ${formatUsd(rec.metrics.outboundNetUsd)} net outstanding · ${rec.metrics.verifiedSettlements} verified settlements`);
    // Refunds the evidence supports but does not confirm are stated beside the
    // confirmed figure, with the effect they would have if they were confirmed.
    const unconfirmed = [
      rec.metrics.corroboratedRefundUsd ? `${formatUsd(rec.metrics.corroboratedRefundUsd)} corroborated` : null,
      rec.metrics.possibleRefundUsd ? `${formatUsd(rec.metrics.possibleRefundUsd)} possible` : null,
      rec.metrics.ambiguousRefundUsd ? `${formatUsd(rec.metrics.ambiguousRefundUsd)} ambiguous` : null,
    ].filter(Boolean);
    if (unconfirmed.length) lines.push(`- Not confirmed: ${unconfirmed.join(' · ')}. Net outstanding would be ${formatUsd(rec.metrics.netOutstandingAssumingPossibleUsd)} if they were confirmed.`);
    for (const request of rec.requests) lines.push(`- ${request.bridge} · ${request.state} · initiated ${request.initiatedUsd}${request.refundedUsd ? ` · refunded ${request.refundedUsd}` : ''} · net ${request.netUsd} · \`${request.signature}\` · ${request.evidence}`);
  }  if (report.destinationWallets?.length) {
    lines.push('', '## Destination wallets', '');
    for (const item of report.destinationWallets) lines.push(`- ${item.chain} · ${item.type} · \`${item.address}\` · balance ${item.balance}${item.tokens ? ` · tokens ${item.tokens}` : ''} · bridged in ${item.bridgedIn || '—'} · sent out ${item.sentOut || '—'}${item.lastActivity ? ` · last activity ${item.lastActivity}` : ''}`);
  }
  if (report.evmMovement?.length) {
    lines.push('', '## EVM movement', '');
    for (const movement of report.evmMovement) lines.push(`- ${stamp(movement.time)} · ${movement.chain} · sent ${movement.sent || '—'}${movement.received ? ` · received ${movement.received}` : ''}${movement.fee ? ` · fee ${movement.fee}` : ''}${movement.rate ? ` · ${movement.rate}` : ''}${movement.status ? ` · ${movement.status}` : ''} · \`${movement.address}\`${movement.tx ? ` · \`${movement.tx}\`` : ''}`);
  }
  if (report.evmMuted) lines.push('', report.evmMuted);
  lines.push('', '## Likely deposit addresses', '');
  if (!report.deposits.length) lines.push('- None found.');
  for (const deposit of report.deposits) lines.push(`- \`${deposit.address}\` · ${deposit.confidence} confidence · ${deposit.reason}`);
  lines.push('', '## Timeline', '');
  for (const item of report.memos ?? []) lines.push(`- ${stamp(item.time)} · **${item.bySubject ? 'Subject memo' : 'Memo'}** · ${item.memo.replace(/[\\`*_<>[\]()#]/g, '\\$&').replace(/\n/g, '  \n  ')} · \`${item.signature}\``);
  for (const entry of report.timeline) lines.push(`- ${stamp(entry.time)} · ${entry.direction} · ${entry.amount} (${entry.usd}) · \`${entry.counterparty}\`${entry.label ? ` · ${entry.label}` : ''}${entry.memo ? ` · memo "${entry.memo}"` : ''}`);
  for (const event of report.events) lines.push(`- ${event.at} · ${event.chain} (manual) · ${event.usd ? `${event.usd} · ` : ''}${event.note}`);
  if (report.notes.length) {
    lines.push('', '## Notes', '');
    for (const note of report.notes) lines.push(`- ${note.target_type === 'transaction' ? 'tx' : 'wallet'} \`${note.target}\` · ${note.body}`);
  }
  if (report.balances.length) lines.push('', '## Current balances', '', ...report.balances.map(item => `- ${item}`));
  lines.push('', '---', '', report.disclaimer, '', report.footer);
  return lines.join('\n');
}

export function downloadText(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  // The anchor has to be in the document for the click to count as a download,
  // and the URL must outlive the click: revoking it at once cancels the file.
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function buildReportPdf(jsPDF, report, imageDataUrl) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const margin = 48;
  let y = margin;

  const line = (text, size = 10, style = 'normal', gap = 14) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    for (const part of doc.splitTextToSize(String(text), width - margin * 2)) {
      if (y > doc.internal.pageSize.getHeight() - margin) { doc.addPage(); y = margin; }
      doc.text(part, margin, y);
      y += gap;
    }
  };

  doc.setFillColor(8, 11, 20);
  doc.rect(0, 0, width, 96, 'F');
  doc.setTextColor(20, 232, 181);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('SolTrace', margin, 46);
  doc.setFontSize(11);
  doc.setTextColor(241, 245, 249);
  doc.text(report.title, margin, 68);
  doc.setFontSize(9);
  doc.text(`Case ${report.caseNumber} · generated ${new Date(report.generatedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC`, margin, 84);
  y = 120;
  doc.setTextColor(20, 20, 20);

  line(report.wallet, 9, 'normal', 12);
  line(`${report.stats.pages} pages · ${report.stats.transactions} transactions · ${report.stats.inbound} in / ${report.stats.outbound} out transfers · depth ${report.stats.depth}${report.stats.partial ? ' · partial trace' : ''}`, 9, 'normal', 12);
  line(`Address poisoning: ${report.stats.poisoning} lookalike dust attempt${report.stats.poisoning === 1 ? '' : 's'} hidden from the transfers table.`, 9, 'normal', 18);

  const heading = text => { y += 6; line(text, 13, 'bold', 18); };

  heading('Summary');
  line(report.summary, 10, 'normal', 14);

  if (report.valueMoved) {
    const moved = report.valueMoved;
    heading('Value moved');
    line(`Total value moved ${formatUsd(moved.totalUsd)} · ${moved.pricedCount} priced transfer${moved.pricedCount === 1 ? '' : 's'} · ${moved.unpricedCount} unpriced`, 9, 'normal', 12);
    line(`Priced at transfer time · ${moved.pricedAt ? new Date(moved.pricedAt).toISOString() : 'time unavailable'}`, 9, 'normal', 12);
    for (const wallet of moved.topWallets) line(`• ${wallet.name} · ${formatUsd(wallet.usd)}`, 9, 'normal', 12);
    if (moved.toExchangesUsd > 0) line(`• Moved to exchanges · ${formatUsd(moved.toExchangesUsd)}`, 9, 'normal', 12);
    if (moved.toBridgesUsd > 0) line(`• Moved to bridges · ${formatUsd(moved.toBridgesUsd)}`, 9, 'normal', 12);
    line('Price data by CoinGecko · https://www.coingecko.com/', 9, 'normal', 12);
  }

  heading('Key wallets');
  for (const wallet of report.keyWallets) line(`• ${wallet.name}${wallet.labelNote ? ` (${wallet.labelNote})` : ''} · ${wallet.role} · in ${wallet.inText} / out ${wallet.outText}${wallet.note ? ` · ${wallet.note}` : ''} · ${wallet.address}`, 9, 'normal', 12);

  heading('Top flows');
  for (const flow of report.topFlows) line(`• ${stamp(flow.time)} · ${flow.direction} · ${flow.amount} (${flow.usd}) · ${flow.counterparty}${flow.label ? ` · ${flow.label}` : ''}${flow.memo ? ` · memo ${flow.memo}` : ''}`, 9, 'normal', 12);

  heading('Bridges out');
  if (!report.bridges.length) line('No bridge transfers found.', 9);
  for (const bridge of report.bridges) line(`• ${bridge.bridge} · sent ${bridge.sent}${bridge.received ? ` · received ${bridge.received} after fees` : ''} · destination ${bridge.destination} · ${bridge.destinations}${bridge.status ? ` · ${bridge.status}` : ''}${bridge.unavailable ? ' · destination details unavailable' : ''}`, 9, 'normal', 12);

  heading('Bridges in');
  if (!(report.bridgesIn ?? []).length) line('No bridge transfers received.', 9);
  for (const bridge of report.bridgesIn ?? []) line(`• ${bridge.bridge} · received ${bridge.sent} on Solana${bridge.chain ? ` · source ${bridge.chain}` : ''}${bridge.address ? ` · ${bridge.address}` : ''}`, 9, 'normal', 12);

  if (report.bridgeReconciliation) {
    const rec = report.bridgeReconciliation;
    heading('Bridge reconciliation');
    line(`${rec.metrics.uniqueRequests} requests · ${formatUsd(rec.metrics.outboundUsd)} initiated · ${formatUsd(rec.metrics.outboundRefundedUsd)} verified refunds · ${formatUsd(rec.metrics.outboundNetUsd)} net outstanding · ${rec.metrics.verifiedSettlements} verified settlements`, 9, 'normal', 12);
    const unconfirmed = [
      rec.metrics.corroboratedRefundUsd ? `${formatUsd(rec.metrics.corroboratedRefundUsd)} corroborated` : null,
      rec.metrics.possibleRefundUsd ? `${formatUsd(rec.metrics.possibleRefundUsd)} possible` : null,
      rec.metrics.ambiguousRefundUsd ? `${formatUsd(rec.metrics.ambiguousRefundUsd)} ambiguous` : null,
    ].filter(Boolean);
    if (unconfirmed.length) line(`Not confirmed: ${unconfirmed.join(' · ')}. Net outstanding would be ${formatUsd(rec.metrics.netOutstandingAssumingPossibleUsd)} if they were confirmed.`, 9, 'normal', 11);
    for (const request of rec.requests) line(`• ${request.bridge} · ${request.state} · initiated ${request.initiatedUsd}${request.refundedUsd ? ` · refunded ${request.refundedUsd}` : ''} · net ${request.netUsd}`, 9, 'normal', 12);
  }

  if (report.destinationWallets?.length) {
    heading('Destination wallets');
    for (const item of report.destinationWallets) line(`• ${item.chain} · ${item.type} · ${item.address} · balance ${item.balance}${item.tokens ? ` · tokens ${item.tokens}` : ''} · bridged in ${item.bridgedIn || '—'} / sent out ${item.sentOut || '—'}`, 9, 'normal', 12);
  }
  if (report.evmMovement?.length) {
    heading('EVM movement');
    for (const movement of report.evmMovement) line(`• ${stamp(movement.time)} · ${movement.chain} · sent ${movement.sent || '—'}${movement.received ? ` · received ${movement.received}` : ''}${movement.fee ? ` · fee ${movement.fee}` : ''}${movement.rate ? ` · ${movement.rate}` : ''} · ${movement.address}`, 9, 'normal', 12);
  }
  if (report.evmMuted) line(report.evmMuted, 9, 'normal', 12);

  heading('Likely deposit addresses');
  if (!report.deposits.length) line('None found.', 9);
  for (const deposit of report.deposits) line(`• ${deposit.address} · ${deposit.confidence} confidence · ${deposit.reason}`, 9, 'normal', 12);

  heading('Timeline');
  for (const item of report.memos ?? []) line(`${stamp(item.time)} · ${item.bySubject ? 'Subject memo' : 'Memo'}: ${item.memo} · ${item.signature}`, 9, item.bySubject ? 'bold' : 'normal', 12);
  for (const entry of report.timeline.slice(0, 30)) line(`• ${stamp(entry.time)} · ${entry.direction} · ${entry.amount} (${entry.usd}) · ${entry.counterparty}${entry.label ? ` · ${entry.label}` : ''}${entry.memo ? ` · memo ${entry.memo}` : ''}`, 9, 'normal', 12);
  for (const event of report.events) line(`• ${event.at} · ${event.chain} (manual) · ${event.note}`, 9, 'normal', 12);

  if (report.notes.length) {
    heading('Notes');
    for (const note of report.notes) line(`• ${note.target} · ${note.body}`, 9, 'normal', 12);
  }

  if (imageDataUrl) {
    heading('Graph snapshot');
    const imageWidth = width - margin * 2;
    const imageHeight = imageWidth * 0.52;
    if (y + imageHeight > doc.internal.pageSize.getHeight() - margin) { doc.addPage(); y = margin; }
    doc.addImage(imageDataUrl, 'PNG', margin, y, imageWidth, imageHeight);
    y += imageHeight + 12;
  }

  y += 8;
  line(report.disclaimer, 9, 'bold', 13);
  line(report.footer, 9);
  return doc;
}

// 1200×675 summary card sized for an X post.
export function summaryCardDataUrl(report) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 1200, 675);
  gradient.addColorStop(0, '#080b14');
  gradient.addColorStop(0.6, '#0b1120');
  gradient.addColorStop(1, '#101827');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, 675);
  ctx.strokeStyle = 'rgba(20,232,181,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 1144, 619);

  ctx.fillStyle = '#14e8b5';
  ctx.font = 'bold 30px Inter, Arial, sans-serif';
  ctx.fillText('SolTrace', 64, 96);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px Inter, Arial, sans-serif';
  ctx.fillText(`Case ${report.caseNumber}`, 64, 128);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 40px Inter, Arial, sans-serif';
  ctx.fillText(report.title.replace('Case report · ', ''), 64, 196);

  const stats = [
    [String(report.stats.transactions), 'transactions'],
    [`${report.stats.inbound}/${report.stats.outbound}`, 'transfers in/out'],
    [String(report.bridges.length), 'bridge transfers'],
    [String(report.deposits.length), 'deposit signals'],
    [String(report.stats.poisoning), 'poisoning attempts'],
  ];
  stats.forEach(([value, label], index) => {
    const x = 64 + index * 214;
    ctx.fillStyle = '#14e8b5';
    ctx.font = 'bold 44px Inter, Arial, sans-serif';
    ctx.fillText(value, x, 300);
    ctx.fillStyle = '#aab6c8';
    ctx.font = '18px Inter, Arial, sans-serif';
    ctx.fillText(label, x, 330);
  });

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '20px Inter, Arial, sans-serif';
  const summary = report.summary.length > 190 ? `${report.summary.slice(0, 187)}…` : report.summary;
  wrap(ctx, summary, 64, 392, 1072, 30);

  if (report.keyWallets.length) {
    ctx.fillStyle = '#14e8b5';
    ctx.font = 'bold 17px Inter, Arial, sans-serif';
    ctx.fillText('Key wallets', 64, 486);
    ctx.font = '15px Inter, Arial, sans-serif';
    report.keyWallets.slice(0, 2).forEach((wallet, index) => {
      ctx.fillStyle = '#aab6c8';
      const line = `${wallet.name} · ${wallet.role} · in ${wallet.inText} / out ${wallet.outText}`;
      ctx.fillText(line.length > 118 ? `${line.slice(0, 116)}…` : line, 64, 508 + index * 20);
    });
  }

  if (report.notes.length) {
    ctx.fillStyle = '#14e8b5';
    ctx.font = 'bold 17px Inter, Arial, sans-serif';
    ctx.fillText('Notes', 64, 548);
    ctx.font = '14px Inter, Arial, sans-serif';
    ctx.fillStyle = '#aab6c8';
    report.notes.slice(0, 2).forEach((note, index) => {
      const line = `${note.target_type === 'transaction' ? 'tx' : 'wallet'} ${note.target} · ${note.body}`;
      ctx.fillText(line.length > 118 ? `${line.slice(0, 116)}…` : line, 64, 566 + index * 18);
    });
  }

  ctx.fillStyle = '#7f8ea3';
  ctx.font = '13px Inter, Arial, sans-serif';
  const footerStats = [`${report.keyWallets.length} key wallets`, `${report.stats.notes} notes`, `${report.stats.poisoning} poisoning attempts`];
  if (report.valueMoved) footerStats.unshift(`Value moved ${formatUsd(report.valueMoved.totalUsd)}`);
  ctx.fillText(footerStats.join(' · '), 64, 606);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px Inter, Arial, sans-serif';
  ctx.fillText(report.disclaimer, 64, 626);
  if (report.valueMoved) {
    ctx.fillStyle = '#7f8ea3';
    ctx.font = '12px Inter, Arial, sans-serif';
    ctx.fillText('Price data by CoinGecko · coingecko.com', 64, 648);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#14e8b5';
  ctx.fillText('sol-trace.app', 1136, 626);
  ctx.textAlign = 'left';
  return canvas.toDataURL('image/png');
}

function wrap(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth) {
      ctx.fillText(current, x, y);
      y += lineHeight;
      current = word;
    } else current = next;
  }
  if (current) ctx.fillText(current, x, y);
}

// Drawn from the trace data rather than captured from the DOM, so the snapshot is
// identical in the PDF, the PNG card and every browser.
export function graphSnapshotDataUrl({ root, peers, labels }, width = 1000, height = 560) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1e2a3a';
  ctx.fillRect(0, 0, width, height);

  const ranked = [...peers.entries()]
    .map(([address, flows]) => ({ address, in: flows.in.length, out: flows.out.length, total: flows.in.length + flows.out.length }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.33;

  ranked.forEach((peer, index) => {
    const angle = (index / Math.max(1, ranked.length)) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    peer.x = x;
    peer.y = y;
    ctx.strokeStyle = peer.in >= peer.out ? 'rgba(31,138,82,0.9)' : 'rgba(154,59,59,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
  });

  ctx.fillStyle = '#7ee7ff';
  ranked.forEach(peer => { ctx.beginPath(); ctx.arc(peer.x, peer.y, 9, 0, Math.PI * 2); ctx.fill(); });
  ctx.fillStyle = '#7dffa8';
  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.font = '13px Inter, Arial, sans-serif';
  ctx.fillStyle = '#e6f3ff';
  ranked.forEach(peer => {
    const label = labels.get(peer.address)?.entity ?? `${peer.address.slice(0, 4)}…${peer.address.slice(-4)}`;
    ctx.fillText(label, Math.max(40, Math.min(width - 40, peer.x)), peer.y + 26);
  });
  ctx.font = 'bold 13px Inter, Arial, sans-serif';
  ctx.fillStyle = '#04140f';
  ctx.fillText('root', cx, cy + 5);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px Inter, Arial, sans-serif';
  ctx.fillText(`Counterparty network · ${root.slice(0, 4)}…${root.slice(-4)} · green inflow, red outflow`, 20, height - 34);
  ctx.fillText(DISCLAIMER, 20, height - 16);
  return canvas.toDataURL('image/png');
}

export function downloadDataUrl(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.click();
}