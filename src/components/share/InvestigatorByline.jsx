import { UserRound } from 'lucide-react';
import { Image } from '@/components/ui/image';
import { cyberAvatars } from '@/lib/cyber-avatars';

export default function InvestigatorByline({ alias, avatarId }) {
  const avatar = cyberAvatars.find(item => item.id === avatarId);
  return <div className="my-2 flex items-center gap-2 text-sm text-muted-foreground">
    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-primary/30 bg-card text-primary">
      {avatar ? <Image src={avatar.image} alt="" className="size-full object-cover"/> : <UserRound size={16} aria-hidden="true"/>}
    </span>
    <span>Published by <bdi className="font-semibold text-foreground">{alias || 'Anonymous investigator'}</bdi></span>
  </div>;
}