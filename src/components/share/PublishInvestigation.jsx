import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { publishInvestigation } from '@/lib/published-investigations';
import { soltraceSiteUrl } from '@/lib/soltrace-page-meta';
import { base44 } from '@/api/base44Client';

export default function PublishInvestigation({ investigationId, pages, partial, busy }) {
  const queryClient = useQueryClient();
  const [confirmed, setConfirmed] = useState(false);
  const publish = useMutation({
    mutationFn: () => publishInvestigation({ data: { id: investigationId, pages } }),
    onSuccess: result => {
      if (result.created) base44.analytics.track({ eventName: 'investigation_shared' });
      if (result.id) void queryClient.invalidateQueries({ queryKey: ['published-investigations'] });
    },
  });
  const id = publish.data?.id;
  const url = id ? `${soltraceSiteUrl}/shared-investigations/${id}` : '';

  async function copy(event) {
    const input = event.currentTarget.parentElement.querySelector('input');
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Investigation link copied.');
    } catch {
      input.focus();
      input.select();
      toast.error('Could not copy automatically. Select the link to copy it.');
    }
  }

  return <div className="grid gap-2 rounded-md border bg-card p-3">
    <h3 className="font-semibold">Publish in app</h3>
    <p className="text-sm text-muted-foreground">Making this public lets other signed-in SolTrace users find the report, explore its maps and inspect its recorded transfers. They can’t edit or resume your saved trace.{partial && ' Only the results collected so far will be published.'}</p>
    {!id && <p className="text-sm text-muted-foreground">SolTrace shows your saved <Link to="/avatar" className="underline">investigator pseudonym and avatar</Link>, not your account name or email. Publishing this version again updates its byline.</p>}
    {id ? <>
      <Link to="/shared-investigations/$publicationId" params={{ publicationId: id }} className="text-sm text-primary underline">Open published investigation</Link>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Published investigation link" className="min-w-0 flex-1 rounded-md border bg-background p-2 font-mono text-sm" readOnly value={url} onFocus={event => event.currentTarget.select()}/>
        <button type="button" className="action" onClick={copy}>Copy link</button>
      </div>
    </> : <>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/> Make this investigation public in SolTrace</label>
      <button type="button" className="justify-self-start rounded-md border border-transparent bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:border-border disabled:bg-secondary disabled:text-muted-foreground" disabled={busy || !confirmed || publish.isPending} onClick={() => publish.mutate()}>{publish.isPending ? 'Publishing…' : 'Publish investigation'}</button>
      {busy && <p className="text-sm text-muted-foreground">Pause the trace or wait for it to finish before publishing.</p>}
      {(publish.isError || publish.data?.error) && <p role="alert" className="text-sm">{publish.data?.error ?? 'Could not publish this investigation. Try again.'}</p>}
    </>}
  </div>;
}