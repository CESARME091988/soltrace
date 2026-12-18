import { useState } from 'react';
import { Download, FileText, Image as ImageIcon, Link2 } from 'lucide-react';
import { downloadText, reportMarkdown } from '@/lib/case-report';

export default function TraceCaseExport({ report, snapshot, publicLink }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const base = `soltrace-case-${report.wallet.slice(0, 6)}`;

  async function withReport(task, label) {
    setBusy(label);
    setError('');
    try {
      const lib = await import('@/lib/case-report');
      await task(lib);
    } catch {
      setError('The export could not be built. Try again.');
    } finally {
      setBusy('');
    }
  }

  const pdf = () => withReport(async lib => {
    const { jsPDF } = await import('jspdf');
    const image = lib.graphSnapshotDataUrl(snapshot);
    lib.buildReportPdf(jsPDF, report, image).save(`${base}.pdf`);
  }, 'pdf');

  const png = () => withReport(async lib => lib.downloadDataUrl(lib.summaryCardDataUrl(report), `${base}-card.png`), 'png');

  const markdown = () => {
    setError('');
    try { downloadText(reportMarkdown(report), `${base}.md`); }
    catch { setError('The Markdown export could not be built. Try again.'); }
  };

  return <div className="case-export">
    <div className="case-export-actions">
      <button type="button" className="action" disabled={!!busy} onClick={pdf}><Download size={15} aria-hidden="true"/> {busy === 'pdf' ? 'Building PDF…' : 'Export PDF'}</button>
      <button type="button" className="st-btn-quiet" disabled={!!busy} onClick={png}><ImageIcon size={14} aria-hidden="true"/> {busy === 'png' ? 'Building card…' : 'PNG summary card'}</button>
      <button type="button" className="st-btn-quiet" disabled={!!busy} onClick={markdown}><FileText size={14} aria-hidden="true"/> {busy === 'md' ? 'Writing…' : 'Markdown'}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <p className="case-export-note"><Link2 size={13} aria-hidden="true"/> A public link is never created here. Publishing stays opt-in through Share investigation, and only the pages already saved are published.</p>
    {publicLink}
    <p className="case-export-note">Every export ends with the observation notice and the SolTrace footer.</p>
  </div>;
}