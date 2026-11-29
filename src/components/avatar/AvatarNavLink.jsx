import { Link } from '@tanstack/react-router';
import { UserRound } from 'lucide-react';
import { Image } from '@/components/ui/image';
import { useAuth } from '@/lib/AuthContext';
import { cyberAvatars } from '@/lib/cyber-avatars';

export default function AvatarNavLink({ current, onClick }) {
  const { user } = useAuth();
  if (!user) return null;
  const avatar = cyberAvatars.find(item => item.id === user.cyber_avatar);
  return <Link to="/avatar" onClick={onClick} aria-current={current ? 'page' : undefined}
    aria-label="Choose your avatar" title="Choose your avatar"
    className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-primary/40 bg-card text-primary aria-[current=page]:border-primary">
    {avatar ? <Image src={avatar.image} alt="" className="size-full object-cover"/> : <UserRound size={18} aria-hidden="true"/>}
  </Link>;
}