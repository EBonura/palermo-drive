// Only the main view uses compacted instances. The original arrays and slot
// numbers belong to simulation, collisions, mirrors and the shadow passes.
import * as THREE from 'three';

function poolFor(o) {
  const g = o.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const center = g.boundingBox.getCenter(new THREE.Vector3());
  const half = g.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  return { center, half, mat: o.material, color: !!o.instanceColor, sources: [], mesh: null };
}

// A transformed box, including pitched and overturned vehicles. The small
// margin also covers rounding of instance matrices and depth offsets.
function bounds(o, pool) {
  const attr = o.instanceMatrix, a = attr.array;
  let cache = o.userData.viewBounds;
  if (!cache) cache = o.userData.viewBounds = { data: new Float32Array(attr.count * 6) };
  if (cache.version === attr.version && cache.count === o.count) return cache.data;
  const { center: c, half: h } = pool, b = cache.data;
  for (let i = 0, p = 0; i < o.count; i++, p += 16) {
    for (let axis = 0; axis < 3; axis++) {
      const k = p + axis, l = a[k], m = a[k+4], n = a[k+8];
      const x = a[k+12] + l*c.x + m*c.y + n*c.z;
      // Include the maximum crown sway and leaf flutter in local space
      // before scaling (tree-detail.js uses up to .091 m on x and z).
      const wind = o.userData.viewTree ? 0.1 : 0;
      const r = Math.abs(l)*(h.x+wind) + Math.abs(m)*(h.y+wind) + Math.abs(n)*(h.z+wind) + 0.5;
      const q = i*6 + (axis === 0 ? 0 : axis === 1 ? 5 : 1);
      b[q] = x - r; b[q + (axis === 1 ? -1 : 2)] = x + r;
    }
  }
  cache.version = attr.version; cache.count = o.count;
  return b;
}

function upload(attr, n) {
  attr.clearUpdateRanges();
  attr.addUpdateRange(0, n * attr.itemSize);
  attr.needsUpdate = true;
}

export function viewBatches(test, outsideView = test) {
  // One scratch list shared by all geometries. Keep just numeric indices so
  // we can reuse the storage without keeping unloaded tiles alive.
  const rows = [];
  const pools = new WeakMap(), active = [];
  const stats = { tested: 0, culled: 0, joined: 0, skippedTris: 0 };
  function add(o) {
    if (!o.visible || !o.count || o.material !== o.userData.viewMaterial || o.material.transparent ||
        !o.receiveShadow || o.renderOrder || o.children.length) return false;
    let pool = pools.get(o.geometry);
    if (!pool) pools.set(o.geometry, pool = poolFor(o));
    if (pool.mat !== o.material || pool.color !== !!o.instanceColor) return false;
    if (!pool.sources.length) active.push(pool);
    pool.sources.push(o);
    return true;
  }
  function flush(flat) {
    stats.tested = stats.culled = stats.joined = stats.skippedTris = 0;
    for (const pool of active) {
      const { sources } = pool, first = sources[0], g = first.geometry;
      let n = 0, total = 0;
      for (let source = 0; source < sources.length; source++) {
        const o = sources[source];
        const boxes = bounds(o, pool);
        total += o.count;
        // The cell already passed the wall test. Thousands of trees on a
        // waterfront sightline need only the four camera planes here.
        const tree = o.userData.viewTree;
        for (let j = 0; j < o.count; j++) {
          if (tree ? outsideView(boxes, j*6) : test(boxes, j*6)) continue;
          rows[n*2] = source; rows[n*2+1] = j; n++;
        }
      }
      stats.tested += total; stats.culled += total - n;
      stats.skippedTris += (total - n) * (g.index || g.attributes.position).count / 3;
      if (n === total && sources.length === 1) flat.push(first);
      else if (n) {
        stats.joined += sources.length - 1;
        let m = pool.mesh;
        if (!m || m.instanceMatrix.count < n) {
          m?.dispose();
          const capacity = Math.max(8, THREE.MathUtils.ceilPowerOfTwo(n));
          m = pool.mesh = new THREE.InstancedMesh(g, pool.mat, capacity);
          m.name = first.name; m.matrixAutoUpdate = false; m.frustumCulled = false; m.receiveShadow = true;
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          if (pool.color) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
          pool.keys = new Float64Array(capacity * 4).fill(-1);
        }
        const keys = pool.keys;
        let dirty = false;
        for (let i = 0; i < n; i++) {
          const o = sources[rows[i*2]], j = rows[i*2+1], k = i*4, a = o.instanceMatrix, c = o.instanceColor;
          if (keys[k] === o.id && keys[k+1] === j && keys[k+2] === a.version && keys[k+3] === (c ? c.version : 0)) continue;
          keys[k] = o.id; keys[k+1] = j; keys[k+2] = a.version; keys[k+3] = c ? c.version : 0;
          for (let v = 0; v < 16; v++) m.instanceMatrix.array[i*16+v] = a.array[j*16+v];
          if (c) for (let v = 0; v < 3; v++) m.instanceColor.array[i*3+v] = c.array[j*3+v];
          dirty = true;
        }
        m.count = n;
        if (dirty) { upload(m.instanceMatrix, n); if (m.instanceColor) upload(m.instanceColor, n); }
        flat.push(m);
      }
      sources.length = 0;
    }
    active.length = 0;
  }
  return { add, flush, stats };
}
