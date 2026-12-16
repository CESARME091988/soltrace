// Where the network's evidence sits on screen.
//
// Positions are derived from the wallet address and the frame, so a node never
// moves because a page arrived, a price landed or the reader selected something.
// The subject is always the centre.
//
// Ring membership is decided by how many counterparties there are, never by how
// far around the circle they happen to fit: a small investigation therefore uses
// the whole circumference instead of filling one arc from the top, and a large one
// adds rings rather than crowding the first. The camera then fits the result into
// the space the toolbar and the legend leave free, with room for the labels.

const clamp = (low, value, high) => Math.min(high, Math.max(low, value));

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
    : 5 + Math.sqrt(Math.max(0, item.size ?? item.count ?? 1)) * 1.15;
  return Math.min(item.kind === 'cluster' ? 24 : 16, raw);
}

// How much the vertical axis is compressed, so a wide frame is used instead of
// leaving the network as a circle surrounded by empty space.
const squashOf = (width, height) => clamp(0.58, (height / Math.max(1, width)) * 1.32, 1);

// A ring's capacity is a count, so the composition does not depend on the frame.
// Up to twelve counterparties is one balanced circle; beyond that, rings are added.
const RING_CAPACITY = [12, 20, 28, 36, 44, 52, 60, 68, 76, 84, 92, 100];
const capacityOf = ring => RING_CAPACITY[Math.min(ring, RING_CAPACITY.length - 1)];

// The angle a wallet's ring starts at: one wallet sits to the right of the
// subject, a pair faces each other across it, three or more spread evenly around
// the full circle. Later rings are offset so nodes do not line up radially.
const startAngle = (count, ring) => {
  if (count === 1) return 0;
  if (count === 2) return 0;
  return -Math.PI / 2 + Math.PI / count + (ring - 1) * 0.42;
};

// Two wallets that overlap are pushed apart, deterministically and only as far as
// needed, so a cluster mark and a promoted wallet never hide each other.
function separate(points) {
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        const a = points[i];
        const b = points[j];
        const gap = a.r + b.r + 10;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= gap) continue;
        const push = (gap - distance) / 2;
        const ux = distance > 0.001 ? dx / distance : 1;
        const uy = distance > 0.001 ? dy / distance : 0;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    }
  }
}

export function layoutNetwork({ nodes = [], clusters = [], pinned = [], width = 900, height = 600, subjectRadius = 54 } = {}) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const cx = w / 2;
  const cy = h / 2;
  const squash = squashOf(w, h);
  const unit = Math.min(w, h);
  const positions = new Map([['subject', { x: cx, y: cy, r: subjectRadius, ring: 0 }]]);
  const items = [
    ...clusters.map(cluster => ({ ...cluster, kind: 'cluster' })),
    ...nodes.map(node => ({ ...node, kind: 'node' })),
  ].sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || String(a.id).localeCompare(String(b.id), 'en'));
  // The network is laid out from the counterparties and groups alone. A wallet
  // promoted out of a group joins the placed items afterwards, so promoting one
  // never moves a node the reader was already looking at.
  const settled = items.length;
  items.push(...pinned.map(node => ({ ...node, kind: 'node', promoted: true })));
  const promoted = items.slice(settled);

  // Rings, filled by capacity. Only the settled counterparties and groups take
  // part, so the ring a wallet sits in never changes because one was promoted.
  const settledItems = items.slice(0, settled);
  const rings = [];
  for (let start = 0, ring = 0; start < settled; ring += 1) {
    const cap = capacityOf(ring);
    rings.push({ ring: ring + 1, members: settledItems.slice(start, start + cap) });
    start += cap;
  }

  const base = Math.max(unit * 0.3, subjectRadius + 74);
  const points = [];
  for (const { ring, members } of rings) {
    const count = members.length;
    // The radius grows with the ring so the spacing between neighbours stays
    // roughly constant however many wallets there are.
    const radius = base * (1 + (ring - 1) * 0.72);
    const step = (Math.PI * 2) / count;
    const offset = startAngle(count, ring);
    members.forEach((item, index) => {
      const wobble = (hash(String(item.id)) - 0.5) * 0.024;
      const angle = offset + index * step + wobble;
      points.push({
        id: item.id,
        angle,
        ring,
        r: nodeRadius(item),
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius * squash,
      });
    });
  }

  separate(points);
  for (const point of points) positions.set(point.id, { x: point.x, y: point.y, r: point.r, ring: point.ring });

  // A promoted wallet is placed just beyond the last ring, and only it moves when
  // it would cover something already on screen.
  if (promoted.length) {
    const ring = rings.length + 1;
    const radius = base * (1 + (ring - 1) * 0.72);
    const step = (Math.PI * 2) / promoted.length;
    const offset = startAngle(promoted.length, ring);
    promoted.forEach((item, index) => {
      const point = {
        id: item.id,
        r: nodeRadius(item),
        x: cx + Math.cos(offset + index * step) * radius,
        y: cy + Math.sin(offset + index * step) * radius * squash,
      };
      for (let pass = 0; pass < 3; pass += 1) {
        for (const other of positions.values()) {
          const gap = point.r + other.r + 10;
          const dx = point.x - other.x;
          const dy = point.y - other.y;
          const distance = Math.hypot(dx, dy);
          if (distance >= gap) continue;
          const push = gap - distance;
          const ux = distance > 0.001 ? dx / distance : 1;
          const uy = distance > 0.001 ? dy / distance : 0;
          point.x += ux * push;
          point.y += uy * push;
        }
      }
      positions.set(point.id, { x: point.x, y: point.y, r: point.r, ring });
    });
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
  return {
    positions,
    rings: rings.length,
    bounds: { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY },
    center: { x: cx, y: cy },
    squash,
  };
}

// The room a label needs beside its node. Included in the fitted camera so a name
// is never cut off by the edge of the frame.
export const LABEL_ROOM = 92;

// The part of the frame the controls leave free: the toolbar at the top and the
// legend at the bottom are permanent, so the evidence is fitted inside them.
export function availBox(width, height, { insets = null, margin = 40 } = {}) {
  const left = insets?.left ?? 0;
  const right = insets?.right ?? 0;
  const top = insets?.top ?? 0;
  const bottom = insets?.bottom ?? 0;
  return {
    x: left + margin,
    y: top + margin,
    w: Math.max(40, width - left - right - margin * 2),
    h: Math.max(40, height - top - bottom - margin * 2),
  };
}

// A camera that contains the whole network, its labels included, inside the space
// the controls leave. Used for fit and for the first frame.
export function fitCamera(layout, { width, height, margin = 40, insets = null, minZoom = 0.22, maxZoom = 2.2, labelRoom = LABEL_ROOM } = {}) {
  const bounds = layout?.bounds;
  if (!bounds || !width || !height) return { x: 0, y: 0, zoom: 1 };
  const box = availBox(width, height, { insets, margin });
  const framedWidth = Math.max(1, bounds.width + labelRoom);
  const framedHeight = Math.max(1, bounds.height);
  const zoom = clamp(minZoom, Math.min(box.w / framedWidth, box.h / framedHeight), maxZoom);
  // The framed box is the evidence plus the room its labels need, so the network
  // sits in the middle of what the controls leave rather than of the raw canvas.
  const framedX = (bounds.minX + bounds.maxX) / 2 + labelRoom / 2;
  const framedY = (bounds.minY + bounds.maxY) / 2;
  return {
    x: (box.x + box.w / 2 - width / 2) / zoom - (framedX - width / 2),
    y: (box.y + box.h / 2 - height / 2) / zoom - (framedY - height / 2),
    zoom,
  };
}

export function pointInView(point, camera, width, height) {
  const x = width / 2 + (point.x - width / 2 + camera.x) * camera.zoom;
  const y = height / 2 + (point.y - height / 2 + camera.y) * camera.zoom;
  return { x, y, r: point.r * camera.zoom };
}

// The pan that puts a wallet at the centre of the usable frame, so focusing a node
// and then hit testing agree on where it ended up.
export function centerOn(point, width, height, { zoom = 1, fit = null, insets = null } = {}) {
  const box = availBox(width, height, { insets, margin: 0 });
  const fitX = fit?.x ?? 0;
  const fitY = fit?.y ?? 0;
  return {
    x: (box.x + box.w / 2 - width / 2) - zoom * (point.x - width / 2 + fitX),
    y: (box.y + box.h / 2 - height / 2) - zoom * (point.y - height / 2 + fitY),
  };
}

// Two-finger zoom: the content under the pinch midpoint stays under it while the
// scale changes, so a pinch never throws the network out of view.
export function pinchPan(pan, factor, point, width, height) {
  const f = clamp(0.2, factor, 5);
  return {
    x: (1 - f) * (point.x - width / 2) + f * pan.x,
    y: (1 - f) * (point.y - height / 2) + f * pan.y,
  };
}

// Pointer hit testing in the canvas's own coordinates. The same layout, camera and
// frame size that draw the network answer the click, so a resize, a pan, a zoom or
// fullscreen cannot leave the two disagreeing.
export function pickNode(positions, camera, width, height, x, y, { skip = ['subject'] } = {}) {
  let best = null;
  for (const [id, point] of positions ?? []) {
    if (skip.includes(id)) continue;
    const at = pointInView(point, camera, width, height);
    const distance = Math.hypot(at.x - x, at.y - y);
    const reach = Math.max(10, at.r + 6);
    if (distance <= reach && (!best || distance < best.distance)) best = { id, distance };
  }
  return best;
}