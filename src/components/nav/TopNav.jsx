import { useEffect, useState } from 'react';
import { Activity, Menu, X } from 'lucide-react';
import { Link, useRouterState } from '@tanstack/react-router';
import '@/components/nav/nav.css';

const links = [
  { label: 'Case File', to: '/', hash: 'case-file' },
  { label: 'Timeline', to: '/', hash: 'timeline' },
  { label: 'Solana Trace', to: '/trace' },
  { label: 'Status', to: '/', hash: 'status' },
  { label: 'Payments', to: '/payments' },
];

export default function TopNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: state => state.location.pathname });
  const hash = useRouterState({ select: state => state.location.hash });

  useEffect(() => {
    function onScroll(event) {
      const node = event.target;
      const top = node === document || node === window ? window.scrollY : node.scrollTop || 0;
      setScrolled(top > 8);
    }
    document.addEventListener('scroll', onScroll, true);
    return () => document.removeEventListener('scroll', onScroll, true);
  }, []);

  useEffect(() => { setOpen(false); }, [pathname, hash]);

  useEffect(() => { setScrolled(window.scrollY > 8); }, [pathname]);

  const isActive = link => link.hash
    ? pathname === '/' && (hash === `#${link.hash}` || (!hash && link.hash === 'case-file'))
    : pathname === link.to;

  function jump(link) {
    if (link.hash && pathname === '/' && hash === `#${link.hash}`) {
      document.getElementById(link.hash)?.scrollIntoView({ block: 'start' });
    }
    setOpen(false);
  }

  return <>
    <header className="topnav" data-scrolled={scrolled}>
      <Link to="/" className="topnav-brand" aria-label="SolTrace home"><Activity aria-hidden="true" /><span>SolTrace</span></Link>
      <nav className="topnav-links" aria-label="Primary">
        {links.map(link => <Link key={link.label} to={link.to} hash={link.hash} aria-current={isActive(link) ? 'page' : undefined} onClick={() => jump(link)}>{link.label}</Link>)}
      </nav>
      <div className="topnav-actions">
        <Link to="/payments" className="topnav-secondary">Payments</Link>
        <Link to="/trace" className="topnav-cta">Trace Wallet</Link>
        <button type="button" className="topnav-toggle" aria-expanded={open} aria-controls="topnav-menu" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(value => !value)}>
          {open ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
        </button>
      </div>
    </header>
    {open && <nav className="topnav-menu" id="topnav-menu" aria-label="Sections">
      {links.map(link => <Link key={link.label} to={link.to} hash={link.hash} aria-current={isActive(link) ? 'page' : undefined} onClick={() => jump(link)}>{link.label}</Link>)}
      <Link to="/trace" className="topnav-cta" onClick={() => setOpen(false)}>Trace Wallet</Link>
    </nav>}
  </>;
}