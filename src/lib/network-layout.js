// Where the network's evidence sits on screen.
//
// Positions are derived from the wallet address, so a node never moves because a
// page arrived, a price landed or the reader selected something. The subject is
// always the centre. Nodes are placed on rings whose radius grows with the number
// of items, and the camera fits the result, so a small investigation fills the
// frame instead of sitting in a corner.

const hash = text => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
};

export function nodeRadius(item) {
  const raw = item.kind === 'cluster'
    ? 9 + Math.log2((item.count ?? 1) + 1) * 2.2
    : 4.5 + Math.sqrt(Math.max(0, item.size ?? item.count ?? 1)) * 1.15;
  return Math.min(item.kind === 'cluster' ? 24 : 16, raw);
}

// Rings are filled by angular capacity: a node takes the arc its own diameter
// needs, and a new ring starts when the current one is full. Deterministic, so a
// re-render, a resize or a new page never reshuffles the network.
export function layoutNetwork({ nodes = [], clusters = [], width = 900, height = 600, subjectRadius = 46 } = {}) {
  const cx = width / 2;
  const cy = height / 2;
  const positions = new Map([[ 'subject', { x: cx, y: cy, r: subjectRadius, ring: 0 } ]]);
  const items = [
    ...clusters.map(cluster => ({ ...cluster, kind: 'cluster' })),
    ...nodes.map(node => ({ ...node, kind: 'node' })),
  ].sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || String(a.id).localeCompare(String(b.id), 'en'));

  const minDim = Math.min(width, height);
  let radius = Math.max(minDim * 0.26, subjectRadius + 64);
  let angle = -Math.PI / 2;
  let ring = 1;
  const limit = -Math.PI / 2 + Math.PI * 2;

  for (const item of items) {
    const r = nodeRadius(item);
    const step = (r * 2 + 18) / radius;
    if (angle + step > limit) {
      ring += 1;
      radius = radius * 1.28 + 24;
      angle = -Math.PI / 2 + ring * 0.4;
    }
    angle += step / 2;
    const wobble = (hash(String(item.id)) - 0.5) * 0.05;
    positions.set(item.id, {
      x: cx + Math.cos(angle + wobble) * radius,
      y: cy + Math.sin(angle + wobble) * radius * 0.84,
      r,
      ring,
    });
    angle += step / 2 + 0.015;
  }

  let minX = cx - subjectRadius;
  let maxX = cx + subjectRadius;
  let minY = cy - subjectRadius;
  let maxY = cy + subjectRadius;
  for (const point of positions.values()) {
    minX = Math.min(minX, point.x - point.r);
    maxX = Math.max(maxX, point.x + point.r);
    minY = Math.min(minY, point.y - point.r);
    maxY = Math.max(maxY, point.y + point.r);
  }
  return { positions, rings: ring, bounds: { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY }, center: { x: cx, y: cy } };
}

// A camera that contains the whole network with a margin, never below a legible
// scale. Used for fit and for the first frame.
export function fitCamera(layout, { width, height, margin = 40, minZoom = 0.35 } = {}) {
  const bounds = layout?.bounds;
  if (!bounds || !width || !height) return { x: 0, y: 0, zoom: 1 };
  const zoom = Math.max(minZoom, Math.min(2.2, Math.min((width - margin * 2) / bounds.width, (height - margin * 2) / bounds.height)));
  return { x: 0, y: 0, zoom };
}

export function pointInView(point, camera, width, height) {
  const x = width / 2 + (point.x - width / 2 + camera.x) * camera.zoom;
  const y = height / 2 + (point.y - height / 2 + camera.y) * camera.zoom;
  return { x, y, r: point.r * camera.zoom };
}