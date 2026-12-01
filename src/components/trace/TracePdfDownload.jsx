import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';

export default function TracePdfDownload({ view, balances, checkingBalances }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function download() {
    setBusy(true);
    setError(false);
    try {
      const [{ jsPDF }, { buildTracePdf }] = await Promise.all([
        import('jspdf'), import('@/lib/trace-pdf'),
      ]);
      const bridges = view.rows.filter(row => row.bridgeCandidate).flatMap(row =>
        queryClient.getQueryData(['circle-transfer', row.sig])?.movements?.map(path => ({ ...path, signature: row.sig })) ?? []);
      buildTracePdf(jsPDF, view, bridges, balances).save(`soltrace-${view.root}.pdf`);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-4">
    <button data-command="export" type="button" className="action disabled:opacity-50" disabled={busy || checkingBalances} onClick={download}>
      <Download size={16} aria-hidden="true"/>{busy ? 'Preparing PDF…' : checkingBalances ? 'Checking balances…' : 'Download PDF report'}
    </button>
    {error && <p role="alert">The PDF could not be downloaded. Try again.</p>}
  </div>;
}