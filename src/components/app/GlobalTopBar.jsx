import { Link } from '@tanstack/react-router';
import { BookOpen, Bot, MessagesSquare, Milestone, Search } from 'lucide-react';
import AppSwitcher from '@/components/app/AppSwitcher';
import BrandMark from '@/components/app/BrandMark';
import ProfileMenu from '@/components/app/ProfileMenu';
import { useAuth } from '@/lib/AuthContext';

export default function GlobalTopBar({ module, onOpenCommand, onOpenGrokBot }) {
  const { user, isLoadingAuth, navigateToLogin } = useAuth();
  return <header className="st-topbar">
    <div className="st-topbar-left">
      <AppSwitcher />
      <Link to="/" className="st-brand" aria-label="SolTrace workspace home">
        <BrandMark />
        <span>SolTrace</span>
      </Link>
      {module && <>
        <span className="st-sep" aria-hidden="true" />
        <span className="st-module-name">{module.name}</span>
      </>}
    </div>

    <button type="button" className="st-command" onClick={onOpenCommand} aria-label="Search SolTrace, open the command palette">
      <Search size={14} aria-hidden="true" />
      <span>Search or jump to</span>
      <kbd>⌘K</kbd>
    </button>

    <div className="st-topbar-right">
      <button type="button" className="st-grok-btn" onClick={onOpenGrokBot} aria-label="Connect Grok Bot" title="Connect Grok Bot">
        <Bot size={15} aria-hidden="true" />
        <span>Grok Bot</span>
      </button>
      <Link to="/community" className="st-icon-btn" aria-label="Community" title="Community">
        <MessagesSquare size={17} aria-hidden="true" />
      </Link>
      <Link to="/knowledge" className="st-icon-btn" aria-label="Knowledge base" title="Knowledge base">
        <BookOpen size={17} aria-hidden="true" />
      </Link>
      <Link to="/roadmap" className="st-icon-btn" aria-label="Roadmap" title="Roadmap">
        <Milestone size={17} aria-hidden="true" />
      </Link>
      {isLoadingAuth
        ? <span className="st-avatar" aria-hidden="true" />
        : user
          ? <ProfileMenu user={user} />
          : <button type="button" className="st-btn-primary" onClick={navigateToLogin}>Sign in</button>}
    </div>
  </header>;
}