import { useEffect, useRef, useState } from 'react';
import { PRESENTATION, PRESENTATION_END, revealProgress, sceneFor } from '@/lib/presentation-lifecycle';
import { aggregateNodes, sizedNodes } from '@/lib/network-graph';
import { fitCamera, layoutNetwork, pointInView } from '@/lib/network-layout';
import { shortAddress, toneOf } from '@/components/trace/network/NetworkCanvas';
import '@/components/trace/enter-grid.css';

// Enter the grid.
//
// The sequence runs on its own clock and never reads retrieval status, so it
// cannot claim progress retrieval did not make, and a run that finishes in one
// second still gets a coherent reveal. Every node drawn here is a counterparty
// that was actually retrieved; the rest of the frame is decoration and is labelled
// as such.
//
// The last three stages place the counterparties with the same layout and camera
// the interactive network uses, so the reveal ends in the composition the reader
// then interacts with. The overlay fades out over it rather than being replaced.

const hash = text => {
  let h = 2166136261;
  for (let i = 0; i < String(text).length; i += 1) {
    h ^= String(text).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
};

// The room the overlay's own chrome occupies, so the composition matches the
// network panel rather than the raw window.
const INSETS = { top: 64, bottom: 96, left: 28, right: 28 };

const easeOut = k => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;

function mount(canvas, read, onScene, onDone) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) { onDone(); return { stop() {}, skip() {} }; }
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const start = performance.now();
  let frame = 0;
  let finished = false;
  let seen = '';

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    onDone();
  };

  function draw(now) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const elapsed = reduced ? PRESENTATION_END : now - start;
    const scene = sceneFor(elapsed, { reduced });
    if (scene.id !== seen) { seen = scene.id; onScene(scene); }
    const data = read();
    const t = reduced ? 0 : elapsed / 1000;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#04070f';
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.min(w, h) * 0.8);
    glow.addColorStop(0, 'rgba(16, 62, 92, 0.44)');
    glow.addColorStop(0.6, 'rgba(9, 30, 52, 0.18)');
    glow.addColorStop(1, 'rgba(4, 9, 18, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // ── the environment: a perspective grid that the camera moves through ─────
    const f = h * 0.95;
    const camZ = scene.index <= 1 ? 6.8 - 4.6 * scene.progress : 2.2;
    const project = (x, y, z) => {
      const dz = z + camZ;
      if (dz < 0.25) return null;
      const s = f / dz;
      return [w / 2 + x * s, h * 0.52 + (1.4 - y) * s, s];
    };
    const perspective = scene.index <= 2 ? (scene.index === 2 ? 0.5 * (1 - scene.progress) : Math.min(1, 0.2 + scene.progress)) : 0;
    if (perspective > 0.01) {
      ctx.globalAlpha = perspective;
      ctx.lineWidth = 1;
      for (let z = 0; z <= 16; z += 1) {
        const a = project(-9, 0, z);
        const b = project(9, 0, z);
        if (!a || !b) continue;
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.08 + 0.26 / (1 + z)})`;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      for (let x = -9; x <= 9; x += 1) {
        const a = project(x, 0, 0);
        const b = project(x, 0, 16);
        if (!a || !b) continue;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // ── the network's own positions, from the layout the reader will use ──────
    const graph = data.graph ?? { nodes: [] };
    const view = aggregateNodes(sizedNodes(graph.nodes ?? []), { limit: 44 });
    const layout = layoutNetwork({ nodes: view.shown, clusters: view.clusters, width: w, height: h });
    const camera = fitCamera(layout, { width: w, height: h, insets: INSETS, margin: 24 });
    const at = id => {
      const point = layout.positions.get(id);
      return point ? pointInView(point, camera, w, h) : null;
    };

    // The flat technical grid arrives as the perspective one leaves.
    const flat = scene.index <= 1 ? 0 : scene.index === 2 ? scene.progress * 0.5 : 0.5;
    if (flat > 0.01) {
      ctx.globalAlpha = flat;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
      const step = 48;
      ctx.beginPath();
      for (let x = (w / 2) % step; x < w; x += step) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, h); }
      for (let y = (h / 2) % step; y < h; y += step) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(w, Math.round(y) + 0.5); }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const subject = at('subject');
    const anchor = subject ?? { x: w / 2, y: h * 0.52 };

    // ── TRACE: the same particle body, gathering and then staying beside the
    // subject as the guide. It is never drawn as the subject.
    const contracting = scene.index <= 1;
    const coreR = contracting ? Math.min(w, h) * (0.19 - 0.1 * scene.progress) : Math.min(w, h) * 0.045;
    const orbit = scene.index <= 2 ? 0 : 54;
    const orbitAngle = t * 0.42;
    const coreX = anchor.x + Math.cos(orbitAngle) * orbit;
    const coreY = anchor.y + Math.sin(orbitAngle) * orbit * 0.7;
    ctx.globalCompositeOperation = 'lighter';
    // The body itself carries a luminous core, so TRACE stays identifiable through
    // the contraction and the entry instead of dissolving into the dark.
    const coreGlow = ctx.createRadialGradient(coreX, coreY, 0, coreX, coreY, coreR * 1.2);
    coreGlow.addColorStop(0, 'rgba(190, 255, 240, 0.5)');
    coreGlow.addColorStop(0.34, 'rgba(120, 226, 255, 0.22)');
    coreGlow.addColorStop(1, 'rgba(90, 120, 255, 0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(coreX, coreY, coreR * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(235, 255, 252, 0.92)';
    ctx.beginPath();
    ctx.arc(coreX, coreY, Math.max(3, coreR * 0.16), 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 240; i += 1) {
      const angle = hash(`a${i}`) * Math.PI * 2 + t * (0.9 + (i % 4) * 0.22);
      const spread = coreR * (0.35 + hash(`r${i}`) * 1.05);
      const swirl = 1 + 0.12 * Math.sin(t * 0.9 + i);
      ctx.globalAlpha = 0.26 + 0.5 * (contracting ? 1 - scene.progress * 0.35 : 0.55);
      ctx.fillStyle = i % 3 === 0 ? '#9287ff' : i % 3 === 1 ? '#53ffdb' : '#73d7ff';
      const px = coreX + Math.cos(angle) * spread * swirl;
      const py = coreY + Math.sin(angle) * spread * swirl;
      ctx.fillRect(px, py, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // ── the subject, and the pulse that establishes it ────────────────────────
    if (subject && scene.index >= 2) {
      const radius = Math.max(26, subject.r);
      if (scene.index === 2) {
        // One restrained luminous pulse travels outward from the wallet.
        const k = easeOut(scene.progress);
        ctx.globalAlpha = (1 - scene.progress) * 0.55;
        ctx.strokeStyle = '#14e8b5';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(subject.x, subject.y, radius * (0.6 + 2.6 * k), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const pulse = reduced ? 0.7 : 0.62 + 0.38 * Math.sin(t * 1.7);
      const halo = ctx.createRadialGradient(subject.x, subject.y, 0, subject.x, subject.y, radius * 2.2);
      halo.addColorStop(0, `rgba(20, 232, 181, ${0.3 * pulse})`);
      halo.addColorStop(1, 'rgba(20, 232, 181, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(subject.x, subject.y, radius * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 232, 181, 0.26)';
      ctx.lineWidth = 1;
      for (const scale of [1.35, 1.85]) {
        ctx.beginPath();
        ctx.arc(subject.x, subject.y, radius * scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#eafffb';
      ctx.beginPath();
      ctx.arc(subject.x, subject.y, Math.max(7, radius * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#14e8b5';
      ctx.font = '9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('S U B J E C T', subject.x, subject.y - radius * 1.35);
      ctx.fillStyle = '#c8f7ee';
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      if (data.wallet) ctx.fillText(shortAddress(data.wallet), subject.x, subject.y + radius * 1.35 + 12);
      ctx.textAlign = 'left';
    }

    // ── retrieved counterparties, revealed where they will stay ───────────────
    if (scene.index >= 3 && subject) {
      const total = view.shown.length;
      const reveal = i => revealProgress(scene, i, total);
      view.shown.forEach((node, index) => {
        const shown = reveal(index);
        if (shown <= 0) return;
        const point = at(node.id);
        if (!point) return;
        const color = toneOf(node);
        const appear = easeOut(shown);
        const r = Math.max(3, point.r) * (0.6 + 0.4 * appear);
        // The relationship draws itself in during the reconstruction stage.
        const path = scene.index <= 3 ? 0 : easeOut(scene.progress * 1.35 - (index / Math.max(1, total)) * 0.35);
        if (path > 0) {
          const mx = (subject.x + point.x) / 2 + (point.y - subject.y) * 0.09;
          const my = (subject.y + point.y) / 2 - (point.x - subject.x) * 0.09;
          const end = 0.15 + 0.85 * path;
          const inv = 1 - end;
          ctx.globalAlpha = 0.34 * appear;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(subject.x, subject.y);
          ctx.quadraticCurveTo(mx, my, inv * inv * subject.x + 2 * inv * end * mx + end * end * point.x, inv * inv * subject.y + 2 * inv * end * my + end * end * point.y);
          ctx.stroke();
        }
        // Once the relationships are drawn, one packet follows each leg in its own
        // direction, the same rule the network itself uses.
        if (!reduced && scene.index >= 4 && path > 0.5) {
          const inbound = node.direction === 'in' || node.direction === 'both';
          const outbound = node.direction === 'out' || node.direction === 'both';
          if (inbound || outbound) {
            const curveX = (subject.x + point.x) / 2 + (point.y - subject.y) * 0.09;
            const curveY = (subject.y + point.y) / 2 - (point.x - subject.x) * 0.09;
            const travel = (t * 0.3 + hash(node.id)) % 1;
            const step = inbound ? 1 - travel : travel;
            const k = 0.15 + 0.85 * step;
            const inv = 1 - k;
            const px = inv * inv * subject.x + 2 * inv * k * curveX + k * k * point.x;
            const py = inv * inv * subject.y + 2 * inv * k * curveY + k * k * point.y;
            ctx.globalAlpha = 0.7 * appear;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(px, py, 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        const halo = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, r * 3);
        halo.addColorStop(0, `${color}55`);
        halo.addColorStop(1, `${color}00`);
        ctx.globalAlpha = appear;
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(point.x, point.y, r * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(point.x, point.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (scene.index >= 4 && index < 12) {
          ctx.fillStyle = 'rgba(200, 226, 240, 0.82)';
          ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillText(node.label ?? shortAddress(node.address), point.x + r + 7, point.y + 3);
        }
      });
    }

    if (scene.done) finish();
  }

  function loop(now) {
    draw(now);
    if (!finished) frame = requestAnimationFrame(loop);
  }

  frame = requestAnimationFrame(loop);
  return {
    stop() { finished = true; cancelAnimationFrame(frame); },
    skip() { finish(); },
  };
}

export default function EnterGrid({ wallet, graph, complete = false, onFinish, onOpenResults }) {
  const canvas = useRef(null);
  const control = useRef(null);
  const [scene, setScene] = useState(() => sceneFor(0));
  // The overlay fades out over the network instead of being swapped for it, so the
  // composition the reveal established is the one the reader then interacts with.
  const [leaving, setLeaving] = useState(false);
  const settled = useRef(false);
  const data = useRef({ wallet, graph, complete });
  data.current = { wallet, graph, complete };
  const finish = useRef(onFinish);
  finish.current = onFinish;

  const settle = () => {
    if (settled.current) return;
    settled.current = true;
    setLeaving(true);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    window.setTimeout(() => finish.current?.(), reduce ? 0 : 460);
  };

  useEffect(() => {
    const handle = mount(canvas.current, () => data.current, setScene, settle);
    control.current = handle;
    return () => handle.stop();
  }, []);

  const counts = graph?.counts ?? { discovered: 0, transactions: 0 };
  return <div className="eg-stage" data-leaving={leaving || undefined} role="region" aria-label="Entering the investigation">
    <canvas ref={canvas} aria-hidden="true"/>
    <div className="eg-top">
      <div>
        <p className="eg-eyebrow">TRACE <i>/</i> ENTERING THE GRID</p>
        <p className="eg-wallet mono">{shortAddress(wallet)}</p>
      </div>
      <div className="eg-actions">
        {complete && <button type="button" data-primary="true" onClick={onOpenResults}>Open results</button>}
        <button type="button" onClick={() => control.current?.skip()}>Skip cinematic</button>
      </div>
    </div>
    {complete && <p className="eg-ready" role="status"><span aria-hidden="true"/>Evidence retrieved. Results are ready now.</p>}
    <div className="eg-bottom">
      <p className="eg-caption">
        {scene.caption}
        <span>Visualisation of retrieved evidence · nothing is being invented or fetched</span>
      </p>
      <p className="eg-counts">
        <b>{counts.discovered}</b> {counts.discovered === 1 ? 'counterparty' : 'counterparties'}<br/>
        <b>{counts.transactions}</b> {counts.transactions === 1 ? 'transaction' : 'transactions'} retrieved
        {counts.aggregated > 0 && <><br/>{counts.aggregated} grouped while the network settles</>}
      </p>
    </div>
  </div>;
}