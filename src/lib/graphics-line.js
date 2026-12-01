import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

export function sheetLine(points) {
  const geometry = new LineGeometry().setPositions(points.flatMap(p => [p.x, p.y, p.z]));
  return new Line2(geometry, new LineMaterial({ color: 0x8b97a6, linewidth: 1.5 }));
}