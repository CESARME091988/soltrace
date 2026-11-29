import { useState } from 'react';
import { Share2 } from 'lucide-react';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import ShareComposer from '@/components/share/ShareComposer';

export default function ShareReport({ view, tier, node, merged = true, caseNode }) {
  const [open, setOpen] = useState(false);
  const investigation = !!view && !node;
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><button type="button" className="action inline-flex items-center gap-2"><Share2 size={16} aria-hidden="true"/> {investigation ? 'Share investigation' : 'Share'}</button></DialogTrigger>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto">
      <DialogTitle>{investigation ? 'Share this investigation' : 'Share this report'}</DialogTitle>
      <DialogDescription>{investigation ? 'Sharing publishes a read-only snapshot that anyone with the link can open. Find the link again in Shared investigations. The snapshot may appear in Most shared investigations.' : 'Preview the exact text before copying. Copying or downloading makes the included evidence public. The report may appear in Most shared investigations.'}</DialogDescription>
      {open && <ShareComposer view={view} tier={tier} node={node} merged={merged} caseNode={caseNode}/>}
    </DialogContent>
  </Dialog>;
}