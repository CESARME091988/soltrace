import { createFileRoute, Link } from '@tanstack/react-router';
import { canUseSoltraceStaffTools } from '@/lib/soltrace-owner';
import AvatarPicker from '@/components/avatar/AvatarPicker';
import { useAuth } from '@/lib/AuthContext';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';

export const Route = createFileRoute('/_authed/avatar')({
  head: () => soltracePageMeta('Choose your avatar | SolTrace', 'Choose a cyber robot portrait for your SolTrace account.'),
  component: AvatarPage,
});

function AvatarPage() {
  const { user } = useAuth();
  if (!user) return null;
  return <main className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14">
    <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">Choose your avatar</h1>
    <p className="mb-6 mt-2 text-muted-foreground">Choose the robot avatar and optional pseudonym shown on investigations you publish in SolTrace.</p>
    {canUseSoltraceStaffTools(user) && <Link to="/showcase" className="mb-6 inline-block rounded-md border border-primary/40 px-4 py-2 text-sm font-semibold text-primary">Open X showcase</Link>}
    <AvatarPicker key={user.id} saved={user.cyber_avatar} savedAlias={user.investigator_alias ?? ''}/>
  </main>;
}