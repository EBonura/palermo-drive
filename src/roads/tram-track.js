import * as THREE from 'three';

// Both edges and the contact wire follow one sampled centreline. Keep a
// vertex every 3 m for ground checks but omit redundant points on flat spans.
export function tramTrackGeometry(lines, lift) {
  const xyz = [], normals = [], uv = [], index = [], wire = [], segments = [];
  for (const r of lines) {
    const path = r.p, points = [];
    let distance = 0;
    for (let i = 0; i + 3 < path.length; i += 2) {
      const x = path[i], z = path[i+1], dx = path[i+2]-x, dz = path[i+3]-z;
      const length = Math.hypot(dx, dz);
      if (length < .05) continue;
      const count = Math.ceil(length / 3);
      for (let k = points.length ? 1 : 0; k <= count; k++) {
        const px = x + dx*k/count, pz = z + dz*k/count, y = lift(px, pz);
        const s = distance + length*k/count;
        // Only collapse points internal to this original straight segment.
        // Never bridge a kerb or change a sampled gradient.
        if (k >= 2) {
          const a = points[points.length-2], b = points[points.length-1];
          if (s - a.s <= 12 && b.y === a.y && b.y === y) points.pop();
        }
        points.push({ x: px, z: pz, y, s, nx: -dz / length, nz: dx / length });
      }
      distance += length;
    }
    if (points.length < 2) continue;
    const live = r.m !== 's';
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[i+1] || a;
      // Join offset edges at the bisector. Bound the mitre at acute corners.
      const scale = 1.5 / Math.max(.85, 1 + a.nx*b.nx + a.nz*b.nz);
      const dx = (a.nx + b.nx) * scale, dz = (a.nz + b.nz) * scale;
      const j = xyz.length / 3;
      xyz.push(a.x+dx, a.y, a.z+dz, a.x-dx, a.y, a.z-dz);
      uv.push(0, a.s/3, 1, a.s/3); normals.push(0,1,0, 0,1,0);
      if (i) index.push(j-2,j,j+1, j-2,j+1,j-1);
      if (live) {
        const k = wire.length / 3;
        wire.push(a.x, a.y+5.7, a.z);
        if (i) segments.push(k-1, k);
      }
    }
  }
  function geometry(pos, indices) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(indices);
    return g;
  }
  const bed = index.length ? geometry(xyz, index) : null;
  if (bed) {
    bed.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    bed.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  return { bed, line: segments.length ? geometry(wire, segments) : null };
}
