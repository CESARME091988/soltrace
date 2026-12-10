import { createFileRoute, Link } from '@tanstack/react-router';
import PageHeader from '@/components/app/PageHeader';
import { modules } from '@/components/app/modules';
import { useAuth } from '@/lib/AuthContext';
import { cyberAvatars } from '@/lib/cyber-avatars';
import { soltracePageMeta } from '@/lib/soltrace-page-meta';
import { clearSessionToken } from '@/lib/session-keep';

const module = modules.find(item => item.id === 'settings');

export const Route = createFileRoute('/_authed/settings')({
  head: () => soltracePageMeta('Settings | SolTrace', 'Review your SolTrace account, investigator identity and access.'),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, logout } = useAuth();
  if (!user) return null;
  const avatar = cyberAvatars.find(item => item.id === user.cyber_avatar);
  return <>
    <PageHeader
      module={module}
      title="Settings"
      subtitle="Account details and workspace shortcuts. Only settings with a real implementation are shown here."
      breadcrumbs={[{ label: 'Account' }]}
    />
    <div className="st-page-body">
      <div className="st-panel">
        <h2>Account</h2>
        <dl className="st-stat-row">
          <div className="st-stat"><dt>Email</dt><dd className="!font-body !text-sm">{user.email}</dd></div>
          <div className="st-stat"><dt>Role</dt><dd className="!font-body !text-sm">{user.role}</dd></div>
          <div className="st-stat"><dt>Investigator alias</dt><dd className="!font-body !text-sm">{user.investigator_alias || 'Anonymous investigator'}</dd></div>
          <div className="st-stat"><dt>Avatar</dt><dd className="!font-body !text-sm">{avatar?.name ?? 'Not selected'}</dd></div>
        </dl>
      </div>

      <div className="st-panel">
        <h2>Workspace</h2>
        <div className="st-link-row">
          <Link to="/avatar" className="st-btn-quiet">Profile and avatar</Link>
          <Link to="/investigations" className="st-btn-quiet">My investigations</Link>
          <Link to="/shared-investigations" className="st-btn-quiet">Discover</Link>
          <Link to="/payments" className="st-btn-quiet">Access and payment history</Link>
          <Link to="/community" className="st-btn-quiet">Community</Link>
        </div>
      </div>

      <div className="st-panel">
        <h2>Session</h2>
        <p>Signing out ends this session on this device. Saved investigations stay attached to your account.</p>
        <button type="button" className="st-btn-quiet" onClick={() => { clearSessionToken(); logout(); }}>Sign out</button>
      </div>
    </div>
  </>;
}