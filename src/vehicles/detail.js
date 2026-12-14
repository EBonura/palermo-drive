// One shared distance mesh per source, including tuned rigs. Preserve material
// boundaries, UVs, tyre axes and the separate attributes used by the paint shader.
import * as THREE from 'three';

export const vehicleLOD = typeof location === 'undefined' || new URLSearchParams(location.search).get('vehicleLOD') !== 'off';
const cache = new WeakMap();

// Fraction of the view height covered by a vehicle's longest dimension.
// Keep this independent of resolution scaling and vehicle ownership.
export const budgets = [3000, 1600, 625, 280, 130, 60];
const boundaries = [.235, .115, .055, .026, .013];
export function vehicleTier(previous, span, d2, camera) {
  if (!vehicleLOD || !camera?.isPerspectiveCamera) return 0;
  const size = span * .5 * camera.projectionMatrix.elements[5] / Math.sqrt(Math.max(.01,d2));
  let i = previous ?? 0;
  while (i < boundaries.length && size < boundaries[i] * .90) i++;
  while (i > 0 && size > boundaries[i-1] * 1.10) i--;
  return i;
}

export const triangles = g => (g.index?.count ?? g.attributes.position.count) / 3;
export function vehicleSpan(g) {
  if (!g.boundingBox) g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  return Math.max(max.x-min.x, max.y-min.y, max.z-min.z);
}

// Quantised steps share reductions between livery variants and instances.
// Always resample the original. Re-clustering already reduced triangles
// causes parts to drift relative to the suspension and the body.
const steps = [22,15,11,9,7,5,4,3,2.35,1.85,1.45,1.15,.9,.7];
export function distanceMesh(source, target = 280) {
  if (!vehicleLOD || !source || triangles(source) <= target) return source;
  let levels = cache.get(source);
  if (!levels) {
    cache.set(source,levels = { counts: [], selected: new Map() });
    source.addEventListener('dispose', () => {
      for (const g of levels.selected.values()) if (g !== source) g.dispose();
      cache.delete(source);
    });
  }
  let best = -1, n = triangles(source);
  for (let j = 0; j < steps.length; j++) {
    let candidate;
    if (levels.counts[j] === undefined) {
      candidate = reduce(source,steps[j]);
      levels.counts[j] = triangles(candidate);
    }
    if (levels.counts[j] >= n) continue;
    best = j;
    n = levels.counts[j];
    if (n <= target) {
      if (candidate) levels.selected.set(j,candidate);
      break;
    }
  }
  if (best === -1) return source;
  if (!levels.selected.has(best)) levels.selected.set(best,reduce(source,steps[best]));
  return levels.selected.get(best);
}

function reduce(g, scale) {
  const p = g.attributes.position, index = g.index?.array;
  const count = index ? index.length : p.count;
  if (count < 24 || g.groups.length || g.drawRange.start || g.drawRange.count < count ||
      Object.values(g.attributes).some(a => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.count !== p.count)) return g;
  // All coincident vertices, including split normals and UV seams, move to
  // exactly the same point. Keep the original attributes on each side.
  const cells = new Map(), ids = new Uint32Array(p.count);
  const centre = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const key = Math.round(x*scale) + 4096 * (Math.round(y*scale) + 4096*Math.round(z*scale));
    let k = cells.get(key);
    if (k === undefined) { k = cells.size * 4; cells.set(key,k); }
    ids[i] = k;
    centre[k] += x; centre[k+1] += y; centre[k+2] += z; centre[k+3]++;
  }
  const out = [], used = [], remap = new Uint32Array(p.count);
  function emit(i) {
    if (!remap[i]) remap[i] = used.push(i);
    out.push(remap[i]-1);
  }
  for (let i = 0; i < count; i += 3) {
    const a = index ? index[i] : i, b = index ? index[i+1] : i+1, c = index ? index[i+2] : i+2;
    if (ids[a] === ids[b] || ids[b] === ids[c] || ids[c] === ids[a]) continue;
    emit(a); emit(b); emit(c);
  }
  if (!out.length || out.length >= count*.94) return g;
  const low = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const n = attr.itemSize, data = new attr.array.constructor(used.length*n);
    for (let i = 0; i < used.length; i++) {
      const src = used[i], k = ids[src];
      for (let j = 0; j < n; j++) data[i*n+j] = name === 'position' ? centre[k+j]/centre[k+3] : attr.array[src*n+j];
    }
    low.setAttribute(name,new THREE.BufferAttribute(data,n,attr.normalized));
  }
  low.setIndex(out);
  low.computeBoundingSphere();
  return low;
}

// One selector per articulated vehicle. Switch the geometry on its existing
// meshes so wheel rotation, strip stages and multiplayer fades stay intact.
export class VehicleRoot extends THREE.LOD {
  constructor(span = 0) {
    super();
    this.span = span;
    this.parts = [];
    this.tier = -1;
    this.inspect = false;
    this.total = 0;
  }
  track(mesh) {
    if (!vehicleLOD) return;
    const high = mesh.geometry;
    this.span = Math.max(this.span, vehicleSpan(high));
    this.parts.push({ mesh, high, levels: [] });
    this.total += triangles(high);
    this.tier = -1;
  }
  update(camera) {
    if (!this.parts.length || !camera.isPerspectiveCamera || camera.userData.cockpitMirror) return;
    const a = this.matrixWorld.elements, b = camera.matrixWorld.elements;
    const d2 = (a[12]-b[12])**2+(a[13]-b[13])**2+(a[14]-b[14])**2;
    const next = this.inspect ? 0 : vehicleTier(Math.max(0,this.tier),this.span,d2,camera);
    if (next === this.tier && this.lastStrip === this.stripped) return;
    this.lastStrip = this.stripped;
    this.tier = next;
    if (this.shell) {
      const distant = next >= 3 && !this.stripped;
      this.shell.visible = distant;
      for (const p of this.parts) p.mesh.visible = !distant;
      if (distant) {
        this.shell.geometry = this.shell.userData.shapes[next-3];
        return;
      }
    }
    let drawn = 0;
    for (const p of this.parts) {
      if (this.total <= budgets[next]) p.mesh.geometry = p.high;
      else {
        const share = Math.ceil(budgets[next]*triangles(p.high)/this.total);
        // Drop the smallest independent trim when shorter than two phone
        // pixels. Avoid paying a draw call for a collapsed instrument.
        if (this.shell && next === 2 && vehicleSpan(p.high) < this.span*.041) {
          p.mesh.visible = false;
          continue;
        }
        p.mesh.geometry = p.levels[next] ||= distanceMesh(p.high,share);
      }
      drawn += triangles(p.mesh.geometry);
    }
    // Tuned parts share one budget. Rounding and parts too small to
    // simplify may overshoot it. Cache the correction alongside this tier.
    if (next === 0 && drawn > budgets[0]) {
      const size = p => triangles(p.mesh.geometry);
      for (const p of [...this.parts].sort((a,b) => size(b)-size(a))) {
        const n = size(p);
        const reduced = distanceMesh(p.high, Math.max(1,n - (drawn-budgets[0])));
        if (triangles(reduced) >= n) continue;
        p.mesh.geometry = p.levels[next] = reduced;
        drawn -= n-size(p);
        if (drawn <= budgets[0]) break;
      }
    }
  }
}
