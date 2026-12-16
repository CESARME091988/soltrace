import { useState } from 'react';
import { Share2 } from 'lucide-react';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import ShareComposer from '@/components/share/ShareComposer';
import PublishInvestigation from '@/components/share/PublishInvestigation';

export default function ShareReport({ view, tier, node, merged = true, caseNode, investigationId, busy }) {
  const [open, setOpen] = useState(false);
  const investigation = !!view && !node;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><button data-command="share" type="button" className="action inline-flex items-center gap-2"><Share2 size={16} aria-hidden="true"/> {investigation ? 'Share investigation' : 'Share'}</button></DialogTrigger>
    <DialogContent overlayClassName="z-[100]" className="z-[100] max-h-[88dvh] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto">
      <DialogTitle>{investigation ? 'Share this investigation' : 'Share this report'}</DialogTitle>
      <DialogDescription>{investigation ? investigationId ? 'Publish the interactive report inside SolTrace, or share a separate public snapshot link.' : 'Sharing publishes a read-only snapshot that anyone with the link can open. Find the link again in Shared investigations. The snapshot may appear in Most shared investigations.' : 'Preview the exact text before copying. Copying or downloading makes the included evidence public. The report may appear in Most shared investigations.'}</DialogDescription>
      {open && investigationId && <>
        <PublishInvestigation investigationId={investigationId} pages={view.pages} partial={view.remaining > 0} busy={busy}/>
        <h3 className="text-sm font-semibold">Share a public snapshot link</h3>
        <p className="text-sm text-muted-foreground">Anyone with that link can view the snapshot, and it may appear in Most shared investigations.</p>
      </>}
      {open && <ShareComposer view={view} tier={tier} node={node} merged={merged} caseNode={caseNode} completedTrace={investigation && view.pages > 0 && view.remaining === 0 && !busy && !view.msg}/>}
    </DialogContent>
  </Dialog>;
}