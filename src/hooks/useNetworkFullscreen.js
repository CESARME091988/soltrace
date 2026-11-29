import { useEffect, useState } from 'react';

export function useNetworkFullscreen() {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const root = document.documentElement;
    root.classList.add('solana-network-expanded');
    const exit = () => setExpanded(false);
    const onChange = () => { if (!document.fullscreenElement) exit(); };
    const onKey = event => {
      if (event.key === 'Escape' && !event.defaultPrevented && !event.target.closest?.('[role="dialog"]')) exit();
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('keydown', onKey);
    return () => {
      root.classList.remove('solana-network-expanded');
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('keydown', onKey);
      if (document.fullscreenElement === root) void document.exitFullscreen().catch(() => {});
    };
  }, [expanded]);
  function toggle() {
    if (expanded) { setExpanded(false); return; }
    setExpanded(true);
    // Fullscreen the document so portaled report dialogs can still appear above the map.
    const root = document.documentElement;
    if (document.fullscreenEnabled && root.requestFullscreen) void root.requestFullscreen().catch(() => {});
  }
  return { expanded, toggle };
}