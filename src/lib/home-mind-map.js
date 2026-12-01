const nodes = [{ x: 0, y: 0, z: .25, hop: 0 }];
const edges = [];

function add(node, from) {
  const index = nodes.push(node) - 1;
  edges.push([from, index]);
  return index;
}

function point(angle, radius, z, hop) {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * .68, z, hop };
}

for (let branch = 0; branch < 6; branch++) {
  const angle = branch * Math.PI / 3 + .22;
  const hub = add(point(angle, .72 + (branch % 2) * .16, Math.cos(branch) * .37, 1), 0);
  for (let arm = 0; arm < 2; arm++) {
    const bearing = angle + (arm - .5) * .34;
    const junction = add(point(bearing, 1.36, Math.sin(branch + arm * 2) * .56, 2), hub);
    for (let tip = 0; tip < 3; tip++) {
      add(point(bearing + (tip - 1) * .13, 1.78 + .39 * Math.cos(branch * 1.7 + tip), Math.cos(branch + arm + tip * 1.3) * .8, 3), junction);
    }
  }
}
export { nodes, edges };