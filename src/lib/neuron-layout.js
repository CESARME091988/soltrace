const TAU = Math.PI * 2;
const GOLDEN = 2.399963;

// The spanning forest positions the graph and highlights paths. Only supplied edges are drawn.
export function layoutNeuron(nodes, edges, rootId, groups) {
  const byId = new Map(nodes.map(node => [node.id, node]));
  const links = new Map(nodes.map(node => [node.id, new Map()]));
  for (const edge of edges) {
    links.get(edge.source)?.set(edge.target, edge.id);
    links.get(edge.target)?.set(edge.source, edge.id);
  }
  const placed = [], parents = new Map(), roots = [];
  const remaining = new Set(byId.keys());
  function walk(root, allowed = remaining) {
    const tree = [{ id: root, depth: 0, children: [] }];
    remaining.delete(root);
    for (const item of tree) for (const [id, edge] of links.get(item.id) || []) {
      if (!allowed.has(id) || !remaining.delete(id)) continue;
      const child = { id, depth: item.depth + 1, children: [] };
      item.children.push(child); tree.push(child);
      parents.set(id, { id: item.id, edge });
    }
    return tree;
  }
  const forests = groups?.length ? groups.map(ids => {
    const allowed = new Set(ids);
    return [ids[0], ...ids.slice(1)].filter(id => byId.has(id)).reduce((trees, id) => {
      if (remaining.has(id)) trees.push(walk(id, allowed));
      return trees;
    }, []);
  }) : [];
  if (!forests.length && remaining.size) {
    const root = byId.has(rootId) ? rootId : nodes[0].id;
    forests.push([walk(root)]);
    for (const node of nodes) if (remaining.has(node.id)) forests.push([walk(node.id)]);
  }
  const primarySize = forests[0]?.[0]?.length || 1;
  for (const [cluster, trees] of forests.entries()) {
    if (!trees.length) continue;
    const radius = trees[0].length === 1 ? .16 : Math.min(1, .47 + .15 * Math.sqrt(trees[0].length));
    const satellite = cluster === 0 ? 0 : groups ? 2.1 : primarySize === 1 ? .55 + .26 * Math.sqrt(cluster) : 1.25 + .31 * Math.sqrt(cluster);
    const bearing = groups ? -Math.PI / 2 + cluster * TAU / 3 : cluster * GOLDEN;
    const cx = groups ? Math.cos(bearing) * 1.38 : Math.cos(bearing) * satellite;
    const cy = groups ? Math.sin(bearing) * 1.05 : Math.sin(bearing) * satellite;
    for (const [index, tree] of trees.entries()) {
      const root = tree[0], maxDepth = tree.at(-1).depth || 1;
      if (!index) roots.push(root.id);
      for (let i = tree.length - 1; i >= 0; i--) tree[i].weight = Math.max(1, tree[i].children.reduce((sum, node) => sum + node.weight, 0));
      Object.assign(root, { start: -1.95, span: TAU });
      for (const [i, item] of tree.entries()) {
        const { start, span, depth, children, id } = item;
        const width = Math.min(span, Math.PI * 1.1);
        const phase = start + span / 2 + (children.length === 1 ? (depth % 2 ? -.39 : .28) : Math.sin(i * 1.71) * Math.min(.18, span * .18));
        const angle = !depth ? 0 : span > 5.8 ? -1.16 + (depth - 1) * 1.6 : phase;
        const ring = depth ? (.24 + .76 * Math.pow(depth / maxDepth, .83)) * radius : 0;
        const loose = index ? .29 + index * .16 : 0;
        placed.push({ id, x: cx + Math.cos(angle) * ring + loose, y: cy + Math.sin(angle) * ring + loose * .52,
          z: depth ? Math.sin(i * 1.63 + depth * .4) * .29 : 0,
          tone: !depth && !index && (groups || !cluster) ? 'source' : (links.get(id)?.size || 0) > 1 || (!depth && !index && tree.length > 1) ? 'hub' : 'leaf' });
        let cursor = depth && span < 5.8 ? start + (span - width) / 2 : start;
        const arc = depth && span < 5.8 ? width : span;
        for (const child of children) {
          const step = arc * child.weight / item.weight;
          // Single-child chains turn in space rather than stacking vertically.
          const offset = children.length === 1 && span < 5.8 ? (depth % 2 ? -.27 : .27) : 0;
          Object.assign(child, { start: cursor + offset, span: step }); cursor += step;
        }
      }
    }
  }
  for (const p of placed) {
    const data=byId.get(p.id).data;
    if(data?.xyz) [p.x,p.y,p.z]=data.xyz;
    if(data?.layer!=null) p.tone=data.hub?'hub':'leaf';
    p.ring=data?.ring;
  }
  const points = new Map(placed.map(point => [point.id, point]));
  return { placed, points, parents, roots, edges: edges.filter(e => points.has(e.source) && points.has(e.target)) };
}

export function neuronBranch(model, nodeId, edgeId) {
  const active = new Set(edgeId == null ? [] : [edgeId]);
  const picked = model.edges.find(edge => edge.id === edgeId);
  for (let id of [nodeId, picked?.source, picked?.target]) {
    while (id != null && model.parents.has(id)) {
      const parent = model.parents.get(id); active.add(parent.edge); id = parent.id;
    }
  }
  return active;
}