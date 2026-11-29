import { formatUnits } from '@/components/Amount';
import { totals, traceDepthLabel, utc } from '@/lib/trace-model';
import { writeMemecoinEvidence } from '@/lib/trace-pdf-memecoin';

export function buildTracePdf(Pdf, view) {
  const doc = new Pdf({ unit: 'pt', format: 'a4' });
  const { width, height } = doc.internal.pageSize;
  const margin = 38, lineHeight = 14;
  let y = 44;
  function text(value, { size = 10, mono = false, bold = false } = {}) {
    doc.setFont(mono ? 'courier' : 'helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    for (const line of doc.splitTextToSize(String(value), width - margin * 2)) {
      if (y > height - 52) { doc.addPage(); y = 44; }
      doc.text(line, margin, y);
      y += Math.max(lineHeight, size + 4);
    }
  }
  const heading = value => { y += 10; text(value, { size: 13, bold: true }); };
  const amount = t => `${formatUnits(t.units, t.decimals)} ${t.token}`;
  doc.setProperties({ title: 'SolTrace wallet investigation', subject: 'Finalized Solana mainnet history' });
  text('SolTrace | Wallet investigation', { size: 21, bold: true });
  text(`Exported ${utc(Date.now() / 1000)}`);
  text(`Wallet: ${view.root}`, { mono: true });
  text(`Solana mainnet | Finalized history | Requested depth: ${traceDepthLabel(view.depth)}`);
  text(`${view.pages} pages retrieved | ${view.rows.length} unique transactions`);
  text(view.remaining ? 'Partial trace: more history remains. Totals reflect only downloaded pages.' : 'Trace finished at the requested depth. Coverage is limited to the history returned by Helius.');
  text('This report covers Solana only. Parsed transfers do not establish wallet ownership or cross-chain links.');
  const transfers = view.rows.flatMap(row => row.transfers).filter(t => t.a !== t.b);
  for (const [label, field] of [['Wallet inflows', 'b'], ['Wallet outflows', 'a']]) {
    heading(label);
    const amounts = totals(transfers.filter(t => t[field] === view.root));
    if (!amounts.length) text('None in the retrieved history.');
    for (const t of amounts) text(amount(t), { mono: true });
  }
  writeMemecoinEvidence(view, { heading, text, keepTogether: lines => {
    if (y + lines * lineHeight > height - 52) { doc.addPage(); y = 44; }
  } });
  heading('Transaction evidence');
  const rows = [...view.rows].sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
  for (const [i, row] of rows.entries()) {
    if (y > height - 94) { doc.addPage(); y = 44; }
    y += 7;
    text(`${i + 1}. ${utc(row.time)} | ${row.failed ? 'Failed' : 'Succeeded'} | ${row.type || 'Unknown type'} | ${row.source || 'Unlabeled source'}`, { bold: true });
    text(`Signature: ${row.sig}`, { mono: true });
    for (const program of row.programs) text(`Program: ${program}`, { mono: true });
    for (const t of row.transfers) {
      text(`From: ${t.a}`, { mono: true });
      text(`To:   ${t.b}`, { mono: true });
      text(`Amount: ${amount(t)}`, { mono: true });
    }
  }
  const count = doc.getNumberOfPages();
  for (let page = 1; page <= count; page++) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`SolTrace | ${page} / ${count}`, margin, height - 29);
  }
  return doc;
}