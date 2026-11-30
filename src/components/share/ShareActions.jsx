import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { platforms, sharePost } from '@/lib/share-posts';
import { soltraceSiteUrl } from '@/lib/soltrace-page-meta';
import { hasSharedReport, publishCaseShare, publishSharedReport, recordReportShare } from '@/lib/share-server';
import { useWalletBalances } from '@/hooks/useWalletBalances';
import { base44 } from '@/api/base44Client';

export default function ShareActions({ id, report, caseReport, path, publication, full, investigation, completedTrace, onPublished, refresh }) {
  const [selected, select] = useState(investigation ? 'link' : 'x');
  const balances = useWalletBalances({ wallet: report.wallet, shareId: caseReport ? 'case-001' : undefined, enabled: selected === 'png' });
  const [linkReady, setLinkReady] = useState(false);
  const existingShare = useQuery({ queryKey: ['public-share-exists', id], enabled: !!publication && !linkReady, queryFn: () => hasSharedReport({ data: id }) });
  const isPublished = !publication || linkReady || existingShare.data === true;
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const preview = useRef(null);
  const options = [...platforms, ...(full ? [['thread', 'Long-form thread'], ...(report.graph?.nodes.length ? [['png', 'Infographic PNG']] : [])] : [])];
  const name = options.find(([key]) => key === selected)?.[1];
  const url = new URL(path, soltraceSiteUrl).href;
  const directLink = investigation && selected === 'link';
  const post = directLink ? url : sharePost(selected === 'png' ? 'caption' : selected, report, url);
  function shareOnX() {
    const intent = new URL('https://x.com/intent/tweet');
    intent.search = new URLSearchParams({ text: report.title, url, hashtags: 'SolTrace' }).toString();
    window.open(intent.href, '_blank', 'noopener,noreferrer');
  }
  async function perform(download = false) {
    if (pending) return;
    setPending(true); setFeedback('');
    let completed = false, published = !publication;
    try {
      const save = publication ? ('report' in publication ? publishSharedReport : publishCaseShare)({ data: publication }).then(result => {
        published = true;
        if (!caseReport && result?.created) base44.analytics.track({ eventName: 'investigation_shared' });
        setLinkReady(true);
        if (investigation) onPublished();
      }) : Promise.resolve();
      if (download) { await save; (await import('@/lib/share-png')).downloadSharePng(report, id, balances.data); }
      else if (publication && typeof ClipboardItem === 'function' && navigator.clipboard?.write) {
        const contents = save.then(() => new Blob([post], { type: 'text/plain' }));
        try { await Promise.all([navigator.clipboard.write([new ClipboardItem({ 'text/plain': contents })]), contents]); }
        catch { await contents; await navigator.clipboard.writeText(post); }
      } else { await save; await navigator.clipboard.writeText(post); }
      completed = true;
      setFeedback(download ? 'Infographic downloaded.' : 'Copied to clipboard.');
      await recordReportShare({ data: { id, platform: download ? 'png' : selected === 'png' ? 'link' : selected } });
      void refresh();
    } catch {
      if (!completed && published && !download) requestAnimationFrame(() => { preview.current?.focus(); preview.current?.select(); });
      setFeedback(completed ? 'Done, but the share count could not be updated.' : published && !download ? 'Clipboard unavailable. The preview is selected for manual copying.' : 'Could not share this report. Try again.');
    } finally { setPending(false); }
  }
  return <>
    <div className="flex flex-wrap gap-2" aria-label="Share format">{options.map(([key, label]) => <button type="button" key={key} aria-pressed={key === selected} disabled={pending} onClick={() => { select(key); setFeedback(''); }} className={`rounded-md border px-3 py-2 text-sm ${key === selected ? 'border-primary text-primary' : ''}`}>{label}</button>)}</div>
    <label className="grid gap-2 text-sm font-semibold">{directLink ? 'Investigation link' : `${name} preview`}
      {directLink ? <input ref={preview} readOnly value={isPublished ? post : ''} placeholder="Publish to create a public link" className="w-full rounded-md border bg-background p-3 font-mono text-sm font-normal text-foreground"/> : <textarea ref={preview} readOnly value={isPublished ? post : sharePost(selected === 'png' ? 'caption' : selected, report, '[Public link appears after publishing]')} className="min-h-56 w-full resize-y rounded-md border bg-background p-3 font-mono text-sm font-normal text-foreground"/>}
    </label>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="action" disabled={pending} onClick={() => perform()}>{pending ? 'Preparing…' : `${isPublished ? 'Copy' : 'Publish and copy'} ${selected === 'png' ? 'infographic caption' : selected === 'link' ? 'link' : `for ${name}`}`}</button>
      {selected === 'png' && <button type="button" className="action" disabled={pending || balances.isPending} onClick={() => perform(true)}>{balances.isPending ? 'Checking balances…' : isPublished ? 'Download PNG' : 'Publish and download PNG'}</button>}
      {completedTrace && isPublished && <button type="button" className="action" disabled={pending} onClick={shareOnX}>Share on X</button>}
      {publication && isPublished && <a href={url} target="_blank" rel="noreferrer" className="self-center underline">Open public link</a>}
    </div>
    <p className="text-sm text-muted-foreground" role="status">{feedback}</p>
  </>;
}