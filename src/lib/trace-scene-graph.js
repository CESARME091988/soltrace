// Keep the live summary readable and render only edges from loaded transfers.
export function traceSceneGraph(view) {
  const ids = new Map([[view.root, 0]]), edges = new Map();
  for (const { transfers } of view.rows) {
    for (const { a, b } of transfers) {
      if (!a || !b || a === b) continue;
      const needed = Number(!ids.has(a)) + Number(!ids.has(b));
      if (ids.size + needed > 25) continue;
      for (const id of [a,b]) if (!ids.has(id)) ids.set(id, ids.size);
      edges.set(`${a}:${b}`, [ids.get(a), ids.get(b)]);
      if (edges.size >= 80) break;
    }
    if (edges.size >= 80) break;
  }
  const neighbors = Array.from(ids.values(), () => new Set());
  for (const [a,b] of edges.values()) { neighbors[a].add(b); neighbors[b].add(a); }
  const nodes = neighbors.map((links,i) => {
    const angle = i * 2.39996, radius = Math.sqrt(i / Math.max(1, ids.size - 1));
    return { x: Math.cos(angle)*radius*2.1, y: Math.sin(angle)*radius*1.25, z: Math.sin(i*1.63)*.55, hop: i === 0 ? 0 : links.size > 1 ? 1 : 3 };
  });
  return { nodes, edges: [...edges.values()], animateAll: true, emphasize: true };
}