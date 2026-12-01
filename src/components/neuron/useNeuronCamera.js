import { useEffect, useRef, useState } from 'react';
import { observeFrameSize } from '@/lib/observe-frame-size';

const base = mode => ({ x: 0, y: 0, zoom: 1, pitch: mode === 'flow' ? .035 : -.13, yaw: mode === 'flow' ? .08 : .24 });
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

export function useNeuronCamera({ mode, onInit, playing, zoomOnScroll }) {
  const host = useRef(null), sheet = useRef(null), pointers = useRef(new Map()), moved = useRef(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState(() => base(mode));
  const [time, setTime] = useState(0), [pan, setPan] = useState(false);
  const [view, setView] = useState(mode), [paused, setPaused] = useState(false);
  const fit = (next = view) => { setCamera(base(next)); setPan(false); };
  const zoom = factor => setCamera(c => ({ ...c, zoom: clamp(c.zoom * factor, .4, 5) }));
  useEffect(() => { setView(mode); setCamera(base(mode)); }, [mode]);
  useEffect(() => {
    const element = sheet.current;
    return observeFrameSize(element, ({ width, height }) => setSize({ width, height }));
  }, []);
  useEffect(() => {
    onInit?.({ fitView: () => setCamera(base(view)) });
  }, [onInit, view]);
  useEffect(() => {
    const root = host.current, element = sheet.current;
    const command = ({ detail }) => {
      if (detail === 'fit') { setCamera(base(view)); setPan(false); }
      if (detail === 'in' || detail === 'out') zoom(detail === 'in' ? 1.23 : 1 / 1.23);
      if (detail === 'flow' || detail === 'orbit') { setView(detail); setCamera(base(detail)); }
      if (detail === 'pause') setPaused(value => !value);
    };
    const wheel = event => {
      if (!(zoomOnScroll || event.ctrlKey || event.metaKey)) return;
      event.preventDefault(); zoom(Math.exp(clamp(-event.deltaY * .003, -.22, .22)));
    };
    root.addEventListener('cad-camera', command);
    element.addEventListener('wheel', wheel, { passive: false });
    return () => { root.removeEventListener('cad-camera', command); element.removeEventListener('wheel', wheel); };
  }, [view, zoomOnScroll]);
  useEffect(() => {
    if (playing === false || paused) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false, frame = 0, previous = 0;
    const tick = now => {
      if (visible && !motion.matches && !document.hidden && !pointers.current.size && now - previous >= 42) {
        setTime(t => t + (previous ? Math.min(now - previous, 55) / 1000 : 0)); previous = now;
      }
      frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(frame);
      if (visible) { previous = 0; frame = requestAnimationFrame(tick); }
    });
    observer.observe(sheet.current);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [playing, paused]);
  const pointer = {
    onPointerDown(event) {
      if (event.button !== 0 && event.button !== 1) return;
      if (!pointers.current.size) moved.current = false;
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.current.size > 1) moved.current = true;
    },
    onPointerMove(event) {
      const last = pointers.current.get(event.pointerId);
      if (!last) return;
      const next = { x: event.clientX, y: event.clientY };
      if (!moved.current && gap(last, next) < 5) return;
      moved.current = true;
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
      pointers.current.set(event.pointerId, next);
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
      if (other) {
        const before = mid(last, other), after = mid(next, other);
        setCamera(c => ({ ...c, zoom: clamp(c.zoom * gap(next, other) / Math.max(1, gap(last, other)), .4, 5), x: c.x + after.x - before.x, y: c.y + after.y - before.y }));
      } else if (pan || event.shiftKey || event.buttons === 4 || view === 'flow' || host.current.closest('[data-pan=true]')) {
        setCamera(c => ({ ...c, x: c.x + next.x - last.x, y: c.y + next.y - last.y }));
      } else setCamera(c => ({ ...c, yaw: c.yaw + (next.x - last.x) * .008, pitch: clamp(c.pitch + (next.y - last.y) * .007, -1, 1) }));
    },
    onPointerUp: event => pointers.current.delete(event.pointerId),
    onPointerCancel: event => pointers.current.delete(event.pointerId),
    onLostPointerCapture: event => pointers.current.delete(event.pointerId),
    onPointerLeave: event => { if (!event.currentTarget.hasPointerCapture(event.pointerId)) pointers.current.delete(event.pointerId); },
    onClickCapture: event => { if (moved.current && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); } },
  };
  return { host, sheet, size, camera, time, pan, setPan, pointer, fit, zoom };
}