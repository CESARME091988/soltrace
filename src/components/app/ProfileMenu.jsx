import { Link } from '@tanstack/react-router';
import { ChevronDown, Compass, FolderSearch, Inbox, LogOut, Settings2, ShieldCheck, UserRound } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Image } from '@/components/ui/image';
import { useAuth } from '@/lib/AuthContext';
import { cyberAvatars } from '@/lib/cyber-avatars';
import { clearSessionToken } from '@/lib/session-keep';

export default function ProfileMenu({ user }) {
  const { logout } = useAuth();
  const avatar = cyberAvatars.find(item => item.id === user.cyber_avatar);
  const label = user.investigator_alias || user.full_name || user.email;
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <button type="button" className="st-profile-trigger" aria-label="Account menu">
        <span className="st-avatar">
          {avatar ? <Image src={avatar.image} alt="" /> : <UserRound size={16} aria-hidden="true" />}
        </span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-60">
      <DropdownMenuLabel>
        <span className="block truncate text-sm font-semibold">{label}</span>
        <span className="block truncate text-xs font-normal text-muted-foreground">{user.email}</span>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild><Link to="/investigations"><FolderSearch size={15} aria-hidden="true" />My investigations</Link></DropdownMenuItem>
      <DropdownMenuItem asChild><Link to="/shared-investigations"><Compass size={15} aria-hidden="true" />Discover</Link></DropdownMenuItem>
      <DropdownMenuItem asChild><Link to="/avatar"><UserRound size={15} aria-hidden="true" />Profile and avatar</Link></DropdownMenuItem>
      <DropdownMenuItem asChild><Link to="/payments"><ShieldCheck size={15} aria-hidden="true" />Access</Link></DropdownMenuItem>
      <DropdownMenuItem asChild><Link to="/settings"><Settings2 size={15} aria-hidden="true" />Settings</Link></DropdownMenuItem>
      {user.role === 'admin' && <DropdownMenuItem asChild><Link to="/admin-feedback"><Inbox size={15} aria-hidden="true" />Admin feedback</Link></DropdownMenuItem>}
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => { clearSessionToken(); logout(); }}><LogOut size={15} aria-hidden="true" />Sign out</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}