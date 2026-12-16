import { useEffect, useRef } from 'react';
import { pointInView } from '@/lib/network-layout';

// The evidence canvas.
//
// It draws only what the adapter produced: the subject, the counterparties that
// were retrieved, and one path per observed direction. A packet travels from the
// counterparty toward the subject for an inbound leg and away from it for an
// outbound one, so direction is readable without relying on colour. Position and
// size carry no analytical meaning of their own; the legend says what the colours
// mean and the list beside the canvas holds every address.

const hash = text => {
  let h = 2166136261;
  for (let i = 0; i < String(text).length; i += 1) {
    h ^= String(text).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
};

export const shortAddress = address => (address && address.length > 18 ? `${address.slice(0, 6)}…${address.slice(-6)}` : address ?? '');

export const toneOf = node => {
  if (node.classification === 'bridge') return '#9945ff';
  if (node.classification === 'cex_hot' || node.classification === 'cex_deposit') return '#38bdf8';
  if (node.direction === 'in') return '#14e8b5';
  if (node.direction === 'out') return '#f05268';
  if (node.direction === 'both') return '#38bdf8';
  return '#f5b942';
};

function mount(canvas, dataRef) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return () => {};
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let frame = 0;
  let last = -100;
  let visible = true;
  let t = 0;
  let previous = performance.now();
  let replaySeen = -1;
  let born = new Map();

  function draw(now) {
    const data = dataRef.current ?? {};
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    if (data.replayKey !== replaySeen) { replaySeen = data.replayKey; born = new Map(); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const camera = data.camera ?? { x: 0, y: 0, zoom: 1 };
    const layout = data.layout;
    const at = id => {
      const point = layout?.positions?.get(id);
      return point ? pointInView(point, camera, w, h) : null;
    };

    // Atmosphere and a restrained grid, both clearly behind the evidence.
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.48, Math.min(w, h) * 0.72);
    glow.addColorStop(0, 'rgba(16, 62, 92, 0.42)');
    glow.addColorStop(1, 'rgba(4, 9, 18, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
    ctx.lineWidth = 1;
    for (let ring = 1; ring <= 3; ring += 1) {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, Math.min(w, h) * 0.16 * ring, Math.min(w, h) * 0.11 * ring, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const subject = at('subject');
    const selected = data.selected ?? null;
    const nodes = data.nodes ?? [];

    for (const node of nodes) {
      const point = at(node.id);
      if (!point || !subject) continue;
      const dim = selected && selected !== node.id;
      const age = born.has(node.id) ? Math.min(1, (now - born.get(node.id)) / 600) : (born.set(node.id, now), 0);
      const color = toneOf(node);
      const inbound = node.direction === 'in' || node.direction === 'both';
      const outbound = node.direction === 'out' || node.direction === 'both';

      ctx.globalAlpha = (dim ? 0.16 : 0.34) * Math.max(0.25, age);
      ctx.strokeStyle = color;
      ctx.lineWidth = dim ? 0.7 : 1;
      ctx.beginPath();
      const mx = (subject.x + point.x) / 2 + (point.y - subject.y) * 0.08;
      const my = (subject.y + point.y) / 2 - (point.x - subject.x) * 0.08;
      ctx.moveTo(subject.x, subject.y);
      ctx.quadraticCurveTo(mx, my, point.x, point.y);
      ctx.stroke();

      // Packets travel in the leg's own direction. Motion is a representation of
      // observed transfers, never a claim that anything is happening now.
      const place = share => {
        const inv = 1 - share;
        return [
          inv * inv * subject.x + 2 * inv * share * mx + share * share * point.x,
          inv * inv * subject.y + 2 * inv * share * my + share * share * point.y,
        ];
      };
      if (!reduced) {
        const travel = (t * (data.running ? 0.5 : 0.3) + hash(node.id)) % 1;
        ctx.fillStyle = color;
        if (inbound) {
          const [px, py] = place(1 - travel);
          ctx.globalAlpha = dim ? 0.25 : 0.75;
          ctx.fillRect(px - 1.2, py - 1.2, 2.4, 2.4);
        }
        if (outbound) {
          const [px, py] = place(travel);
          ctx.globalAlpha = dim ? 0.25 : 0.75;
          ctx.fillRect(px - 1.2, py - 1.2, 2.4, 2.4);
        }
      }

      // A chevron at the midpoint repeats the direction without colour.
      ctx.globalAlpha = dim ? 0.2 : 0.55;
      ctx.fillStyle = color;
      const [cx, cy] = place(0.5);
      const dirX = point.x - subject.x;
      const dirY = point.y - subject.y;
      const len = Math.hypot(dirX, dirY) || 1;
      const sign = inbound && !outbound ? -1 : 1;
      const ux = (dirX / len) * sign;
      const uy = (dirY / len) * sign;
      ctx.beginPath();
      ctx.moveTo(cx + ux * 5, cy + uy * 5);
      ctx.lineTo(cx - uy * 3, cy + ux * 3);
      ctx.lineTo(cx + uy * 3, cy - ux * 3);
      ctx.closePath();
      ctx.fill();

      // The node itself.
      ctx.globalAlpha = dim ? 0.28 : 0.95;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(2, point.r), 0, Math.PI * 2);
      ctx.fill();
      if (selected === node.id) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(point.x, point.y, Math.max(4, point.r) + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      const roomy = camera.zoom >= 0.8 && point.r >= 6;
      if (!dim && (roomy || selected === node.id) && point.r >= 4) {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#c8e2f0';
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        const arrow = node.direction === 'in' ? '←' : node.direction === 'out' ? '→' : node.direction === 'both' ? '⇄' : '·';
        ctx.fillText(`${arrow} ${node.label ?? shortAddress(node.address)}`, point.x + point.r + 5, point.y + 3);
      }
      ctx.globalAlpha = 1;
    }

    for (const cluster of data.clusters ?? []) {
      const point = at(cluster.id);
      if (!point || !subject) continue;
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = '#38bdf8';
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(subject.x, subject.y);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.strokeStyle = 'rgba(127, 215, 255, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(6, point.r), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d9fbff';
      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(String(cluster.members.length), point.x, point.y + 3);
      ctx.textAlign = 'left';
      if (selected === cluster.id) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(point.x, point.y, Math.max(8, point.r) + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // The subject: the wallet under investigation, never the guide.
    if (subject) {
      const pulse = reduced ? 0.7 : 0.6 + 0.4 * Math.sin(t * 2);
      const halo = ctx.createRadialGradient(subject.x, subject.y, 0, subject.x, subject.y, 54);
      halo.addColorStop(0, `rgba(20, 232, 181, ${0.34 * pulse})`);
      halo.addColorStop(1, 'rgba(20, 232, 181, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(subject.x, subject.y, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#befff0';
      ctx.beginPath();
      ctx.arc(subject.x, subject.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 232, 181, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(subject.x, subject.y, 11, 0, Math.PI * 2);
      ctx.stroke();
      if (data.subjectAddress) {
        ctx.fillStyle = '#c8f7ee';
        ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(shortAddress(data.subjectAddress), subject.x, subject.y + 26);
        ctx.textAlign = 'left';
      }
    }
  }

  function loop(now) {
    const delta = Math.min(0.1, Math.max(0, (now - previous) / 1000));
    previous = now;
    if (!reduced) t += delta;
    if (now - last >= 33) { draw(now); last = now; }
    frame = requestAnimationFrame(loop);
  }

  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!visible || document.hidden) return;
    frame = requestAnimationFrame(() => {
      draw(performance.now());
      if (!reduced) frame = requestAnimationFrame(loop);
    });
  }

  // Pointer interaction. A drag pans; a click picks the node under the pointer.
  let down = null;
  let moved = false;
  const onDown = event => { down = { x: event.clientX, y: event.clientY }; moved = false; canvas.setPointerCapture?.(event.pointerId); };
  const onMove = event => {
    if (!down) return;
    const dx = event.clientX - down.x;
    const dy = event.clientY - down.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    down = { x: event.clientX, y: event.clientY };
    dataRef.current?.onPan?.(dx, dy);
  };
  const onUp = event => {
    if (down && !moved) {
      const rect = canvas.getBoundingClientRect();
      dataRef.current?.onPick?.(event.clientX - rect.left, event.clientY - rect.top);
    }
    down = null;
  };
  const onWheel = event => {
    event.preventDefault();
    dataRef.current?.onZoom?.(event.deltaY);
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const size = new ResizeObserver(sync);
  const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; sync(); });
  size.observe(canvas);
  observer.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  sync();

  return () => {
    cancelAnimationFrame(frame);
    size.disconnect();
    observer.disconnect();
    document.removeEventListener('visibilitychange', sync);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
    canvas.removeEventListener('wheel', onWheel);
  };
}

export default function NetworkCanvas({ dataRef, label }) {
  const canvas = useRef(null);
  useEffect(() => mount(canvas.current, dataRef), [dataRef]);
  return <canvas ref={canvas} className="ns-canvas" aria-hidden="true" data-label={label}/>;
}