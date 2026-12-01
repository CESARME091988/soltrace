import * as T from 'three';
import { knowledgeNode, knowledgeLink } from '@/components/knowledge/knowledge-objects';
import { layoutKnowledge, ROLES } from '@/components/knowledge/knowledge-layout';

export function createKnowledgeScene(host, topic) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0xe7ebf0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.prepend(renderer.domElement);
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 60), group = new T.Group();
  camera.position.z = 13;
  scene.add(group, new T.HemisphereLight(0xffffff, 0x8a98ac, 2.1));
  const key = new T.DirectionalLight(0xffffff, 2.6); key.position.set(-4, 6, 7); scene.add(key);
  const rim = new T.DirectionalLight(0xb6c4e0, 1.2); rim.position.set(3, -2, -5); scene.add(rim);
  const nodes = topic.nodes.map((_, i) => knowledgeNode(i === 0 ? ROLES.root : topic.edges.some(([from]) => from === i) ? ROLES.hub : ROLES.leaf));
  const links = topic.edges.map(([from, to]) => knowledgeLink(from, to));
  for (const node of nodes) group.add(node.group);
  for (const { line, arrow, pulse } of links) group.add(line, arrow, pulse);
  const projection = new T.Vector3();
  let portrait;
  return { renderer, camera, group, nodes, projection,
    fit(width, height) {
      const aspect = width / height, nextPortrait = aspect < 1.05;
      if (portrait !== nextPortrait) {
        portrait = nextPortrait;
        layoutKnowledge(topic, portrait).forEach((point, i) => nodes[i].group.position.set(...point));
        for (const link of links) link.layout(nodes[link.from].group.position, nodes[link.to].group.position);
      }
      const halfX = Math.max(...nodes.map(node => Math.abs(node.group.position.x))) + .98;
      const halfY = Math.max(...nodes.map(node => Math.abs(node.group.position.y))) + .95;
      const fit = Math.max(halfY, halfX / aspect);
      camera.left = -fit * aspect; camera.right = fit * aspect; camera.top = fit; camera.bottom = -fit;
      camera.updateProjectionMatrix(); renderer.setSize(width, height, false);
    },
    draw(time, selected) {
      nodes.forEach(({ group: node, core, wire, orbit }, i) => {
        core.rotation.set(time * .00024 + i * .71, time * .00034 + i * .33, 0);
        wire.rotation.copy(core.rotation); orbit.rotation.z = i + time * .00043;
        node.scale.setScalar(i === selected ? 1.17 : 1);
      });
      links.forEach(({ line, arrow, pulse, curve, from, to }, i) => {
        const color = from === selected || to === selected ? ROLES.active : ROLES.edge;
        line.material.color.setHex(color); arrow.material.color.setHex(color);
        curve.getPoint((time / 1550 + i * .27 + .12) % 1, pulse.position);
      });
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse(object => { object.geometry?.dispose(); object.material?.dispose(); });
      renderer.dispose(); renderer.domElement.remove();
    },
  };
}