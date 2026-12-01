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
  const nodes = [...ids.keys()].map(address => ({ label: `${address.slice(0, 4)}…${address.slice(-4)}` }));
  return { nodes, edges: [...edges.values()] };
}