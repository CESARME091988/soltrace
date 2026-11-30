import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

export default function CaseChapters({ to, title, chapters }) {
  return <nav aria-label={`${title} chapters`} className="border-b bg-card py-4">
    <div className="rwrap flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
      <Link to="/" hash="case-file" className="inline-flex items-center gap-2 font-semibold">
        <ArrowLeft size={16} aria-hidden="true" /> Case File
      </Link>
      <span className="font-mono text-xs text-muted-foreground">{title}</span>
      <ul className="flex basis-full flex-wrap gap-x-4 gap-y-2 sm:basis-auto">
        {chapters.map(([hash, label]) => <li key={hash}>
          <Link to={to} hash={hash} className="underline-offset-4 hover:underline">{label}</Link>
        </li>)}
      </ul>
    </div>
  </nav>;
}