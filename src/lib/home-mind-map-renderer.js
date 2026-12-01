import * as THREE from 'three';
import { sheetLine } from '@/lib/graphics-line';
import { observeFrameSize } from '@/lib/observe-frame-size';

export function mountMindMap(host, { nodes, edges, animateAll, emphasize }) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0xe7ebf0, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 50);
  camera.position.set(0, 0, 8.6);
  const brain = new THREE.Group();
  scene.add(brain);
  const points = nodes.map(({ x, y, z }) => new THREE.Vector3(x, y, z));
  const dot = new THREE.SphereGeometry(1, 10, 8);
  const materials = [0x2f9e62, 0x6d5bd0, 0x6d5bd0, 0xffffff].map(color => new THREE.MeshBasicMaterial({ color }));
  const rim = new THREE.MeshBasicMaterial({ color: 0xc5ced8, side: THREE.BackSide });
  const leaves = [];
  const radii = emphasize ? [.175, .13, .09, .075] : [.13, .08, .047, .029];
  const spark = new THREE.MeshBasicMaterial({ color: 0x2f6f4e });
  const pulses = [];
  const curves = [];
  nodes.forEach(({ hop }, i) => {
    const mesh = new THREE.Mesh(dot, materials[hop]);
    mesh.position.copy(points[i]);
    mesh.scale.setScalar(radii[hop]);
    brain.add(mesh);
    if (hop === 3) {
      const border = new THREE.Mesh(dot, rim);
      border.position.copy(points[i]);
      brain.add(border); leaves.push(border);
    }
  });
  edges.forEach(([from, to]) => {
    const a = points[from], b = points[to], hop = nodes[to].hop;
    const control = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.13, Math.cos(to) * 0.22));
    const curve = new THREE.QuadraticBezierCurve3(a, control, b);
    const line = sheetLine(curve.getPoints(12));
    curves.push(line); brain.add(line);
    const sameHop = hop === nodes[from].hop;
    if (sameHop && !animateAll) return;
    const mesh = new THREE.Mesh(dot, spark);
    mesh.scale.setScalar(hop === 3 ? 0.025 : 0.044);
    brain.add(mesh);
    pulses.push({ mesh, curve, start: animateAll ? ((from * .23 + to * .37) % 2.4) + .2 : (hop - 1) * .78 + (to % 5) * .08 });
  });

  function draw(time) {
    brain.rotation.y = Math.sin(time * 0.56) * 0.47;
    brain.rotation.x = -0.07 + Math.sin(time * 0.39) * 0.11;
    const phase = time % 4.2;

    for (const { mesh, curve, start } of pulses) {
      const t = (phase - start) / 0.84;
      mesh.visible = t >= 0 && t <= 1;
      if (mesh.visible) curve.getPoint(t, mesh.position);
    }
    renderer.render(scene, camera);
  }
  let lastTime = 0;
  renderer.domElement.className = 'absolute inset-0 size-full';
  host.append(renderer.domElement);
  const stopResize = observeFrameSize(host, ({ width, height }) => {
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.position.z = Math.max(6.8, 8.9 / camera.aspect);
    camera.updateProjectionMatrix();
    const pixel = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360) / height;
    leaves.forEach(border => border.scale.setScalar(radii[3] + pixel));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.setSize(width, height, false);
    draw(lastTime);
  });
  return {
    canvas: renderer.domElement,
    draw(time) { lastTime = time; draw(time); },
    dispose() {
      stopResize();
      renderer.domElement.remove();
      renderer.dispose();
      renderer.forceContextLoss();
      dot.dispose();
      curves.forEach(line => { line.geometry.dispose(); line.material.dispose(); });
      [...materials, rim, spark].forEach(material => material.dispose());
    },
  };
}