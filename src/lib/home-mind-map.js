const nodes = [{ x: 0, y: -1.02, z: 0.3, hop: 0 }];
const edges = [];

function add(x, y, z, hop, parent) {
  const id = nodes.push({ x, y, z, hop }) - 1;
  edges.push([parent, id]);
  return id;
}

for (const side of [-1, 1]) {
  const hub = add(side * 0.46, -0.53, -0.18, 1, 0);
  const branches = [];
  for (let i = 0; i < 7; i++) {
    const a = -1.33 + i * 0.45;
    const x = 0.36 + 1.02 * Math.cos(a);
    const y = 0.22 + 0.78 * Math.sin(a);
    const z = 0.47 * Math.sin(i * 2.2 + side);
    const branch = add(side * x, y, z, 2, hub);
    branches.push(branch);
    for (let j = 0; j < 4; j++) {
      const s = a + (j - 1.5) * 0.13;
      const stretch = 0.86 + 0.14 * Math.cos(i * 1.7 + j * 2.4);
      add(side * (0.31 + 1.93 * stretch * Math.cos(s)), 0.31 + 1.34 * stretch * Math.sin(s), 0.9 * Math.sin(i * 1.64 + j * 1.9 + side), 3, branch);
    }
    if (i > 0) edges.push([branches[i - 1], branch]);
  }
}

edges.push([4, 8], [14, 19], [41, 47], [54, 60]);
export { nodes, edges };