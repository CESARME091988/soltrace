import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Image } from '@/components/ui/image';
import { Button } from '@/components/ui/button';
import { authQuery } from '@/lib/AuthContext';
import { cyberAvatars } from '@/lib/cyber-avatars';
import { validInvestigatorAlias } from '@/lib/investigator-alias';

export default function AvatarPicker({ saved, savedAlias }) {
  const [draft, setDraft] = useState(null);
  const [aliasDraft, setAliasDraft] = useState(null);
  const selected = draft ?? saved;
  const alias = (aliasDraft ?? savedAlias).trim();
  const valid = validInvestigatorAlias(alias);
  const dirty = alias !== savedAlias || selected !== saved;
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: patch => base44.auth.updateMe(patch),
    onSuccess: (_, patch) => {
      client.setQueryData(authQuery.queryKey, current => current?.user ? { ...current, user: { ...current.user, ...patch } } : current);
      setDraft(null);
      setAliasDraft(null);
    },
  });
  return <form className="space-y-5" onSubmit={event => {
    event.preventDefault();
    if (valid && dirty && !save.isPending) save.mutate({ investigator_alias: alias, ...(draft ? { cyber_avatar: draft } : {}) });
  }}>
    <div className="space-y-2">
      <label htmlFor="investigator-alias" className="block font-semibold">Investigator pseudonym (optional)</label>
      <input id="investigator-alias" value={aliasDraft ?? savedAlias} onChange={event => { save.reset(); setAliasDraft(event.target.value); }}
        maxLength={24} autoComplete="off" placeholder="e.g. Cipher Nomad" disabled={save.isPending} aria-describedby="investigator-alias-hint"
        aria-invalid={!valid} className="w-full max-w-sm rounded-md border bg-card px-3 py-2 text-foreground"/>
      <p id="investigator-alias-hint" className="text-sm text-muted-foreground">Use 2–24 letters, numbers, spaces, dashes, or underscores, starting with a letter or number. Don’t use your real name or a handle tied to you. Leave it blank to publish as Anonymous investigator.</p>
    </div>
    <fieldset disabled={save.isPending}>
      <legend className="sr-only">Cyber robot avatar</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        {cyberAvatars.map(avatar => <label key={avatar.id} className="relative cursor-pointer">
          <input type="radio" name="cyber-avatar" value={avatar.id} checked={selected === avatar.id} className="peer sr-only"
            onChange={() => { save.reset(); setDraft(avatar.id); }}/>
          <span className="block overflow-hidden rounded-lg border bg-card peer-checked:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary">
            <Image src={avatar.image} alt={avatar.alt} className="aspect-square w-full object-cover"/>
            <span className="flex items-center justify-between gap-2 border-t px-4 py-3">
              <span><strong className="block">{avatar.name}</strong><span className="text-sm text-muted-foreground">{avatar.style}</span></span>
              {selected === avatar.id && <span aria-hidden="true" className="text-xs font-semibold text-primary">{saved === avatar.id ? 'Current avatar' : 'Selected'}</span>}
            </span>
          </span>
        </label>)}
      </div>
    </fieldset>
    <Button type="submit" disabled={!valid || !dirty || save.isPending}>{save.isPending ? 'Saving…' : 'Save investigator profile'}</Button>
    {save.isSuccess && <p role="status" className="text-sm text-primary">Investigator profile saved.</p>}
    {save.isError && <p role="alert" className="text-sm text-destructive">Could not save your investigator profile. Please try again.</p>}
  </form>;
}