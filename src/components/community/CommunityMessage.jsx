import { Button } from '@/components/ui/button';

const labels = { question: 'Question', feedback: 'Feedback', announcement: 'Announcement' };
const formatDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

export default function CommunityMessage({ message, onOpen }) {
  return <article className="rounded-lg border border-border bg-card p-3">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      {labels[message.kind] && <span className="font-medium text-primary">{labels[message.kind]}</span>}
      <span>{message.staff ? 'SolTrace Team' : 'Community member'}</span>
      <time dateTime={message.created_date}>{formatDate.format(new Date(message.created_date))} UTC</time>
    </div>
    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{message.body}</p>
    {onOpen && <Button className="mt-2" size="sm" variant="outline" onClick={() => onOpen(message)}>View replies</Button>}
  </article>;
}