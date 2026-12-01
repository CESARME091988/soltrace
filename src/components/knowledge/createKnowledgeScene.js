import * as T from 'three';
import { sheetLine } from '@/lib/graphics-line';

export function createKnowledgeScene(host, topic) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0xe7ebf0, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.prepend(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38, 1, 0.1, 150);
  const group = new T.Group(); scene.add(group);
  scene.add(new T.HemisphereLight(0xe3f5ff, 0x182030, 2.7));
  const light = new T.DirectionalLight(0xffffff, 3); light.position.set(4, 6, 8); scene.add(light);
  const degree = topic.nodes.map((_, i) => topic.edges.filter(pair => pair.includes(i)).length);
  const positions = topic.nodes.map((_, i) => new T.Vector3((i - (topic.nodes.length - 1) / 2) * 2.05, [0.2, 1.15, -0.5, 1, -0.9, 0.1][i], [0.5, -1, 0.75, -0.85, 0.75, -0.6][i]));
  const solids = positions.map((point, i) => {
    const color = i === 0 ? 0x2f9e62 : degree[i] > 1 ? 0x6d5bd0 : 0xffffff;
    const geometry = new T.IcosahedronGeometry(0.47, i % 2);
    const solid = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, metalness: 0, roughness: 0.85, flatShading: true }));
    const ring = new T.Mesh(new T.TorusGeometry(0.67, 0.018, 8, 52), new T.MeshBasicMaterial({ color }));
    solid.position.copy(point); ring.position.copy(point); ring.rotation.x = Math.PI / 3;
    group.add(solid, ring); return solid;
  });
  const signals = topic.edges.map(([from, to]) => {
    const a = positions[from], b = positions[to], delta = b.clone().sub(a);
    const arrow = new T.ArrowHelper(delta.clone().normalize(), a.clone().addScaledVector(delta, 0.19), delta.length() * 0.6, 0x8b97a6, 0.21, 0.15);
    const pulse = new T.Mesh(new T.SphereGeometry(0.085, 12, 8), new T.MeshBasicMaterial({ color: 0x2f6f4e }));
    arrow.line.visible = false;
    const shaft = sheetLine([arrow.position, arrow.position.clone().addScaledVector(delta.clone().normalize(), delta.length() * .6 - .2)]);
    group.add(shaft, arrow, pulse); return { a, b, pulse };
  });
  const projection = new T.Vector3();
  return { renderer, scene, camera, group, positions, solids, signals, projection,
    dispose() {
      scene.traverse(object => { object.geometry?.dispose(); object.material?.dispose(); });
      renderer.dispose(); renderer.domElement.remove();
    },
  };
}