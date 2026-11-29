import { useState } from 'react';
import { Download } from 'lucide-react';

export default function TracePdfDownload({ view }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function download() {
    setBusy(true);
    setError(false);
    try {
      const [{ jsPDF }, { buildTracePdf }] = await Promise.all([
        import('jspdf'), import('@/lib/trace-pdf'),
      ]);
      buildTracePdf(jsPDF, view).save(`soltrace-${view.root}.pdf`);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-4">
    <button type="button" className="action disabled:opacity-50" disabled={busy} onClick={download}>
      <Download size={16} aria-hidden="true"/>{busy ? 'Preparing PDF…' : 'Download PDF report'}
    </button>
    {error && <p role="alert">The PDF could not be downloaded. Try again.</p>}
  </div>;
}