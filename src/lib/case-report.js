import { short, tokenName, utc } from '@/lib/trace-model';
import { formatUnits } from '@/components/Amount';
import { formatUsd, amountText } from '@/lib/trace-insights';
import { categoryLabel } from '@/lib/entity-labels';

export const DISCLAIMER = 'Observation, not attribution. On-chain data only; no wallet or person is accused.';
export const FOOTER = 'Traced with SolTrace — sol-trace.app';

const amount = (units, decimals, token) => `${formatUnits(units, decimals)} ${tokenName(token)}`;

export function buildCaseReport({ view, findings, caseFile, labels, insights, destinations, balances }) {
  const pins = (caseFile?.pins ?? []).map(pin => ({
    ...pin,
    label: labels.get(pin.address) ?? null,
  }));
  const keyWallets = pins.length ? pins : [...findings.peers.entries()]
    .sort((a, b) => (b[1].in.length + b[1].out.length) - (a[1].in.length + a[1].out.length))
    .slice(0, 5)
    .map(([address, flows]) => ({
      address,
      role: 'unknown',
      label: labels.get(address) ?? null,
      in: flows.in.length,
      out: flows.out.length,
    }));
  return {
    title: `Case report · ${short(view.root)}`,
    caseNumber: caseFile?.case_number ?? `ST-${view.root.slice(0, 4)}-${view.root.slice(-4)}`.toUpperCase(),
    wallet: view.root,
    generatedAt: new Date().toISOString(),
    summary: caseFile?.summary?.trim() || autoSummary(view, findings, insights),
    stats: {
      pages: view.pages,
      transactions: view.rows.length,
      inbound: findings.incoming,
      outbound: findings.outgoing,
      depth: view.depth,
      partial: view.remaining > 0,
    },
    keyWallets,
    topFlows: insights.largest.map(entry => ({
      time: entry.time,
      direction: entry.inbound ? 'In' : 'Out',
      amount: amount(entry.units, entry.decimals, entry.token),
      usd: formatUsd(entry.usd),
      counterparty: entry.counterparty,
      label: labels.get(entry.counterparty)?.entity ?? '',
      signature: entry.signature,
    })),
    bridges: insights.bridged.map(item => ({
      bridge: item.bridge.name,
      amount: amount(item.units, item.decimals, item.token),
      destinations: item.bridge.destinations,
      destination: destinations[item.key] || item.parsedDestination || 'Not recorded',
      signature: item.signature,
      time: item.time,
    })),
    deposits: insights.deposits.map(deposit => ({ address: deposit.address, confidence: deposit.confidence, reason: deposit.reason })),
    timeline: insights.timeline.slice(0, 40).map(entry => ({
      time: entry.time,
      direction: entry.inbound ? 'In' : 'Out',
      amount: amount(entry.units, entry.decimals, entry.token),
      usd: formatUsd(entry.usd),
      counterparty: entry.counterparty,
      label: labels.get(entry.counterparty)?.entity ?? '',
      signature: entry.signature,
    })),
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
  if (insights.bridged.length) parts.push(`${insights.bridged.length} bridge transfer(s) leave Solana through ${[...new Set(insights.bridged.map(item => item.bridge.name))].join(', ')}.`);
  if (insights.deposits.length) parts.push(`${insights.deposits.length} wallet(s) look like exchange deposit addresses.`);
  return parts.join(' ');
}

const stamp = seconds => (seconds ? utc(seconds) : 'Time unavailable');

export function reportMarkdown(report) {
  const lines = [];
  lines.push(`# ${report.title}`, '');
  lines.push(`**Case number:** ${report.caseNumber}  `);
  lines.push(`**Wallet:** \`${report.wallet}\`  `);
  lines.push(`**Generated:** ${new Date(report.generatedAt).toISOString()}  `);
  lines.push(`**Scope:** ${report.stats.pages} pages · ${report.stats.transactions} transactions · ${report.stats.inbound} in / ${report.stats.outbound} out transfers · depth ${report.stats.depth}${report.stats.partial ? ' · partial' : ''}`, '');
  lines.push('## Summary', '', report.summary, '');
  lines.push('## Key wallets', '');
  for (const wallet of report.keyWallets) {
    lines.push(`- \`${wallet.address}\` · ${wallet.role}${wallet.label ? ` · ${wallet.label.entity} (${categoryLabel(wallet.label.category)})` : ''}${wallet.in != null ? ` · in ${wallet.in} / out ${wallet.out}` : ''}${wallet.note ? ` · ${wallet.note}` : ''}`);
  }
  lines.push('', '## Top flows', '');
  for (const flow of report.topFlows) lines.push(`- ${stamp(flow.time)} · ${flow.direction} · ${flow.amount} (${flow.usd}) · \`${flow.counterparty}\`${flow.label ? ` · ${flow.label}` : ''} · \`${flow.signature}\``);
  lines.push('', '## Bridges out', '');
  if (!report.bridges.length) lines.push('- No bridge transfers found.');
  for (const bridge of report.bridges) lines.push(`- ${bridge.bridge} · ${bridge.amount} · destination ${bridge.destination} (${bridge.destinations}) · \`${bridge.signature}\``);
  lines.push('', '## Likely deposit addresses', '');
  if (!report.deposits.length) lines.push('- None found.');
  for (const deposit of report.deposits) lines.push(`- \`${deposit.address}\` · ${deposit.confidence} confidence · ${deposit.reason}`);
  lines.push('', '## Timeline', '');
  for (const entry of report.timeline) lines.push(`- ${stamp(entry.time)} · ${entry.direction} · ${entry.amount} (${entry.usd}) · \`${entry.counterparty}\`${entry.label ? ` · ${entry.label}` : ''}`);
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
  link.click();
  URL.revokeObjectURL(url);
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
  line(`${report.stats.pages} pages · ${report.stats.transactions} transactions · ${report.stats.inbound} in / ${report.stats.outbound} out transfers · depth ${report.stats.depth}${report.stats.partial ? ' · partial trace' : ''}`, 9, 'normal', 18);

  const heading = text => { y += 6; line(text, 13, 'bold', 18); };

  heading('Summary');
  line(report.summary, 10, 'normal', 14);

  heading('Key wallets');
  for (const wallet of report.keyWallets) line(`• ${wallet.address} · ${wallet.role}${wallet.label ? ` · ${wallet.label.entity}` : ''}${wallet.note ? ` · ${wallet.note}` : ''}`, 9, 'normal', 12);

  heading('Top flows');
  for (const flow of report.topFlows) line(`• ${stamp(flow.time)} · ${flow.direction} · ${flow.amount} (${flow.usd}) · ${flow.counterparty}${flow.label ? ` · ${flow.label}` : ''}`, 9, 'normal', 12);

  heading('Bridges out');
  if (!report.bridges.length) line('No bridge transfers found.', 9);
  for (const bridge of report.bridges) line(`• ${bridge.bridge} · ${bridge.amount} · destination ${bridge.destination} · ${bridge.destinations}`, 9, 'normal', 12);

  heading('Likely deposit addresses');
  if (!report.deposits.length) line('None found.', 9);
  for (const deposit of report.deposits) line(`• ${deposit.address} · ${deposit.confidence} confidence · ${deposit.reason}`, 9, 'normal', 12);

  heading('Timeline');
  for (const entry of report.timeline.slice(0, 30)) line(`• ${stamp(entry.time)} · ${entry.direction} · ${entry.amount} (${entry.usd}) · ${entry.counterparty}${entry.label ? ` · ${entry.label}` : ''}`, 9, 'normal', 12);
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
  ];
  stats.forEach(([value, label], index) => {
    const x = 64 + index * 268;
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
    ctx.fillText('Key wallets', 64, 500);
    ctx.font = '15px Inter, Arial, sans-serif';
    report.keyWallets.slice(0, 3).forEach((wallet, index) => {
      ctx.fillStyle = '#aab6c8';
      const name = wallet.label?.entity ?? `${wallet.address.slice(0, 4)}…${wallet.address.slice(-4)}`;
      const note = wallet.note ? ` · ${wallet.note}` : '';
      const line = `${name} · ${wallet.role}${note}`;
      ctx.fillText(line.length > 96 ? `${line.slice(0, 94)}…` : line, 64, 526 + index * 22);
    });
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px Inter, Arial, sans-serif';
  ctx.fillText(report.disclaimer, 64, 590);
  ctx.fillStyle = '#14e8b5';
  ctx.fillText('sol-trace.app', 64, 620);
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