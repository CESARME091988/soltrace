import { useEffect, useRef } from 'react';
import '@/components/trace/phase2.css';

// The persistent intelligence environment of a running investigation: the TRACE
// entity at the centre, every discovered counterparty as a node, and a filament
// for each wallet it has read. Decorative only: position and colour carry no
// analytical meaning, and the figures beside it are the report's own counts.

const spread = text => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
};

function mount(canvas, read) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return () => {};
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const born = new Map();
  const start = performance.now();
  let frame = 0;
  let last = -100;

  function draw(now) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const t = reduced ? 0 : (now - start) / 1000;
    const { peers = [], running } = read();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const soma = Math.min(w, h) * 0.155;

    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, soma * 3.2);
    glow.addColorStop(0, 'rgba(16, 62, 92, 0.5)');
    glow.addColorStop(1, 'rgba(4, 9, 18, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Counterparty filaments, drawn behind the entity.
    const list = peers.slice(0, 64);
    list.forEach((peer, index) => {
      const address = peer.address ?? String(index);
      if (!born.has(address)) born.set(address, now);
      const age = Math.min(1, (now - born.get(address)) / 700);
      const angle = spread(address) * Math.PI * 2;
      const ring = 1.75 + spread(`r${address}`) * 1.15;
      const wobble = Math.sin(t * 0.35 + index) * 0.06;
      const radius = soma * (ring + wobble);
      const x = cx + Math.cos(angle + t * 0.045) * radius;
      const y = cy + Math.sin(angle + t * 0.045) * radius * 0.72;
      const flow = peer.in > 0 && peer.out > 0 ? '#38bdf8' : peer.in > 0 ? '#14e8b5' : '#f05268';
      const weight = Math.min(1, 0.24 + (peer.in + peer.out) / 12);
      ctx.strokeStyle = flow;
      ctx.globalAlpha = 0.22 * age * weight;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
      ctx.stroke();
      // A packet travelling outward while the run is reading.
      if (running) {
        const travel = ((t * 0.24 + spread(`p${address}`)) % 1) * age;
        ctx.globalAlpha = 0.55 * age;
        ctx.fillStyle = flow;
        ctx.fillRect(cx + (x - cx) * travel - 1, cy + (y - cy) * travel - 1, 2, 2);
      }
      ctx.globalAlpha = 0.7 * age;
      ctx.beginPath();
      ctx.arc(x, y, 1.7 + Math.min(1.6, (peer.in + peer.out) * 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    // The entity itself: three orbit rings and a particle body.
    ctx.save();
    ctx.translate(cx, cy);
    for (let k = 0; k < 3; k += 1) {
      ctx.strokeStyle = ['rgba(115,215,255,0.28)', 'rgba(83,255,219,0.32)', 'rgba(146,135,255,0.3)'][k];
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, soma * (1.18 + k * 0.08), soma * (k === 0 ? 1.18 : 0.36 + 0.08 * k), k * 0.86 + 0.06 * t, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 46; j += 1) {
      const b = (j / 45 - 0.5) * 3.08;
      const cb = Math.cos(b);
      const sb = Math.sin(b);
      ctx.fillStyle = `hsl(${181 + 69 * (0.5 + 0.5 * sb)} 98% 63%)`;
      for (let i = 0; i < 120 * cb; i += 1) {
        const a = (i * Math.PI * 2) / (120 * cb) + t * 0.26 + j * 0.014;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const z = cb * sa;
        const rad = soma * (1 + 0.05 * Math.sin(6 * a + 5 * b + t) * cb + 0.045 * Math.sin(11 * b + t * 1.4 + 2 * ca));
        ctx.globalAlpha = (0.24 + 0.7 * (1 - Math.abs(z)) ** 3) * (z < 0 ? 0.4 : 1);
        ctx.fillRect((cb * ca * 0.91 + sb * 0.41) * rad, (sb + 0.078 * Math.cos(4 * a + b * 6 + t) * cb) * rad, 1.4, 1.4);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }

  function loop(now) {
    if (now - last >= 33) { draw(now); last = now; }
    frame = requestAnimationFrame(loop);
  }

  const size = new ResizeObserver(() => draw(performance.now()));
  size.observe(canvas);
  if (reduced) draw(performance.now());
  else frame = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(frame);
    size.disconnect();
  };
}

export default function LiveNetwork({ peers = [], running }) {
  const canvas = useRef(null);
  const data = useRef({ peers, running });
  data.current = { peers, running };
  useEffect(() => mount(canvas.current, () => data.current), []);
  return <canvas ref={canvas} className="ai-network" aria-hidden="true" />;
}