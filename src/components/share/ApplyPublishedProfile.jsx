import { Link } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import { cyberAvatars } from '@/lib/cyber-avatars';
import { applyPublishedProfile } from '@/lib/published-investigations';
import { Button } from '@/components/ui/button';

export default function ApplyPublishedProfile({ publicationId }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const apply = useMutation({
    mutationFn: () => applyPublishedProfile({ data: { id: publicationId } }),
    onSuccess: async result => {
      if (result.id) await Promise.all([
        client.invalidateQueries({ queryKey: ['published-investigations'] }),
        client.invalidateQueries({ queryKey: ['published-investigation', user.id, publicationId] }),
      ]);
    },
  });
  const hasAvatar = cyberAvatars.some(item => item.id === user?.cyber_avatar);
  const error = apply.data?.error ?? (apply.isError ? 'Could not apply your profile. Try again.' : '');
  return <div className="mt-2 space-y-1 text-sm text-muted-foreground">
    {hasAvatar ? <Button type="button" size="sm" variant="outline" disabled={apply.isPending} onClick={() => apply.mutate()}>
      {apply.isPending ? 'Applying…' : 'Show my avatar and pseudonym'}
    </Button> : <Link to="/avatar" className="underline">Choose an avatar for your publications</Link>}
    {error && <p role="alert">{error}</p>}
  </div>;
}