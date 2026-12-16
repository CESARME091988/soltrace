import { useEffect, useRef, useState } from 'react';
import { PRESENTATION, PRESENTATION_END, sceneFor } from '@/lib/presentation-lifecycle';
import { aggregateNodes, sizedNodes } from '@/lib/network-graph';
import '@/components/trace/enter-grid.css';

// Enter the grid.
//
// The sequence runs on its own clock and never reads retrieval status, so it
// cannot claim progress retrieval did not make, and a run that finishes in one
// second still gets a coherent reveal. Every node drawn here is a counterparty
// that was actually retrieved; the rest of the frame is decoration and is labelled
// as such.

const hash = text => {
  let h = 2166136261;
  for (let i = 0; i < String(text).length; i += 1) {
    h ^= String(text).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
};

const short = address => (address && address.length > 18 ? `${address.slice(0, 6)}…${address.slice(-6)}` : address ?? '');

const toneOf = node => {
  if (node.classification === 'bridge') return '#9945ff';
  if (node.classification === 'cex_hot' || node.classification === 'cex_deposit') return '#38bdf8';
  if (node.direction === 'in') return '#14e8b5';
  if (node.direction === 'out') return '#f05268';
  return '#38bdf8';
};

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
    ctx.fillStyle = '#040912';
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.52, 0, w * 0.5, h * 0.52, Math.min(w, h) * 0.8);
    glow.addColorStop(0, 'rgba(16, 62, 92, 0.5)');
    glow.addColorStop(1, 'rgba(4, 9, 18, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const f = h * 0.95;
    const camZ = scene.id === PRESENTATION.CONNECTING ? 6.4
      : scene.id === PRESENTATION.CONTRACTING ? 5.4 - 0.6 * scene.progress
        : scene.id === PRESENTATION.ENTERING_GRID ? 4.8 - 2.4 * scene.progress
          : scene.id === PRESENTATION.DISCOVERING ? 2.4
            : scene.id === PRESENTATION.RECONSTRUCTING ? 2.4 + 2.2 * scene.progress
              : 4.6;
    const project = (x, y, z) => {
      const dz = z + camZ;
      if (dz < 0.25) return null;
      const s = f / dz;
      return [w / 2 + x * s, h * 0.52 + (1.4 - y) * s, s];
    };

    // Ambient stars: decoration, kept clearly behind the evidence.
    ctx.fillStyle = 'rgba(150, 215, 255, 0.4)';
    for (let i = 0; i < 90; i += 1) {
      ctx.fillRect(hash(`sx${i}`) * w, hash(`sy${i}`) * h, 1.3, 1.3);
    }

    // Perspective grid, from the third scene onward.
    const gridAlpha = scene.index < 2 ? 0 : scene.id === PRESENTATION.ENTERING_GRID ? 0.25 + 0.45 * scene.progress : 0.55;
    if (gridAlpha > 0) {
      ctx.globalAlpha = gridAlpha;
      ctx.lineWidth = 1;
      for (let z = 0; z <= 16; z += 1) {
        const a = project(-9, 0, z);
        const b = project(9, 0, z);
        if (!a || !b) continue;
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.1 + 0.3 / (1 + z)})`;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      for (let x = -9; x <= 9; x += 1) {
        const a = project(x, 0, 0);
        const b = project(x, 0, 16);
        if (!a || !b) continue;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.11)';
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const minDim = Math.min(w, h);
    // The entity keeps its identity: a particle body that contracts into a core
    // and then stays beside the subject as the guide.
    const coreR = scene.id === PRESENTATION.CONNECTING ? minDim * (0.2 - 0.05 * scene.progress)
      : scene.id === PRESENTATION.CONTRACTING ? minDim * (0.15 - 0.1 * scene.progress)
        : minDim * 0.05;
    const core = project(0, scene.id === PRESENTATION.CONNECTING || scene.id === PRESENTATION.CONTRACTING ? 0.05 : 0.42, 0);
    if (core) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 220; i += 1) {
        const angle = hash(`a${i}`) * Math.PI * 2 + t * (1.1 + (i % 4) * 0.25);
        const r = coreR * (0.4 + hash(`r${i}`) * 0.9) * (core[2] / f);
        ctx.globalAlpha = 0.22 + 0.5 * (1 - Math.min(1, coreR / (minDim * 0.2)));
        ctx.fillStyle = i % 3 === 0 ? '#9287ff' : i % 3 === 1 ? '#53ffdb' : '#73d7ff';
        ctx.fillRect(core[0] + Math.cos(angle) * r, core[1] + Math.sin(angle) * r, 1.5, 1.5);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // The subject: the wallet under investigation, never the guide.
    const subject = project(0, 0, 0);
    if (subject && scene.index >= 2) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 2);
      const halo = ctx.createRadialGradient(subject[0], subject[1], 0, subject[0], subject[1], 70);
      halo.addColorStop(0, `rgba(20, 232, 181, ${0.42 * pulse})`);
      halo.addColorStop(1, 'rgba(20, 232, 181, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(subject[0], subject[1], 70, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#befff0';
      ctx.beginPath();
      ctx.arc(subject[0], subject[1], 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c8f7ee';
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      if (data.wallet) ctx.fillText(short(data.wallet), subject[0], subject[1] + 22);
      ctx.textAlign = 'left';
    }

    // Real counterparties, revealed in rank order.
    const graph = data.graph ?? { nodes: [] };
    const view = aggregateNodes(sizedNodes(graph.nodes ?? []), { limit: 44 });
    const revealCount = scene.id === PRESENTATION.DISCOVERING
      ? Math.round(view.shown.length * Math.min(1, scene.progress * 1.2))
      : scene.index > 3 ? view.shown.length : 0;
    const center = subject ?? [w / 2, h * 0.52, 1];
    for (let i = 0; i < revealCount; i += 1) {
      const node = view.shown[i];
      const angle = hash(node.id) * Math.PI * 2;
      const radius = 2.1 + hash(`r${node.id}`) * 2.2;
      const p = project(Math.cos(angle) * radius, 0.1 + hash(`y${node.id}`) * 0.3, Math.sin(angle) * radius * 0.55 + 0.4);
      if (!p) continue;
      const color = toneOf(node);
      const inbound = node.direction === 'in' || (node.direction === 'both' && i % 2 === 0);
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(center[0], center[1]);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      // One travelling packet per relationship, travelling in its real direction:
      // an inbound transfer runs from the counterparty to the subject, an outbound
      // one away from it. Bidirectional wallets show a packet each way.
      const travel = ((t * 0.22 + hash(`p${node.id}`)) % 1);
      const step = inbound ? 1 - travel : travel;
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = color;
      ctx.fillRect(center[0] + (p[0] - center[0]) * step - 1, center[1] + (p[1] - center[1]) * step - 1, 2, 2);
      if (node.direction === 'both') {
        const other = inbound ? travel : 1 - travel;
        ctx.globalAlpha = 0.4;
        ctx.fillRect(center[0] + (p[0] - center[0]) * other - 1, center[1] + (p[1] - center[1]) * other - 1, 1.6, 1.6);
      }
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(p[0], p[1], Math.max(1.4, Math.min(3.4, (p[2] / f) * (5 + Math.sqrt(node.count) * 1.4))), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (scene.index >= 4 && i < 12) {
        ctx.fillStyle = 'rgba(200, 226, 240, 0.82)';
        ctx.font = '9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(node.label ?? short(node.address), p[0] + 6, p[1] + 3);
      }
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
  const data = useRef({ wallet, graph, complete });
  data.current = { wallet, graph, complete };
  const finish = useRef(onFinish);
  finish.current = onFinish;

  useEffect(() => {
    const handle = mount(canvas.current, () => data.current, setScene, () => finish.current?.());
    control.current = handle;
    return () => handle.stop();
  }, []);

  const counts = graph?.counts ?? { discovered: 0, transactions: 0 };
  return <div className="eg-stage" role="region" aria-label="Entering the investigation">
    <canvas ref={canvas} aria-hidden="true" />
    <div className="eg-top">
      <div>
        <p className="eg-eyebrow">TRACE <i>/</i> ENTERING THE GRID</p>
        <p className="eg-wallet mono">{short(wallet)}</p>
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