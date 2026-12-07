import { Link, useRouterState } from '@tanstack/react-router';

export default function ModuleNavigation({ module }) {
  const pathname = useRouterState({ select: state => state.location.pathname.replace(/\/$/, '') || '/' });
  const hash = useRouterState({ select: state => state.location.hash });
  if (!module?.nav?.length) return null;
  return <nav className="st-modnav" aria-label={`${module.name} sections`}>
    {module.nav.map(item => {
      const active = item.hash
        ? pathname === item.to && hash === `#${item.hash}`
        : (pathname === item.to || (item.to === module.to && pathname.startsWith(`${module.to}/`))) && !hash;
      return <Link key={`${item.to}#${item.hash ?? ''}`} to={item.to} hash={item.hash} aria-current={active ? 'page' : undefined}>
        {item.label}
      </Link>;
    })}
  </nav>;
}