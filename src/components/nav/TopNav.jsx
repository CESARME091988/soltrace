import { useEffect, useRef, useState } from 'react';
import { Activity, Menu, X } from 'lucide-react';
import { Link, useRouterState } from '@tanstack/react-router';
import AvatarNavLink from '@/components/avatar/AvatarNavLink';
import '@/components/nav/nav.css';

const xProfile = 'https://x.com/SOLTRACEHQ';
const links = [
  { label: 'Case File', to: '/', hash: 'case-file' },
  { label: 'WLFI', to: '/wlfi' },
  { label: 'Knowledge', to: '/knowledge' },
  { label: 'Timeline', to: '/', hash: 'timeline' },
  { label: 'Chains', to: '/', hash: 'network' },
  { label: 'Solana', to: '/', hash: 'wallet' },
  { label: 'Status', to: '/', hash: 'status' },
  { label: 'Investigate', to: '/', hash: 'investigate' },
  { label: 'Roadmap', to: '/', hash: 'roadmap' },
  { label: 'Shared Investigations', to: '/shared-investigations' },
  { label: 'Payments', to: '/payments' },
];

export default function TopNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState(null);
  const toggle = useRef(null);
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

  useEffect(() => {
    setSection(null);
    if (pathname !== '/') return;
    const scenes = [...document.querySelectorAll('.scenes > .scene[id]')];
    let frame;
    function sync() {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        const middle = window.innerHeight / 2;
        const current = scenes.find(scene => {
          const { top, bottom } = scene.getBoundingClientRect();
          return top <= middle && bottom > middle;
        });
        if (current) setSection(current.id);
      });
    }
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function close(event) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    }
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  const currentHash = hash?.replace(/^#/, '');
  const currentFor = link => link.hash
    ? pathname === '/' && (section ?? (currentHash || 'case-file')) === link.hash ? 'location' : undefined
    : pathname === link.to ? 'page' : link.to === '/knowledge' && pathname.startsWith('/knowledge/') ? 'location' : undefined;

  function jump(link) {
    if (link.hash && pathname === '/' && currentHash === link.hash) {
      document.getElementById(link.hash)?.scrollIntoView({ block: 'start' });
    }
    setOpen(false);
  }

  return <>
    <header className="topnav" data-scrolled={scrolled}>
      <Link to="/" hash="case-file" className="topnav-brand" aria-label="SolTrace home" onClick={() => jump(links[0])}><Activity aria-hidden="true" /><span>SolTrace</span></Link>
      <nav className="topnav-links" aria-label="Primary">
        {links.map(link => <Link key={link.label} to={link.to} hash={link.hash} aria-current={currentFor(link)} onClick={() => jump(link)}>{link.label}</Link>)}
        <a href={xProfile} target="_blank" rel="noopener noreferrer" aria-label="Follow @SOLTRACEHQ on X (opens in a new tab)">X ↗</a>
      </nav>
      <div className="topnav-actions">
        <AvatarNavLink current={pathname === '/avatar'} onClick={() => setOpen(false)}/>
        <Link to="/trace" className="topnav-cta" aria-current={pathname === '/trace' ? 'page' : undefined}>Trace Wallet</Link>
        <button ref={toggle} type="button" className="topnav-toggle" aria-expanded={open} aria-controls={open ? 'topnav-menu' : undefined} aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(value => !value)}>
          {open ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
        </button>
      </div>
    </header>
    {open && <nav className="topnav-menu" id="topnav-menu" aria-label="Sections">
      {links.map(link => <Link key={link.label} to={link.to} hash={link.hash} aria-current={currentFor(link)} onClick={() => jump(link)}>{link.label}</Link>)}
      <a href={xProfile} target="_blank" rel="noopener noreferrer" aria-label="Follow @SOLTRACEHQ on X (opens in a new tab)" onClick={() => setOpen(false)}>Follow on X ↗</a>
      <Link to="/trace" className="topnav-cta" aria-current={pathname === '/trace' ? 'page' : undefined} onClick={() => setOpen(false)}>Trace Wallet</Link>
    </nav>}
  </>;
}