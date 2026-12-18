import { Link } from '@tanstack/react-router';
import { BookOpen, Bot, MessageSquarePlus, MessagesSquare, Milestone, Search } from 'lucide-react';
import AppSwitcher from '@/components/app/AppSwitcher';
import BrandMark from '@/components/app/BrandMark';
import ProfileMenu from '@/components/app/ProfileMenu';
import InvestigationNav from '@/components/trace/InvestigationNav';
import HistoricalPriceBadge from '@/components/trace/financial/HistoricalPriceBadge';
import { useAuth } from '@/lib/AuthContext';

// Inside an investigation the bar is one 50px row: brand, the investigation
// links, search, then the account cluster. The token strip becomes a menu, so
// no second chrome row is stacked above the workstation.
export default function GlobalTopBar({ module, workstation = false, tokenMenu = null, onOpenCommand, onOpenGrokBot, onOpenFeedback }) {
  const { user, isLoadingAuth, navigateToLogin } = useAuth();
  return <header className="st-topbar" data-compact={workstation || undefined}>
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
      {workstation && <>
        <span className="st-sep" aria-hidden="true" />
        <InvestigationNav className="st-invnav" />
      </>}
    </div>

    <button type="button" className="st-command" onClick={onOpenCommand} aria-label="Search SolTrace, open the command palette">
      <Search size={14} aria-hidden="true" />
      <span>Search or jump to</span>
      <kbd>⌘K</kbd>
    </button>

    <div className="st-topbar-right">
      {workstation && <HistoricalPriceBadge compact />}
      {tokenMenu}
      <button type="button" className="st-grok-btn" onClick={onOpenGrokBot} aria-label="Connect Grok Bot" title="Connect Grok Bot">
        <Bot size={15} aria-hidden="true" />
        <span>Grok Bot</span>
      </button>
      <button type="button" className="st-feedback-btn" onClick={onOpenFeedback} aria-label="Send feedback" title="Send feedback">
        <MessageSquarePlus size={15} aria-hidden="true" />
        <span>Feedback</span>
      </button>
      <Link to="/community" className="st-icon-btn st-topbar-secondary" aria-label="Community" title="Community">
        <MessagesSquare size={17} aria-hidden="true" />
      </Link>
      <Link to="/knowledge" className="st-icon-btn" aria-label="Knowledge base and help" title="Knowledge base and help">
        <BookOpen size={17} aria-hidden="true" />
      </Link>
      <Link to="/roadmap" className="st-icon-btn st-topbar-secondary" aria-label="Roadmap" title="Roadmap">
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