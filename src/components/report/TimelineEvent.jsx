import { ArrowUpRight } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

export default function TimelineEvent({ event: [time, chain, label, detail, number] }) {
  const stamp = time === 'Time unspecified' ? time : `${time} UTC`;
  return <li>
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="timeline-card" style={{ '--event-color': `var(--${chain.toLowerCase()}, hsl(var(--primary)))` }}>
          <span className="timeline-stamp">{stamp}</span>
          <span className="timeline-chain">{chain}</span>
          <span className={number ? 'timeline-number' : 'timeline-number timeline-unreported'}>{number ?? 'Amount not reported'}</span>
          <span className="timeline-label">{label}<ArrowUpRight size={18} aria-hidden="true" /></span>
        </button>
      </DialogTrigger>
      <DialogContent className="z-[81] max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg bg-card p-8" overlayClassName="z-[80]">
        <p className="font-mono text-xs text-muted-foreground">29 Oct 2026 · {stamp}</p>
        <DialogTitle className="text-2xl">{chain}: {label}</DialogTitle>
        {number && <p className="font-mono text-3xl font-medium text-primary">{number}</p>}
        <DialogDescription className="leading-relaxed">{detail}</DialogDescription>
      </DialogContent>
    </Dialog>
  </li>;
}