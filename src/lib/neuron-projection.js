import { Euler, Vector3 } from 'three';

export const somaRadius = { source: 15, hub: 10, leaf: 6 };
const rotation = new Euler();
const vector = new Vector3();

export function projectNeuron(placed, size, camera, drift, forest) {
  const { width, height } = size;
  const portrait = Math.min(1, width / Math.max(1, height) * 1.14);
  const landscape = Math.min(1.68, width / Math.max(1, height));
  const stretchX = Math.max(.62, portrait) * Math.max(1, landscape);
  const stretchY = forest && width < height ? 1.3 : 1;
  const scaleFor = (points, axis) => [Math.min(...points.map(p => p[axis])), Math.max(...points.map(p => p[axis]))];
  function orient(yaw, pitch) {
    rotation.set(pitch, yaw, 0);
    return placed.map(point => {
      const v = vector.set(point.x * stretchX, point.y * stretchY, point.z).applyEuler(rotation);
      const perspective = 5 / Math.max(2.7, 5 - v.z);
      return { ...point, x: v.x * perspective, y: v.y * perspective, z: v.z, perspective };
    });
  }
  if (!placed.length) return new Map();
  const fit = orient(camera.yaw, camera.pitch);
  const points = drift ? orient(camera.yaw + drift, camera.pitch) : fit;
  const [l, r] = scaleFor(fit, 'x'), [t, b] = scaleFor(fit, 'y');
  const radial = placed.some(p=>p.ring===0);
  const mx=radial?0:(l+r)/2, my=radial?0:(t+b)/2;
  const sx = Math.max(1,width*.88-20)/Math.max(.65,2*Math.max(r-mx,mx-l))*camera.zoom;
  const sy = Math.max(1,height*.88-20)/Math.max(.65,2*Math.max(b-my,my-t))*camera.zoom;
  const crowd = Math.min(1, Math.max(.65, Math.sqrt(26 / points.length)));
  return new Map(points.map(p => [p.id, { ...p,
    x: width / 2 + camera.x + (p.x - mx) * sx,
    y: height / 2 + camera.y + (p.y - my) * sy,
    radius: somaRadius[p.tone] * p.perspective * crowd * Math.min(1.35, Math.pow(camera.zoom, .35)),
  }]));
}

export function filament(a, b, index, width) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [-dy / length, dx / length];
  const bend = Math.min(length * .31, width * .1) * (index % 2 ? -1 : 1);
  const cx = (a.x + b.x) / 2 + nx * bend;
  const cy = (a.y + b.y) / 2 + ny * bend;
  const point = t => ({ x: (1-t)**2*a.x + 2*(1-t)*t*cx + t*t*b.x, y: (1-t)**2*a.y + 2*(1-t)*t*cy + t*t*b.y });
  const thickness = { source: .75, hub: .6, leaf: .25 };
  const [wide, thin] = [thickness[a.tone], thickness[b.tone]];
  const off = (p, w) => `${p.x+nx*w},${p.y+ny*w}`;
  const center = { x: cx, y: cy };
  return { line: `M${a.x},${a.y}Q${cx},${cy} ${b.x},${b.y}`,
    ribbon: `M${off(a,wide)}Q${off(center,(wide+thin)/2)} ${off(b,thin)}L${off(b,-thin)}Q${off(center,-(wide+thin)/2)} ${off(a,-wide)}Z`, point };
}