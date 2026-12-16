// The TRACE entity. Decorative only: the geometry never encodes wallet data.
//
// Behaviour comes from one shared table (entity-state.js), so the entity reads the
// same on the homepage, the setup screen, during capture and in the workspace. The
// caller sets the state; this module never decides one, so it can never imply
// progress, a finding or a discovery that did not happen.
import { ENTITY_TONES, REDUCED_MOTION_STATE, entityMotion } from '@/lib/entity-state';

const ORBIT = ['#73d7ff44', '#53ffdb55', '#9287ff55', '#9fd3fa33'];

// Returns a controller, or null where there is no canvas or no 2D context.
export function createEntity(c) {
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  const { sin, cos } = Math;
  const stars = Array.from({ length: 800 }, () => [Math.random(), Math.random(), Math.random()]);
  let state = 'idle';
  let converge = 0;
  let flash = 0;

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
    const still = motion.matches;
    if (still) t = 0;
    const m = still ? REDUCED_MOTION_STATE : entityMotion(state);
    const tones = ENTITY_TONES[m.tone] ?? ENTITY_TONES.mint;
    const x = w * 0.5;
    const y = h * 0.49;
    // Breathing scales the whole structure a fraction of a percent; convergence
    // draws the particles toward the centre while the reader is focused.
    const breath = 1 + m.breath * 0.05 * sin(t * 0.9);
    const r = Math.min(w * 0.31, h * 0.315) * breath;
    const pull = 1 - 0.18 * converge;
    for (const [u, v, z] of stars) {
      ctx.fillStyle = `rgba(121,206,255,${z * 0.53 * (0.45 + 0.55 * m.glow)})`;
      ctx.fillRect(u * w, v * h, z * 1.7, z * 1.7);
    }

    ctx.translate(x, y);
    const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.52);
    haze.addColorStop(0, '#040a1b');
    haze.addColorStop(0.6, `hsla(${tones.hue}, 90%, 45%, ${(0.28 + 0.3 * m.glow).toFixed(3)})`);
    haze.addColorStop(1, '#13396300');
    ctx.fillStyle = haze;
    ctx.fillRect(-2 * r, -2 * r, 4 * r, 4 * r);
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = 0.45 + 0.55 * m.glow;
    for (let k = 0; k < 4; k += 1) {
      ctx.strokeStyle = ORBIT[k];
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1.24 + k * 0.09), r * (k === 0 ? 1.24 : 0.34 + 0.08 * k), k * 0.86 + 0.06 * t, 0, tau);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 90; j += 1) {
      const b = (j / 89 - 0.5) * 3.08;
      const cb = cos(b);
      const sb = sin(b);
      ctx.fillStyle = `hsl(${tones.alt + 69 * (0.5 + 0.5 * sb)} 98% 63%)`;
      for (let i = 0; i < 186 * cb; i += 1) {
        const a = (i * tau) / (186 * cb) + t * 0.26 + j * 0.014;
        const ca = cos(a);
        const sa = sin(a);
        const z = cb * sa;
        // `wave` adds a slow surface ripple while TRACE is speaking.
        const rad = r * pull * (1 + (0.05 + 0.06 * m.wave) * sin(6 * a + 5 * b + t) * cb + 0.045 * sin(11 * b + t * 1.4 + 2 * ca) + 0.018 * cos(16 * a - t) * cb);
        const X = cb * ca;
        const Y = sb + 0.078 * cos(4 * a + b * 6 + t) * cb;
        ctx.globalAlpha = (0.24 + 0.7 * (1 - Math.abs(z)) ** 3) * (z < 0 ? 0.4 : 1) * (0.55 + 0.45 * m.glow);
        const s = (1.15 + 0.62 * cos(j * 0.83 + a * 4 + t)) * Math.min(1.5, r / 145);
        ctx.fillRect((X * 0.91 + Y * 0.41) * rad, (Y * 0.91 - X * 0.41) * rad, s, s);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // A discovery pulse: one ring travelling outward and fading. It marks an event
    // the application already observed; it never implies progress of its own.
    if (flash > 0.02 && !still) {
      ctx.strokeStyle = `hsla(${tones.alt}, 96%, 68%, ${(flash * 0.5).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1.05 + (1 - flash) * 0.85), r * (1.05 + (1 - flash) * 0.85), 0, 0, tau);
      ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  let frame = 0;
  let last = -100;
  let visible = true;
  let phase = 0;
  let boost = 0;
  let previous = performance.now();
  // Interaction with the investigation settings adds a short burst of orbital
  // speed that decays away. The geometry itself never changes.
  const react = () => { boost = Math.min(2.4, boost + 1); };
  window.addEventListener('soltrace:entity-react', react);

  function loop(ms) {
    const delta = Math.min(0.12, Math.max(0, (ms - previous) / 1000));
    previous = ms;
    const m = motion.matches ? REDUCED_MOTION_STATE : entityMotion(state);
    converge += (m.converge - converge) * 0.08;
    boost *= 0.94;
    flash *= 0.955;
    phase += delta * m.speed * (1 + boost * 1.8);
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

  return {
    setState(next) { state = typeof next === 'string' && next ? next : 'idle'; },
    // One pulse per meaningful event the application already observed.
    pulse() { flash = 1; },
    destroy() {
      cancelAnimationFrame(frame);
      size.disconnect();
      observer.disconnect();
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('soltrace:entity-react', react);
    },
  };
}

// Kept for the surfaces that only need the cleanup function.
export function mountTraceEntity(c) {
  const entity = createEntity(c);
  return entity ? entity.destroy : undefined;
}