import { Image } from '@/components/ui/image';
import { cyberAvatars } from '@/lib/cyber-avatars';

const anonymousAvatar = 'https://media.base44.com/images/public/6b0c27a19f521d6095bea04b/9fc076ae3c02753fb7e2bea1bbebeddd_generated_image.png';

export default function InvestigatorByline({ alias, avatarId }) {
  const avatar = cyberAvatars.find(item => item.id === avatarId);
  return <div className="my-2 flex items-center gap-2 text-sm text-muted-foreground">
    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-primary/30 bg-card text-primary">
      <Image src={avatar?.image ?? anonymousAvatar} alt="" className="size-full object-cover"/>
    </span>
    <span>Published by <bdi className="font-semibold text-foreground">{alias || 'Anonymous investigator'}</bdi></span>
  </div>;
}