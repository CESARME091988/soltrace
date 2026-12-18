import { formatUnits } from '@/components/Amount';
import { totals, traceDepthLabel, utc } from '@/lib/trace-model';
import { writeMemecoinEvidence } from '@/lib/trace-pdf-memecoin';
import { writeBridgeEvidence } from '@/lib/trace-pdf-bridge';
import { walletBalanceAmounts, walletBalanceTime } from '@/lib/wallet-balance-format';

const explorerPaths = { transaction: 'tx', account: 'account', mint: 'token' };

export function buildTracePdf(Pdf, view, bridges = [], balances) {
  const doc = new Pdf({ unit: 'pt', format: 'a4' });
  const { width, height } = doc.internal.pageSize;
  const margin = 38, lineHeight = 14;
  let y = 44;
  function text(value, { size = 10, mono = false, bold = false, url } = {}) {
    doc.setFont(mono ? 'courier' : 'helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const originalColor = doc.getTextColor();
    for (const line of doc.splitTextToSize(String(value), width - margin * 2)) {
      if (y > height - 52) { doc.addPage(); y = 44; }
      if (url) {
        doc.setTextColor('#1d4ed8');
        doc.textWithLink(line, margin, y, { url });
        doc.setTextColor(originalColor);
      } else doc.text(line, margin, y);
      y += Math.max(lineHeight, size + 4);
    }
  }
  function evidenceLink(label, value, kind) {
    const pattern = kind === 'transaction' ? /^[1-9A-HJ-NP-Za-km-z]{64,90}$/ : /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
    const url = pattern.test(value) ? `https://solscan.io/${explorerPaths[kind]}/${value}` : undefined;
    text(`${label}: ${value}`, { mono: true, url });
  }
  const heading = value => { y += 10; text(value, { size: 13, bold: true }); };
  const amount = t => `${formatUnits(t.units, t.decimals)} ${t.token}`;
  doc.setProperties({ title: 'SolTrace wallet investigation', subject: 'Finalized Solana mainnet history' });
  text('SolTrace | Wallet investigation', { size: 21, bold: true });
  text(`Exported ${utc(Date.now() / 1000)}`);
  evidenceLink('Wallet', view.root, 'account');
  text(`Solana mainnet | Finalized history | Requested depth: ${traceDepthLabel(view.depth)}`);
  text(`${view.pages} pages retrieved | ${view.rows.length} unique transactions`);
  text(view.remaining ? 'Partial trace: more history remains. Historical transfer totals reflect only downloaded pages.' : 'Trace finished at the requested depth. Coverage is limited to the history returned by Helius.');
  text('Transaction history covers Solana. Parsed transfers alone do not establish wallet ownership or cross-chain links.');
  text('Blue evidence links open the corresponding record in its blockchain explorer.');
  heading('Current wallet balances | Solana mainnet');
  if (balances) {
    for (const value of walletBalanceAmounts(balances)) text(value, { mono: true });
    text(`Checked ${walletBalanceTime(balances)}`);
  } else text('Balances unavailable at export.');
  const transfers = view.rows.flatMap(row => row.transfers).filter(t => t.a !== t.b);
  for (const [label, field] of [['Wallet inflows', 'b'], ['Wallet outflows', 'a']]) {
    heading(label);
    const amounts = totals(transfers.filter(t => t[field] === view.root));
    if (!amounts.length) text('None in the retrieved history.');
    for (const t of amounts) text(amount(t), { mono: true });
  }
  const evidence = { heading, text, evidenceLink, keepTogether: lines => {
    if (y + lines * lineHeight > height - 52) { doc.addPage(); y = 44; }
  } };
  writeBridgeEvidence(bridges, evidence);
  writeMemecoinEvidence(view, evidence);
  heading('Transaction evidence');
  const rows = [...view.rows].sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
  for (const [i, row] of rows.entries()) {
    if (y > height - 94) { doc.addPage(); y = 44; }
    y += 7;
    text(`${i + 1}. ${utc(row.time)} | ${row.failed ? 'Failed' : 'Succeeded'} | ${row.type || 'Unknown type'} | ${row.source || 'Unlabeled source'}`, { bold: true });
    evidenceLink('Signature', row.sig, 'transaction');
    if (row.memo) text(`${row.bySubject ? 'Subject memo' : 'Memo'}: ${row.memo}`, { bold: !!row.bySubject });
    for (const program of row.programs) evidenceLink('Program', program, 'account');
    for (const t of row.transfers) {
      evidenceLink('From', t.a, 'account');
      evidenceLink('To', t.b, 'account');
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