import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Image } from '@/components/ui/image';
import { Button } from '@/components/ui/button';
import { authQuery } from '@/lib/AuthContext';
import { cyberAvatars } from '@/lib/cyber-avatars';

export default function AvatarPicker({ saved }) {
  const [draft, setDraft] = useState(null);
  const selected = draft ?? saved;
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: id => base44.auth.updateMe({ cyber_avatar: id }),
    onSuccess: (_, id) => {
      client.setQueryData(authQuery.queryKey, current => current?.user ? { ...current, user: { ...current.user, cyber_avatar: id } } : current);
      setDraft(null);
    },
  });
  return <form className="space-y-5" onSubmit={event => {
    event.preventDefault();
    if (!save.isPending && selected !== saved && cyberAvatars.some(item => item.id === selected)) save.mutate(selected);
  }}>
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
    <Button type="submit" disabled={!selected || selected === saved || save.isPending}>{save.isPending ? 'Saving…' : 'Save avatar'}</Button>
    {save.isSuccess && <p role="status" className="text-sm text-primary">Avatar saved.</p>}
    {save.isError && <p role="alert" className="text-sm text-destructive">Could not save your avatar. Please try again.</p>}
  </form>;
}