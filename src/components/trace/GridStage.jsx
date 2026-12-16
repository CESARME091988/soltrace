import { useEffect, useRef, useState } from 'react';
import '@/components/trace/phase2.css';

// Entering the grid: a decorative transition that runs while capture is under
// way and hands the screen back to the report. Node and edge counts come from
// what has actually been discovered; the geometry never encodes findings, and
// the sequence never delays a finished investigation.

const spread = text => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
};

const NODES = Array.from({ length: 44 }, (_, i) => {
  const angle = spread(`angle-${i}`) * Math.PI * 2;
  const radius = 1.1 + spread(`radius-${i}`) * 5.6;
  return { angle, radius, depth: spread(`depth-${i}`) };
});

function mount(canvas, read, onPhase, onDone) {
  const ctx = canvas.getContext('2d');
  if (!ctx) { onDone(); return () => {}; }
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const close = { at: 0 };
  const start = performance.now();
  let frame = 0;
  let phase = '';
  let done = false;

  const ease = x => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

  function draw(now) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const t = reduced ? 6 : (now - start) / 1000;
    if (!close.at && t > 5.6) close.at = now;
    const fading = close.at ? Math.min(1, (now - close.at) / 420) : 0;
    const data = read();

    const stageA = ease(t / 1.5);
    const stageB = ease((t - 0.9) / 1.6);
    const stageC = ease((t - 2.2) / 1.8);
    const zoom = ease((t - 3.6) / 2.2);

    const next = t < 0.9 ? 'Initializing · ' + (data.wallet ? `${data.wallet.slice(0, 5)}…${data.wallet.slice(-5)}` : 'wallet')
      : t < 2.4 ? `Network discovery · ${data.peers} ${data.peers === 1 ? 'counterparty' : 'counterparties'} so far`
        : t < 4.2 ? 'Intelligence gathering'
          : 'Converging on the report';
    if (next !== phase) { phase = next; onPhase(next); }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#040912';
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.52, 0, w * 0.5, h * 0.52, Math.min(w, h) * 0.75);
    glow.addColorStop(0, 'rgba(16, 62, 92, 0.5)');
    glow.addColorStop(1, 'rgba(4, 9, 18, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const camZ = 5.4 - 3.1 * zoom;
    const f = h * 0.95;
    const project = (x, y, z) => {
      const dz = z + camZ;
      if (dz < 0.2) return null;
      const s = f / dz;
      return [w / 2 + x * s, h * 0.52 + (1.4 - y) * s, s];
    };

    // Ambient stars.
    ctx.fillStyle = 'rgba(150, 215, 255, 0.5)';
    for (let i = 0; i < 90; i += 1) {
      const x = spread(`sx${i}`) * w;
      const y = spread(`sy${i}`) * h;
      ctx.fillRect(x, y, 1.4, 1.4);
    }

    // Perspective grid.
    if (stageB > 0) {
      ctx.globalAlpha = stageB * 0.55;
      ctx.lineWidth = 1;
      for (let z = 0; z <= 16; z += 1) {
        const a = project(-9, 0, z);
        const b = project(9, 0, z);
        if (!a || !b) continue;
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.12 + 0.3 / (1 + z)})`;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      for (let x = -9; x <= 9; x += 1) {
        const a = project(x, 0, 0);
        const b = project(x, 0, 16);
        if (!a || !b) continue;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Core: the entity contracting (A), then the wallet address (B onward).
    const coreRadius = (1 - stageA) * Math.min(w, h) * 0.34;
    if (stageA < 1) {
      ctx.fillStyle = 'rgba(120, 226, 255, 0.9)';
      for (let i = 0; i < 220; i += 1) {
        const angle = spread(`pa${i}`) * Math.PI * 2 + t * (1.6 + i % 3);
        const r = coreRadius * (0.35 + spread(`pr${i}`) * 0.9);
        ctx.globalAlpha = 0.15 + 0.7 * (1 - stageA);
        ctx.fillRect(w / 2 + Math.cos(angle) * r, h * 0.52 + Math.sin(angle) * r, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
    }
    const core = project(0, 0.2, 0);
    if (core) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 2.2);
      const halo = ctx.createRadialGradient(core[0], core[1], 0, core[0], core[1], 120 * (core[2] / f) * 8);
      halo.addColorStop(0, `rgba(20, 232, 181, ${0.5 * pulse})`);
      halo.addColorStop(1, 'rgba(20, 232, 181, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(core[0], core[1], 120 * (core[2] / f) * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(190, 255, 240, 0.9)';
      ctx.beginPath();
      ctx.arc(core[0], core[1], 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (stageB > 0.4 && data.wallet) {
        ctx.globalAlpha = (stageB - 0.4) / 0.6;
        ctx.fillStyle = '#c8f7ee';
        ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${data.wallet.slice(0, 6)}…${data.wallet.slice(-6)}`, core[0], core[1] + 22);
        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
      }
    }

    // Counterparties emerge, then their connections illuminate.
    const shown = Math.min(data.peers, NODES.length);
    const flows = data.stats.in + data.stats.out;
    const inboundShare = flows ? data.stats.in / flows : 0.5;
    for (let i = 0; i < shown; i += 1) {
      const node = NODES[i];
      const reveal = Math.min(1, Math.max(0, stageB * 1.6 - i * 0.045));
      if (reveal <= 0) continue;
      const drift = 1 + 0.02 * Math.sin(t * 0.8 + i);
      const x = Math.cos(node.angle) * node.radius * drift;
      const z = 1 + Math.sin(node.angle) * node.radius * 0.55 + node.depth;
      const p = project(x, 0.12, z);
      if (!p) continue;
      const color = i < data.stats.bridges ? '#9945ff' : (i / Math.max(1, shown)) < inboundShare ? '#1f8a52' : '#f05268';
      const link = project(0, 0.2, 0);
      if (link && stageC > 0 && i / Math.max(1, shown) < stageC) {
        ctx.globalAlpha = 0.35 * reveal;
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(link[0], link[1]);
        ctx.lineTo(p[0], p[1]);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const size = Math.max(1.2, Math.min(3.4, p[2] / f * 26));
      ctx.globalAlpha = 0.35 + 0.6 * reveal;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p[0], p[1], size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    if (fading > 0) {
      ctx.fillStyle = `rgba(4, 9, 18, ${fading})`;
      ctx.fillRect(0, 0, w, h);
      if (fading >= 1 && !done) { done = true; onDone(); }
    }
  }

  function loop(now) {
    draw(now);
    if (!done) frame = requestAnimationFrame(loop);
  }

  if (reduced) {
    draw(performance.now());
    close.at = performance.now() + 400;
    frame = requestAnimationFrame(loop);
  } else {
    frame = requestAnimationFrame(loop);
  }

  return {
    stop() { done = true; cancelAnimationFrame(frame); },
    close() { if (!close.at) close.at = performance.now(); },
  };
}

export default function GridStage({ wallet, peers = [], stats, running, onFinish }) {
  const canvas = useRef(null);
  const control = useRef(null);
  const finish = useRef(onFinish);
  finish.current = onFinish;
  const [caption, setCaption] = useState('Initializing');
  const data = useRef({ wallet, peers: 0, stats: { in: 0, out: 0, bridges: 0 } });
  data.current = { wallet, peers: peers.length, stats };

  useEffect(() => {
    const handle = mount(canvas.current, () => data.current, setCaption, () => finish.current?.());
    control.current = handle;
    return () => handle.stop();
  }, []);

  useEffect(() => {
    if (!running) control.current?.close();
  }, [running]);

  return <div className="grid-stage" role="status" aria-live="polite">
    <canvas ref={canvas} aria-hidden="true" />
    <button type="button" className="grid-stage-skip" onClick={() => control.current?.close()}>Skip</button>
    <p className="grid-stage-caption">
      <span>{caption}</span>
      <span aria-hidden="true">·</span>
      <span>decorative sequence, not evidence</span>
    </p>
  </div>;
}