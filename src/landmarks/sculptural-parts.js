import * as THREE from 'three';
import { PI, extrude, gridMesh, part, prism } from '../lmc-kit.js';

const up = new THREE.Vector3(0, 1, 0), direction = new THREE.Vector3(), rotation = new THREE.Quaternion();

/** A tapered limb from a to b, preserving the axis and normals of the statue toolkit. */
export function limb(M, a, b, ra, rb, c, seg = 5, key = 'mnStone') {
  direction.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const length = direction.length();
  if (length < 1e-4) return;
  const geometry = new THREE.CylinderGeometry(rb, ra, length, seg, 1, false);
  geometry.translate(0, length / 2, 0);
  geometry.applyQuaternion(rotation.setFromUnitVectors(up, direction.multiplyScalar(1 / length)));
  geometry.translate(...a);
  part(key, geometry, { M, c, noao: true });
  geometry.dispose();
}

/** A faceted ellipsoid. Recompute the normals after the authored scale and rotation. */
export function blob(M, p, r, c, det = 0, rx = 0, rz = 0, key = 'mnStone') {
  const geometry = new THREE.IcosahedronGeometry(1, det);
  geometry.scale(...r);
  geometry.rotateZ(rz);
  geometry.rotateX(rx);
  geometry.computeVertexNormals();
  part(key, geometry, { M, p, c, noao: true });
  geometry.dispose();
}

/** A tapered rectangular section with the old cap and side triangulation. */
export function taper(M, x, z, y0, y1, a0, b0, a1, b1, c, key = 'mnStone') {
  const geometry = new THREE.CylinderGeometry(Math.SQRT2, Math.SQRT2, 1, 4, 1);
  geometry.rotateY(PI / 4);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const top = p.getY(i) > 0;
    p.setXYZ(i, x + p.getX(i) * (top ? a1 : a0), top ? y1 : y0, z + p.getZ(i) * (top ? b1 : b0));
  }
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  part(key, flat, { M, c, noao: true });
  flat.dispose();
  geometry.dispose();
}

export function monumentBlock(M, points, base, top, c, key = 'mnStone') {
  prism(key, points, base, top, { M, c, noao: true });
}

function polygonShape(points, close = false) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  if (close) shape.closePath();
  return shape;
}

export function monumentRelief(M, points, z, depth, c) {
  extrude('mnStone', polygonShape(points), depth, { M, p: [0, 0, z], c, noao: true });
}

function emitTorus(key, radius, tube, segments, options) {
  const geometry = new THREE.TorusGeometry(radius, tube, ...segments);
  part(key, geometry, options);
  geometry.dispose();
}

export function monumentRing(M, point, radius, tube, c, options = {}) {
  emitTorus('mnStone', radius, tube, [3, options.n || 8], {
    M, p: point, c, noao: true, rx: options.rx || 0, ry: options.ry || 0,
  });
}

export const sculpturalPartEmitters = {
  taper(item, { M, c }) {
    taper(M, ...item.center, ...item.vertical, ...item.halfWidths, c, item.material);
  },
  limb(item, { M, c }) {
    limb(M, ...item.ends, ...item.radii, c, item.segments, item.material);
  },
  ellipsoid(item, { M, p, c, rx, rz }) {
    blob(M, p, item.radii, c, item.detail, rx, rz, item.material);
  },
  torus(item, options) {
    emitTorus(item.material, item.radius, item.tube, item.segments, options);
  },
  'horizontal-plane'(item, options) {
    const geometry = new THREE.PlaneGeometry(...item.size).rotateX(item.up ? -Math.PI / 2 : Math.PI / 2);
    part(item.material, geometry, options);
    geometry.dispose();
  },
  'profile-strip'(item, { M, c }) {
    const matrix = M ?? new THREE.Matrix4();
    const [near, far] = item.depths;
    const rows = [near, far].map(depth => item.outline.map(([x, y]) =>
      new THREE.Vector3(x, y, depth).applyMatrix4(matrix).toArray()));
    const [a, b, d] = [rows[0][1], rows[0][2], rows[1][2]].map(point => new THREE.Vector3(...point));
    const midpoint = new THREE.Vector3(...item.inside).applyMatrix4(matrix);
    const flip = b.sub(a).cross(d.sub(a)).dot(midpoint.sub(a)) < 0;
    gridMesh(item.material, rows, (i, j) => [j, i], { flip, c, noao: true });
  },
  'extruded-polygon'(item, options) {
    const shape = polygonShape(item.outline, item.close);
    for (const [x, y, radius, height] of item.archedHoles ?? []) {
      const path = new THREE.Path();
      const spring = y + height - radius;
      path.moveTo(x - radius, y);
      path.lineTo(x - radius, spring);
      path.absarc(x, spring, radius, Math.PI, 0, true);
      path.lineTo(x + radius, y);
      path.lineTo(x - radius, y);
      shape.holes.push(path);
    }
    extrude(item.material, shape, item.depth, { ...options, cs: item.segments, uv: item.keepUv ? 'keep' : undefined });
  },
};
