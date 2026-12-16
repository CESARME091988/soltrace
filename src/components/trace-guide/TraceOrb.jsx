import { useEffect, useRef } from 'react';

const COUNT = 190;
const GOLDEN = 2.399963229728653;

function sphere() {
  const points = [];
  for (let i = 0; i < COUNT; i += 1) {
    const y = 1 - (i / (COUNT - 1)) * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = i * GOLDEN;
    points.push({ x: Math.cos(theta) * ring, y, z: Math.sin(theta) * ring, seed: (i * 37) % 100 / 100 });
  }
  return points;
}

// A luminous particle sphere. It settles while idle, ripples while explaining
// and sends pulses outward when the case context changes. Never blocks input
// and never animates for visitors who ask for reduced motion.
export default function TraceOrb({ mood = 'idle', size = 92, className = '' }) {
  const ref = useRef(null);
  const moodRef = useRef(mood);
  moodRef.current = mood;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const points = sphere();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let angle = 0;
    let frame = 0;
    let raf = 0;

    const draw = () => {
      frame += 1;
      const current = moodRef.current;
      angle += current === 'idle' ? 0.0042 : 0.0085;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const radius = size * 0.33;

      ctx.strokeStyle = 'rgba(20, 232, 181, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.06, 0, Math.PI * 2);
      ctx.stroke();

      if (current === 'pulse') {
        const wave = (frame % 90) / 90;
        ctx.strokeStyle = `rgba(20, 232, 181, ${0.34 * (1 - wave)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * (1 + wave * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const point of points) {
        const x = point.x * Math.cos(angle) - point.z * Math.sin(angle);
        const z = point.x * Math.sin(angle) + point.z * Math.cos(angle);
        const depth = (z + 1) / 2;
        const scale = 0.72 + depth * 0.42;
        const ripple = current === 'explain' ? 0.5 + 0.5 * Math.sin(frame * 0.045 - depth * 6.2) : 1;
        const alpha = (0.16 + depth * 0.72) * (0.55 + ripple * 0.45);
        const accent = point.seed > 0.86;
        ctx.fillStyle = accent ? `rgba(153, 69, 255, ${alpha})` : `rgba(20, 232, 181, ${alpha})`;
        ctx.beginPath();
        ctx.arc(cx + x * radius * scale, cy + point.y * radius * scale, (0.7 + depth * 1.15) * (size / 92), 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced) raf = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(raf);
  }, [size]);

  return <canvas ref={ref} className={`tg-orb ${className}`} style={{ width: size, height: size }} aria-hidden="true" />;
}