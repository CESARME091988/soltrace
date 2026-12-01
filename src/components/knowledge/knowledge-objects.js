import * as T from 'three';
import { sheetLine } from '@/lib/graphics-line';
import { ROLES } from '@/components/knowledge/knowledge-layout';

export function knowledgeNode(color) {
  const group = new T.Group(), orbit = new T.Group();
  const core = new T.Mesh(new T.IcosahedronGeometry(.36, 2), new T.MeshStandardMaterial({ color, roughness: .31, metalness: .16 }));
  const lattice = new T.IcosahedronGeometry(.372, 1);
  const wire = new T.LineSegments(new T.WireframeGeometry(lattice), new T.LineBasicMaterial({ color: color === ROLES.leaf ? 0x66768a : color, transparent: true, opacity: .32 }));
  lattice.dispose();
  const track = new T.Mesh(new T.TorusGeometry(.54, .012, 8, 64), new T.MeshBasicMaterial({ color: ROLES.rim }));
  const arc = new T.Mesh(new T.TorusGeometry(.54, .023, 8, 32, Math.PI * .61), new T.MeshBasicMaterial({ color: color === ROLES.leaf ? ROLES.edge : color }));
  const satellite = new T.Mesh(new T.SphereGeometry(.045, 12, 8), new T.MeshBasicMaterial({ color: color === ROLES.leaf ? ROLES.edge : color }));
  satellite.position.x = .54;
  orbit.rotation.set(.82, .43, 0);
  orbit.add(track, arc, satellite);
  group.add(core, wire, orbit);
  return { group, core, wire, orbit };
}

export function knowledgeLink(from, to) {
  const curve = new T.QuadraticBezierCurve3(new T.Vector3(), new T.Vector3(), new T.Vector3());
  const line = sheetLine([new T.Vector3(), new T.Vector3(1, 0, 0)]);
  const arrow = new T.Mesh(new T.ConeGeometry(.062, .17, 12), new T.MeshBasicMaterial({ color: ROLES.edge }));
  const pulse = new T.Mesh(new T.SphereGeometry(.06, 12, 8), new T.MeshBasicMaterial({ color: ROLES.active }));
  const head = new T.Vector3(), tangent = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  return { line, arrow, pulse, curve, from, to, layout(a, b) {
    curve.v0.copy(a).lerp(b, .20); curve.v2.copy(a).lerp(b, .80);
    curve.v1.copy(a).lerp(b, .5); curve.v1.z += .5;
    line.geometry.dispose(); line.geometry.setPositions(curve.getPoints(24).flatMap(p => [p.x, p.y, p.z]));
    arrow.position.copy(curve.getPoint(.91, head)); arrow.quaternion.setFromUnitVectors(up, curve.getTangent(.91, tangent));
  } };
}