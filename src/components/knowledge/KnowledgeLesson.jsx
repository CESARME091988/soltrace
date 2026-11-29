import { Link } from '@tanstack/react-router';
import { ArrowRight, ExternalLink } from 'lucide-react';
import KnowledgeLab from '@/components/knowledge/KnowledgeLab';
import { topics } from '@/lib/knowledge-topics';
import '@/components/knowledge/knowledge.css';

const chapters = Object.keys(topics);

export default function KnowledgeLesson({ chapter }) {
  const topic = topics[chapter];
  const next = chapters[chapters.indexOf(chapter) + 1];
  return <main className="mx-auto w-full max-w-[1320px] px-4 pb-16 pt-10 sm:px-8 sm:pt-14">
    <header className="mb-7">
      <p className="font-mono text-xs uppercase tracking-[.24em] text-primary">SolTrace / Knowledge</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-6xl">Crypto fundamentals</h1>
      <p className="mt-3 max-w-2xl text-base text-muted-foreground">Learn how transactions move, how networks agree, and what changes when value crosses chains.</p>
    </header>
    <nav aria-label="Knowledge chapters" className="mb-8 flex flex-wrap gap-2">{chapters.map((key, i) => {
      const classes = `inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${key === chapter ? 'border-primary/60 bg-primary/10 text-primary' : 'bg-card text-foreground hover:border-primary/40'}`;
      const label = <><span className="font-mono text-xs opacity-70">0{i + 1}</span>{topics[key].name}</>;
      return key === 'bitcoin' ? <Link className={classes} aria-current={key === chapter ? 'page' : undefined} key={key} to="/knowledge">{label}</Link> : <Link className={classes} aria-current={key === chapter ? 'page' : undefined} key={key} to="/knowledge/$chapter" params={{ chapter: key }}>{label}</Link>;
    })}</nav>
    <article>
      <div className="mb-6 space-y-2">
        <p className="font-mono text-xs uppercase tracking-widest" style={{ color: topic.color }}>{topic.label} / {topic.name}</p>
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{topic.title}</h2>
        <p className="max-w-3xl leading-relaxed text-muted-foreground">{topic.intro}</p>
      </div>
      <KnowledgeLab topic={topic}/>
      <div className="mt-6 grid gap-3 lg:grid-cols-3">
        {[['Origins', topic.origin], ['Math & mechanics', topic.math], ['Worked example', topic.example]].map(([label, text]) => <section key={label} className="rounded-xl border bg-card p-5"><h3 className="mb-2 text-lg font-semibold">{label}</h3><p className="text-sm leading-relaxed text-muted-foreground">{text}</p></section>)}
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm">
        <a className="inline-flex items-center gap-2 text-primary underline underline-offset-4" href={topic.source[1]} target="_blank" rel="noreferrer">{topic.source[0]} <ExternalLink size={14} aria-hidden="true"/></a>
        {next && <Link to="/knowledge/$chapter" params={{ chapter: next }} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 font-medium">Next: {topics[next].name} <ArrowRight size={16} aria-hidden="true"/></Link>}
      </div>
    </article>
  </main>;
}