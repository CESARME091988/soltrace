// The TRACE entity. Decorative only: the geometry never encodes wallet data.
// Browser-only, mounted from a React effect that returns the cleanup.
export function mountTraceEntity(c) {
  if (!c) return undefined;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  const { sin, cos } = Math;
  const stars = Array.from({ length: 800 }, () => [Math.random(), Math.random(), Math.random()]);

  function draw(t) {
    let w = c.clientWidth;
    let h = c.clientHeight;
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = w * d;
      c.height = h * d;
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!w || !h) return;
    const x = w * 0.5;
    const y = h * 0.49;
    const r = Math.min(w * 0.31, h * 0.315);
    if (motion.matches) t = 0;
    for (const [u, v, z] of stars) {
      ctx.fillStyle = `rgba(121,206,255,${z * 0.53})`;
      ctx.fillRect(u * w, v * h, z * 1.7, z * 1.7);
    }

    ctx.translate(x, y);
    const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.52);
    haze.addColorStop(0, '#040a1b');
    haze.addColorStop(0.6, '#0d536f77');
    haze.addColorStop(1, '#13396300');
    ctx.fillStyle = haze;
    ctx.fillRect(-2 * r, -2 * r, 4 * r, 4 * r);
    ctx.lineWidth = 0.8;
    for (let k = 0; k < 4; k += 1) {
      ctx.strokeStyle = ['#73d7ff44', '#53ffdb55', '#9287ff55', '#9fd3fa33'][k];
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1.24 + k * 0.09), r * (k === 0 ? 1.24 : 0.34 + 0.08 * k), k * 0.86 + 0.06 * t, 0, tau);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 90; j += 1) {
      const b = (j / 89 - 0.5) * 3.08;
      const cb = cos(b);
      const sb = sin(b);
      ctx.fillStyle = `hsl(${181 + 69 * (0.5 + 0.5 * sb)} 98% 63%)`;
      for (let i = 0; i < 186 * cb; i += 1) {
        const a = (i * tau) / (186 * cb) + t * 0.26 + j * 0.014;
        const ca = cos(a);
        const sa = sin(a);
        const z = cb * sa;
        const rad = r * (1 + 0.05 * sin(6 * a + 5 * b + t) * cb + 0.045 * sin(11 * b + t * 1.4 + 2 * ca) + 0.018 * cos(16 * a - t) * cb);
        const X = cb * ca;
        const Y = sb + 0.078 * cos(4 * a + b * 6 + t) * cb;
        ctx.globalAlpha = (0.24 + 0.7 * (1 - Math.abs(z)) ** 3) * (z < 0 ? 0.4 : 1);
        const s = (1.15 + 0.62 * cos(j * 0.83 + a * 4 + t)) * Math.min(1.5, r / 145);
        ctx.fillRect((X * 0.91 + Y * 0.41) * rad, (Y * 0.91 - X * 0.41) * rad, s, s);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  let frame = 0;
  let last = -100;
  let visible = true;
  // Interaction with the investigation settings adds a short burst of orbital
  // speed that decays away. The geometry itself never changes.
  let phase = 0;
  let boost = 0;
  let previous = performance.now();
  const react = () => { boost = Math.min(2.4, boost + 1); };
  window.addEventListener('soltrace:entity-react', react);

  function loop(ms) {
    const delta = Math.min(0.12, Math.max(0, (ms - previous) / 1000));
    previous = ms;
    boost *= 0.94;
    phase += delta * (1 + boost * 1.8);
    if (ms - last >= 33) {
      draw(phase);
      last = ms;
    }
    frame = requestAnimationFrame(loop);
  }

  // Never draw inside a ResizeObserver delivery: resizing the canvas backing
  // store there re-triggers the observer and the browser reports a loop.
  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!visible || document.hidden) return;
    frame = requestAnimationFrame(() => {
      draw(phase);
      if (!motion.matches) frame = requestAnimationFrame(loop);
    });
  }

  const size = new ResizeObserver(sync);
  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    sync();
  });
  size.observe(c);
  observer.observe(c);
  motion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();

  return () => {
    cancelAnimationFrame(frame);
    size.disconnect();
    observer.disconnect();
    motion.removeEventListener('change', sync);
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('soltrace:entity-react', react);
  };
}