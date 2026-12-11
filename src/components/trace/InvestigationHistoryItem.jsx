import { Link } from '@tanstack/react-router';
import { traceDepthLabel, utc } from '@/lib/trace-model';
import { isFreeInvestigation } from '@/lib/investigation-access';

export default function InvestigationHistoryItem({ item, label }) {
  const free = item.tier === 'free';
  return <li className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card p-3">
    <div className="min-w-0 space-y-1">
      <span className="inline-flex rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{isFreeInvestigation(item) ? 'Free · Full Investigation' : label}</span>
      {item.name && <div className="text-sm font-semibold">{item.name}</div>}
      <div className="break-all font-mono text-sm">{item.wallet}</div>
      <p className="!m-0 text-sm text-muted-foreground">
        {traceDepthLabel(item.depth === 'unlimited' ? 'unlimited' : Number(item.depth))} · Started {utc(Date.parse(item.created_date) / 1000)}
        {free ? ' · Results not saved' : !isFreeInvestigation(item) && ` · Available until ${utc(Date.parse(item.access_until) / 1000)}`}
      </p>
    </div>
    {!free && <Link className="inline-flex items-center rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:brightness-110" to="/trace/$investigationId" params={{ investigationId: item.id }}>Open investigation</Link>}
  </li>;
}