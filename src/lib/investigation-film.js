const W = 720, H = 1280, TAU = Math.PI * 2;
const ink = '#1c2430', muted = '#5c6778', sheet = '#e7ebf0', line = '#d5d8de';
const start = '#2f9e62', hub = '#6d5bd0', leaf = '#ffffff', active = '#2f6f4e';

function network(view) {
  const ids = new Map([[view.root, 0]]), edges = new Map();
  for (const row of view.rows) for (const { a, b } of row.transfers) {
    if (!a || !b || a === b) continue;
    for (const id of [a, b]) if (!ids.has(id) && ids.size < 25) ids.set(id, ids.size);
    if (ids.has(a) && ids.has(b) && edges.size < 110) edges.set(`${a}:${b}`, [ids.get(a), ids.get(b)]);
  }
  const neighbors = Array.from(ids.values(), () => new Set());
  for (const [a, b] of edges.values()) { neighbors[a].add(b); neighbors[b].add(a); }
  return { edges, colors: neighbors.map((links, i) => i === 0 ? start : links.size > 1 ? hub : leaf) };
}

export function filmScene(canvas, view) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d', { alpha: false });
  const { edges, colors } = network(view);
  const circle = (x, y, r, fill, stroke) => {
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
  };
  const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(x, y, w, h); };
  const text = (label, x, y, font, color = ink) => { g.font = font; g.fillStyle = color; g.fillText(label, x, y); };
  return t => {
    g.fillStyle = sheet; g.fillRect(0, 0, W, H);
    box(32, 40, 656, 156, '#f7f8f9');
    text('SOLTRACE  /  SOLANA', 56, 88, '500 22px monospace', muted);
    text('Transfer network', 54, 155, '600 48px sans-serif');
    const points = colors.map((_, i) => {
      const distance = Math.sqrt(i / Math.max(1, colors.length - 1)), angle = i * 2.39996 + (t - .5) * .42;
      return [W / 2 + Math.cos(angle) * distance * 290, 607 + Math.sin(angle) * distance * 338];
    });
    for (const [a, b] of edges.values()) {
      const [x, y] = points[a], [u, v] = points[b], progress = (t * 2 + a * .23 + b * .13) % 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.strokeStyle = '#8b97a6'; g.lineWidth = 1.5; g.stroke();
      circle(x + (u - x) * progress, y + (v - y) * progress, 3, active);
    }
    points.forEach(([x, y], i) => circle(x, y, i ? 8 : 14, colors[i], colors[i] === leaf ? '#c5ced8' : null));
    box(32, 1030, 656, 205, leaf);
    text(`${view.root.slice(0, 8)}…${view.root.slice(-8)}`, 56, 1083, '26px monospace');
    text(`${view.rows.length} transactions · ${view.remaining ? 'Partial trace' : 'Selected depth complete'}`, 56, 1125, '22px sans-serif');
    text(edges.size ? `${edges.size} observed paths shown · Illustrative layout` : 'No transfer paths in the loaded transactions', 56, 1164, '20px sans-serif', muted);
    [[start, 'Starting wallet', 56], [hub, 'Hub', 260], [leaf, 'Leaf', 375]].forEach(([color, label, x]) => {
      circle(x + 7, 1200, 6, color, color === leaf ? '#c5ced8' : null); text(label, x + 21, 1207, '18px sans-serif', muted);
    });
  };
}