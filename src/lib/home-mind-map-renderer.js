import * as THREE from 'three';
import { nodes, edges } from '@/lib/home-mind-map';

export function mountMindMap(host) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  const mint = new THREE.Color(getComputedStyle(host).color);
  const lavender = mint.clone().offsetHSL(0.37, -0.12, -0.07);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 50);
  camera.position.set(0, 0.22, 8.6);
  camera.lookAt(0, 0.22, 0);
  const brain = new THREE.Group();
  scene.add(brain);
  const points = nodes.map(({ x, y, z }) => new THREE.Vector3(x, y, z));
  const dot = new THREE.SphereGeometry(1, 10, 8);
  const materials = [mint, mint.clone().lerp(lavender, 0.18), lavender, mint.clone().lerp(lavender, 0.55)].map(color => new THREE.MeshBasicMaterial({ color }));
  const line = new THREE.LineBasicMaterial({ color: mint, transparent: true, opacity: 0.27 });
  const cross = new THREE.LineBasicMaterial({ color: lavender, transparent: true, opacity: 0.16 });
  const spark = new THREE.MeshBasicMaterial({ color: mint.clone().lerp(new THREE.Color(0xffffff), 0.48) });
  const pulses = [];
  const curves = [];
  nodes.forEach(({ hop }, i) => {
    const mesh = new THREE.Mesh(dot, materials[hop]);
    mesh.position.copy(points[i]);
    mesh.scale.setScalar([0.12, 0.074, 0.045, 0.023][hop]);
    brain.add(mesh);
  });
  const halo = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: mint, transparent: true, opacity: 0.18 }));
  halo.position.copy(points[0]);
  brain.add(halo);
  edges.forEach(([from, to]) => {
    const a = points[from], b = points[to], hop = nodes[to].hop;
    const control = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0.13, Math.cos(to) * 0.22));
    const curve = new THREE.QuadraticBezierCurve3(a, control, b);
    const path = new THREE.BufferGeometry().setFromPoints(curve.getPoints(12));
    curves.push(path);
    const sameHop = hop === nodes[from].hop;
    brain.add(new THREE.Line(path, sameHop ? cross : line));
    if (sameHop) return;
    const mesh = new THREE.Mesh(dot, spark);
    mesh.scale.setScalar(hop === 3 ? 0.025 : 0.044);
    brain.add(mesh);
    pulses.push({ mesh, curve, start: (hop - 1) * 0.78 + (to % 5) * 0.08 });
  });

  function draw(time) {
    brain.rotation.y = Math.sin(time * 0.56) * 0.47;
    brain.rotation.x = -0.07 + Math.sin(time * 0.39) * 0.11;
    const phase = time % 4.2;
    halo.scale.setScalar(0.159 + 0.055 * Math.exp(-phase * 2));
    for (const { mesh, curve, start } of pulses) {
      const t = (phase - start) / 0.84;
      mesh.visible = t >= 0 && t <= 1;
      if (mesh.visible) curve.getPoint(t, mesh.position);
    }
    renderer.render(scene, camera);
  }
  const resize = new ResizeObserver(([{ contentRect: { width, height } }]) => {
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.position.z = Math.max(7.05, 8.2 / camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.setSize(width, height, false);
    draw(lastTime);
  });
  let lastTime = 0;
  renderer.domElement.className = 'absolute inset-0 size-full';
  host.append(renderer.domElement);
  resize.observe(host);
  return {
    canvas: renderer.domElement,
    draw(time) { lastTime = time; draw(time); },
    dispose() {
      resize.disconnect();
      renderer.domElement.remove();
      renderer.dispose();
      renderer.forceContextLoss();
      dot.dispose();
      curves.forEach(path => path.dispose());
      [...materials, halo.material, line, cross, spark].forEach(material => material.dispose());
    },
  };
}