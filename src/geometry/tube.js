import * as THREE from 'three';

const PI = Math.PI;

// a three-sided tube along a list of [x, y, z] points (6 triangles a segment)
export function tubeGeometry(pts, r) {
  const pos = [], nor = [], V = pts.map(p => new THREE.Vector3(...p));
  const ring = V.map((p, i) => {
    const t = V[Math.min(V.length - 1, i + 1)].clone().sub(V[Math.max(0, i - 1)]).normalize();
    const u = new THREE.Vector3(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize(), w = t.clone().cross(u);
    return [0, 1, 2].map(k => { const n = u.clone().multiplyScalar(Math.cos(k * 2 * PI / 3)).addScaledVector(w, Math.sin(k * 2 * PI / 3)); return [p.clone().addScaledVector(n, r), n]; });
  });
  for (let i = 0; i < V.length - 1; i++) for (let k = 0; k < 3; k++) {
    const A = ring[i][k], B = ring[i][(k + 1) % 3], C = ring[i + 1][(k + 1) % 3], D = ring[i + 1][k];
    for (const q of [A, B, C, A, C, D]) { pos.push(q[0].x, q[0].y, q[0].z); nor.push(q[1].x, q[1].y, q[1].z); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}
