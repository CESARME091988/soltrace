export function layoutKnowledge(topic, portrait) {
  const depth = topic.nodes.map(() => 0);
  for (let pass = 0; pass < depth.length; pass++) {
    for (const [from, to] of topic.edges) depth[to] = Math.max(depth[to], depth[from] + 1);
  }
  const last = Math.max(...depth);
  return depth.map((step, i) => {
    const layer = depth.map((value, index) => value === step ? index : -1).filter(index => index >= 0);
    const lane = layer.length > 1 ? (layer.indexOf(i) - (layer.length - 1) / 2) * 1.42 : Math.sin(step * 1.57 + .55) * .55;
    const along = (step - last / 2) * (portrait ? 1.5 : 2.1);
    const z = Math.sin(i * 2.37 + .7) * .55;
    return portrait ? [lane, -along, z] : [along, lane, z];
  });
}

export const ROLES = { root: 0x2f9e62, hub: 0x6d5bd0, leaf: 0xffffff, rim: 0xc5ced8, edge: 0x8b97a6, active: 0x2f6f4e };