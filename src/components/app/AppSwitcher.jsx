import { Link, useRouterState } from '@tanstack/react-router';
import { ArrowRight, LayoutGrid } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import AppModuleIcon from '@/components/app/AppModuleIcon';
import { moduleForPath, visibleModules } from '@/components/app/modules';
import { useAuth } from '@/lib/AuthContext';

export default function AppSwitcher() {
  const { user } = useAuth();
  const pathname = useRouterState({ select: state => state.location.pathname });
  const current = moduleForPath(pathname);
  return <Popover>
    <PopoverTrigger asChild>
      <button type="button" className="st-icon-btn" aria-label="Open the application launcher" title="Applications">
        <LayoutGrid size={18} aria-hidden="true" />
      </button>
    </PopoverTrigger>
    <PopoverContent align="start" className="st-switcher">
      <p className="st-switcher-title">Applications</p>
      <div className="st-switcher-grid">
        {visibleModules(user).map(module => <Link
          key={module.id}
          to={module.to}
          className="st-switcher-item"
          aria-current={current?.id === module.id ? 'page' : undefined}
        >
          <AppModuleIcon module={module} locked={module.auth && !user} />
          {module.name}
        </Link>)}
      </div>
      <Link to="/" className="st-switcher-foot">
        Application launcher
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </PopoverContent>
  </Popover>;
}