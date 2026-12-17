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
//
// Everything behind the evidence is atmosphere: a deep navy field, one restrained
// radial light, a fine technical grid and a few drifting particles. None of it is
// a figure, and none of it moves fast enough to compete with the evidence.

const hash = text => {
  let h = 2166136261;
  for (let i = 0; i < String(text).length; i += 1) {
    h ^= String(text).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
};

export const shortAddress = address => (address && address.length > 18 ? `${address.slice(0, 6)}…${address.slice(-6)}` : address ?? '');

// Transfer direction owns the colour. A recognised service keeps its real
// direction and is marked with a separate ring, so one colour never means two
// unrelated things.
export const toneOf = node => {
  if (node.direction === 'in') return '#14e8b5';
  if (node.direction === 'out') return '#f05268';
  if (node.direction === 'both') return '#38bdf8';
  return '#f5b942';
};

// The classification mark: a bridge is violet, a recognised exchange or program is
// cyan. It is a ring around the node, never a replacement for its direction.
export const badgeOf = node => {
  if (node.classification === 'bridge') return '#9945ff';
  if (node.classification === 'cex_hot' || node.classification === 'cex_deposit') return '#38bdf8';
  if (node.classification === 'protocol' || node.classification === 'dex_pool') return '#7c8ba1';
  if (node.classification === 'scam') return '#f5b942';
  return null;
};

const SUBJECT = '#14e8b5';
const MONO = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
const MONO_SMALL = '9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
const SANS = '11.5px Inter, ui-sans-serif, system-ui, sans-serif';

// A label with a soft plate behind it, so a name stays readable over a path
// without the plate becoming a card.
function plate(ctx, x, y, text, font, tone) {
  ctx.font = font;
  const width = ctx.measureText(text).width;
  const pad = 3;
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = 'rgba(4, 9, 18, 0.82)';
  ctx.beginPath();
  const left = x - pad;
  const top = y - 10;
  const w = width + pad * 2;
  const h = 14;
  const r = 4;
  ctx.moveTo(left + r, top);
  ctx.arcTo(left + w, top, left + w, top + h, r);
  ctx.arcTo(left + w, top + h, left, top + h, r);
  ctx.arcTo(left, top + h, left, top, r);
  ctx.arcTo(left, top, left + w, top, r);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = tone;
  ctx.fillText(text, x, y);
  return { x: left, y: top, w, h };
}

const overlaps = (box, boxes) => boxes.some(other => !(box.x + box.w < other.x || other.x + other.w < box.x || box.y + box.h < other.y || other.y + other.h < box.y));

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

    // ── atmosphere ────────────────────────────────────────────────────────────
    ctx.fillStyle = '#04070f';
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.min(w, h) * 0.78);
    glow.addColorStop(0, 'rgba(16, 62, 92, 0.36)');
    glow.addColorStop(0.55, 'rgba(9, 30, 52, 0.16)');
    glow.addColorStop(1, 'rgba(4, 9, 18, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // A fine technical grid, far behind the evidence.
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.045)';
    ctx.lineWidth = 1;
    const step = 48;
    ctx.beginPath();
    for (let x = (w / 2) % step; x < w; x += step) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, h); }
    for (let y = (h / 2) % step; y < h; y += step) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(w, Math.round(y) + 0.5); }
    ctx.stroke();

    // Sparse drifting particles: depth, not data.
    for (let i = 0; i < 46; i += 1) {
      const px = (hash(`px${i}`) * w + (reduced ? 0 : t * (2 + (i % 3)) * 0.6)) % w;
      const py = (hash(`py${i}`) * h + (reduced ? 0 : Math.sin(t * 0.25 + i) * 6)) % h;
      ctx.globalAlpha = 0.1 + hash(`pa${i}`) * 0.16;
      ctx.fillStyle = i % 4 === 0 ? '#9945ff' : '#8fd8ff';
      ctx.fillRect(px, py, 1.4, 1.4);
    }
    ctx.globalAlpha = 1;

    const subject = at('subject');
    const selected = data.selected ?? null;
    const nodes = data.nodes ?? [];

    // ── relationships ─────────────────────────────────────────────────────────
    for (const node of nodes) {
      const point = at(node.id);
      if (!point || !subject) continue;
      const dim = selected && selected !== node.id;
      const age = born.has(node.id) ? Math.min(1, (now - born.get(node.id)) / 600) : (born.set(node.id, now), 0);
      const color = toneOf(node);
      const inbound = node.direction === 'in' || node.direction === 'both';
      const outbound = node.direction === 'out' || node.direction === 'both';
      const weight = Math.min(2.4, 0.8 + Math.sqrt(node.count ?? 1) * 0.34);

      // A gentle, controlled curve away from the chord. One lane carries one leg,
      // so a bidirectional pair never shares a line for opposite directions.
      const dx = point.x - subject.x;
      const dy = point.y - subject.y;
      const length = Math.hypot(dx, dy) || 1;
      const bend = Math.min(48, length * 0.09);
      const nx = -dy / length;
      const ny = dx / length;
      const legs = [inbound && 'in', outbound && 'out'].filter(Boolean);
      const lanes = legs.length > 1 ? [-3.2, 3.2] : [0];

      for (const lane of lanes) {
        // Which leg this lane carries.
        const leg = legs.length > 1 ? (lane < 0 ? 'in' : 'out') : legs[0] ?? null;
        const inbound = leg === 'in';
        const outbound = leg === 'out';
        const mx = (subject.x + point.x) / 2 + nx * (bend + lane);
        const my = (subject.y + point.y) / 2 + ny * (bend + lane);
        const tone = legs.length > 1 ? (inbound ? '#14e8b5' : '#f05268') : color;

        ctx.globalAlpha = (dim ? 0.1 : 0.3) * Math.max(0.25, age);
        ctx.strokeStyle = tone;
        ctx.lineWidth = dim ? 0.8 : weight;
        ctx.beginPath();
        ctx.moveTo(subject.x, subject.y);
        ctx.quadraticCurveTo(mx, my, point.x, point.y);
        ctx.stroke();

        const place = share => {
          const inv = 1 - share;
          return [inv * inv * subject.x + 2 * inv * share * mx + share * share * point.x, inv * inv * subject.y + 2 * inv * share * my + share * share * point.y];
        };
        // Packets travel in the leg's own direction: from the counterparty toward
        // the subject for an inbound leg, away from it for an outbound one.
        // Motion is a representation of observed transfers, never of activity now.
        if (!reduced) {
          const travel = (t * (data.running ? 0.42 : 0.24) + hash(node.id) + (legs.length > 1 && outbound ? 0.5 : 0)) % 1;
          ctx.globalAlpha = dim ? 0.18 : 0.8;
          ctx.fillStyle = tone;
          const dot = (px, py) => {
            ctx.beginPath();
            ctx.arc(px, py, dim ? 1 : 1.7, 0, Math.PI * 2);
            ctx.fill();
          };
          if (inbound) {
            const [px, py] = place(1 - travel);
            dot(px, py);
          }
          if (outbound) {
            const [px, py] = place(travel);
            dot(px, py);
          }
        }

        // A chevron repeats the direction without colour.
        ctx.globalAlpha = dim ? 0.14 : 0.6;
        ctx.fillStyle = tone;
        const [cx, cy] = place(0.56);
        const sign = inbound && !outbound ? -1 : 1;
        const ux = (dx / length) * sign;
        const uy = (dy / length) * sign;
        ctx.beginPath();
        ctx.moveTo(cx + ux * 5.5, cy + uy * 5.5);
        ctx.lineTo(cx - uy * 3.2 - ux * 1.5, cy + ux * 3.2 - uy * 1.5);
        ctx.lineTo(cx + uy * 3.2 - ux * 1.5, cy - ux * 3.2 - uy * 1.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // ── grouped wallets ───────────────────────────────────────────────────────
    for (const cluster of data.clusters ?? []) {
      const point = at(cluster.id);
      if (!point || !subject) continue;
      ctx.globalAlpha = 0.2;
      ctx.strokeStyle = '#38bdf8';
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(subject.x, subject.y);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = 'rgba(127, 215, 255, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(7, point.r), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d9fbff';
      ctx.font = MONO_SMALL;
      ctx.textAlign = 'center';
      ctx.fillText(String(cluster.members.length), point.x, point.y + 3);
      ctx.textAlign = 'left';
      if (selected === cluster.id) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(point.x, point.y, Math.max(9, point.r) + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // ── counterparties ────────────────────────────────────────────────────────
    // Labels are placed largest first, and one that would collide is left out, so
    // a name is never printed over another name.
    const boxes = [];
    const roomy = camera.zoom >= 0.55 && nodes.length <= 60;
    const ranked = [...nodes].sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || String(a.id).localeCompare(String(b.id), 'en'));
    // A caller that prioritised its own labels owns that choice. With none, the
    // largest relationships are labelled, and zooming reveals the rest.
    const given = data.labelIds instanceof Set ? data.labelIds : null;
    const labelsOff = !!given && given.size === 0;
    const labelled = given ?? new Set(roomy ? ranked.slice(0, 26).map(node => node.id) : ranked.slice(0, 10).map(node => node.id));

    for (const node of ranked) {
      const point = at(node.id);
      if (!point) continue;
      const dim = selected && selected !== node.id;
      const color = toneOf(node);
      const badge = badgeOf(node);
      const r = Math.max(3, point.r);

      if (!dim) {
        const halo = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, r * 3.2);
        halo.addColorStop(0, `${color}44`);
        halo.addColorStop(1, `${color}00`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(point.x, point.y, r * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = dim ? 0.26 : 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(point.x, point.y, r, 0, Math.PI * 2);
      ctx.fill();
      // A recognised service keeps its direction colour and gains a ring.
      if (badge) {
        ctx.globalAlpha = dim ? 0.2 : 0.85;
        ctx.strokeStyle = badge;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(point.x, point.y, r + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (selected === node.id) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(point.x, point.y, r + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(point.x, point.y, r + 9, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      if (dim || !point) continue;
      const current = selected === node.id;
      const showName = current || labelled.has(node.id) || (!labelsOff && camera.zoom >= 1.3);
      if (!showName) continue;
      const name = node.label ?? shortAddress(node.address);
      const box = { x: point.x + r + 7, y: point.y - 10, w: Math.max(40, name.length * 6.4), h: current ? 30 : 14 };
      if (!current && overlaps(box, boxes)) continue;
      boxes.push(box);
      ctx.globalAlpha = 0.96;
      plate(ctx, point.x + r + 7, point.y + 3, name, node.label ? SANS : MONO, node.label ? '#e8f4ff' : '#bcd3e6');
      if (current) {
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = '#8fb0c8';
        ctx.font = MONO_SMALL;
        ctx.fillText(shortAddress(node.address), point.x + r + 7, point.y + 16);
      }
      ctx.globalAlpha = 1;
    }

    // ── the subject ───────────────────────────────────────────────────────────
    if (subject) {
      const pulse = reduced ? 0.7 : 0.62 + 0.38 * Math.sin(t * 1.7);
      const radius = Math.max(30, subject.r);
      const halo = ctx.createRadialGradient(subject.x, subject.y, 0, subject.x, subject.y, radius * 2.4);
      halo.addColorStop(0, `rgba(20, 232, 181, ${0.3 * pulse})`);
      halo.addColorStop(0.55, `rgba(20, 232, 181, ${0.09 * pulse})`);
      halo.addColorStop(1, 'rgba(20, 232, 181, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(subject.x, subject.y, radius * 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Concentric orbital treatment: the subject is the anchor of the network,
      // never the guide.
      ctx.strokeStyle = 'rgba(20, 232, 181, 0.24)';
      ctx.lineWidth = 1;
      for (const scale of [1.35, 1.85]) {
        ctx.beginPath();
        ctx.arc(subject.x, subject.y, radius * scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (!reduced) {
        const orbit = t * 0.5;
        ctx.fillStyle = 'rgba(190, 255, 240, 0.85)';
        for (let i = 0; i < 2; i += 1) {
          const a = orbit + i * Math.PI;
          ctx.beginPath();
          ctx.arc(subject.x + Math.cos(a) * radius * 1.85, subject.y + Math.sin(a) * radius * 1.85, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.fillStyle = '#eafffb';
      ctx.beginPath();
      ctx.arc(subject.x, subject.y, Math.max(7, radius * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 232, 181, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(subject.x, subject.y, radius * 0.42, 0, Math.PI * 2);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#14e8b5';
      ctx.font = '9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('S U B J E C T', subject.x, subject.y - radius * 1.35);
      if (data.subjectAddress) {
        ctx.fillStyle = '#c8f7ee';
        ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(shortAddress(data.subjectAddress), subject.x, subject.y + radius * 1.35 + 12);
      }
      ctx.textAlign = 'left';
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

  // Pointer interaction. One pointer drags to pan and clicks to pick; two pointers
  // pinch to zoom. A pinch never picks a wallet, because the gesture that ends it
  // is not a click.
  const pointers = new Map();
  let down = null;
  let moved = false;
  let pinch = null;
  // One coordinate system for the drawing and the pointer: the canvas box.
  const local = event => {
    const rect = canvas.getBoundingClientRect();
    const [x, y] = [event.clientX - rect.left, event.clientY - rect.top];
    return { x, y };
  };
  const onDown = event => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture?.(event.pointerId);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const rect = canvas.getBoundingClientRect();
      pinch = {
        distance: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid: { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top },
      };
      down = null;
      moved = true;
      return;
    }
    if (pointers.size > 2) return;
    down = { x: event.clientX, y: event.clientY };
    moved = false;
  };
  const onMove = event => {
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2) {
      if (!pinch) return;
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const factor = distance / pinch.distance;
      if (Math.abs(factor - 1) > 0.004) {
        dataRef.current?.onPinch?.(factor, pinch.mid);
        pinch.distance = distance;
      }
      return;
    }
    if (!down) {
      // Cursor feedback only: no state changes while the pointer is idle.
      const at = local(event);
      const hit = dataRef.current?.hit?.(at.x, at.y);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      return;
    }
    const dx = event.clientX - down.x;
    const dy = event.clientY - down.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    down = { x: event.clientX, y: event.clientY };
    dataRef.current?.onPan?.(dx, dy);
  };
  const onUp = event => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
    if (down && !moved) {
      const at = local(event);
      dataRef.current?.onPick?.(at.x, at.y);
    }
    down = null;
  };
  const onWheel = event => {
    event.preventDefault();
    const at = local(event);
    dataRef.current?.onZoom?.(event.deltaY, at);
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