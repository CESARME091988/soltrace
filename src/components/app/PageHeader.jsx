import { Link } from '@tanstack/react-router';

export default function PageHeader({ module, title, subtitle, actions, breadcrumbs = [] }) {
  return <header className="st-page-head">
    {(module || breadcrumbs.length > 0) && <nav className="st-crumbs" aria-label="Breadcrumb">
      <Link to="/">Workspace</Link>
      {module && <><span aria-hidden="true">/</span><Link to={module.to}>{module.name}</Link></>}
      {breadcrumbs.map(item => <span key={item.label} className="st-crumbs-current" aria-current="page">
        <span aria-hidden="true">/</span>{item.label}
      </span>)}
    </nav>}
    <div className="st-page-head-row">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="st-page-actions">{actions}</div>}
    </div>
  </header>;
}