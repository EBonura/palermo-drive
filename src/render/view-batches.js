// Only the main view uses compacted instances. The original arrays and slot
// numbers belong to simulation, collisions, mirrors and the shadow passes.
import * as THREE from 'three';
import { budgets, instanceTier } from '../vehicles/detail.js';
import { setViewFade } from './lodfade.js';
import { wheelBatchGeometry } from '../vehicles/wheel-motion.js';

function poolFor(o) {
  const g = o.userData.streetNear || o.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const center = g.boundingBox.getCenter(new THREE.Vector3());
  const half = g.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const tree = !!o.userData.viewTree;
  // Account for sway and leaf flutter before instance scaling (tree-detail.js).
  if (tree) half.addScalar(0.1);
  const vehicle = !!o.userData.viewVehicle;
  // The 90–199 triangle models include most distant broadleaf crowns.
  // Cull those individually but keep tiny plane cards and scrub contiguous.
  const detailed = vehicle || (tree && (g.index || g.attributes.position).count >= 90 * 3);
  // The corners of a rotated box can project well beyond the crown.
  // Bound the same vertices by a vertical cylinder as well.
  let radius = 0;
  if (tree && detailed) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) - center.x, z = pos.getZ(i) - center.z;
      radius = Math.max(radius, x*x + z*z);
    }
    radius = Math.sqrt(radius) + Math.SQRT2 * 0.1;
  }
  return { center, half, radius, tree, vehicle, detailed, mat: o.material, color: !!o.instanceColor, sources: [], mesh: null };
}

// A transformed box, including pitched and overturned vehicles. The small
// margin also covers rounding of instance matrices and depth offsets.
function bounds(o, pool) {
  const attr = o.instanceMatrix, a = attr.array;
  let cache = o.userData.viewBounds;
  if (!cache) cache = o.userData.viewBounds = { data: new Float32Array(attr.count * 6), radii: pool.radius ? new Float32Array(attr.count) : null };
  if (cache.version === attr.version && cache.count === o.count) return cache.data;
  const { center: c, half: h } = pool, b = cache.data;
  for (let i = 0, p = 0; i < o.count; i++, p += 16) {
    if (cache.radii) {
      // Bound horizontal stretch by the maximum absolute row sum of
      // M^T M. Include tilt of the trunk separately for moving props.
      const x = a[p], z = a[p+2], u = a[p+8], v = a[p+10];
      const stretch = Math.sqrt(Math.max(x*x + z*z, u*u + v*v) + Math.abs(x*u + z*v));
      const tilt = Math.abs(a[p+4]) + Math.abs(a[p+6]);
      cache.radii[i] = pool.radius * stretch + h.y * tilt + 0.5;
    }
    for (let axis = 0; axis < 3; axis++) {
      const k = p + axis, l = a[k], m = a[k+4], n = a[k+8];
      const x = a[k+12] + l*c.x + m*c.y + n*c.z;
      const r = Math.abs(l)*h.x + Math.abs(m)*h.y + Math.abs(n)*h.z + 0.5;
      const q = i*6 + (axis === 0 ? 0 : axis === 1 ? 5 : 1);
      b[q] = x - r; b[q + (axis === 1 ? -1 : 2)] = x + r;
    }
  }
  cache.version = attr.version; cache.count = o.count;
  return b;
}

function upload(attr, first, end, stride = attr.itemSize) {
  // A culled batch may still have an unconsumed update from a previous
  // frame. Keep the union until Three actually uploads and clears it.
  const start = first * stride, stop = end * stride;
  const pending = attr.updateRanges[0];
  if (pending) {
    const last = Math.max(stop, pending.start + pending.count);
    pending.start = Math.min(start, pending.start);
    pending.count = last - pending.start;
  } else attr.addUpdateRange(start, stop - start);
  attr.needsUpdate = true;
}

// Visible treefar.js tiles all use the same portrait atlas and upright
// plane. Their immutable instance streams share one draw while fully faded
// in. Keep the original meshes for other cameras, tile streaming and LOD.
function groveBatch() {
  const stands = [], ids = [];
  let mesh, capacity = 0;
  function add(o) {
    if (o.userData.groveFade.value !== 1 || o.material !== o.userData.viewMaterial ||
        o.material.transparent || o.renderOrder || o.children.length) return false;
    if (o.visible) stands.push(o);
    return true;
  }
  function flush(flat, planes, wholeTrees) {
    if (!stands.length) return 0;
    let n = 0, count = 0;
    for (const o of stands) {
      if (planes && o.frustumCulled && !o.intersectsFrustum(planes)) continue;
      stands[n++] = o;
      count += o.geometry.instanceCount;
    }
    // Cap additional resident storage at 528 KiB. A very dense forest
    // still draws every tile, using its existing standalone buffers.
    if (wholeTrees || !planes || n < 2 || count > 16384) {
      for (let i = 0; i < n; i++) flat.push(stands[i]);
      stands.length = 0;
      return 0;
    }
    stands.length = n;
    // Match the opaque material order, including coplanar portraits.
    stands.sort(byMaterial);
    const first = stands[0];
    if (count > capacity) {
      mesh?.geometry.dispose();
      capacity = THREE.MathUtils.ceilPowerOfTwo(count);
      const g = new THREE.InstancedBufferGeometry(), src = first.geometry;
      g.setIndex(src.index.clone());
      for (const key of ['position','normal','uv']) g.setAttribute(key,src.attributes[key].clone());
      const cards = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity*8),8).setUsage(THREE.DynamicDrawUsage);
      for (const key of ['foot','span','color']) {
        const a = src.attributes[key];
        g.setAttribute(key,new THREE.InterleavedBufferAttribute(cards,a.itemSize,a.offset));
      }
      g.setAttribute('portrait',new THREE.InstancedBufferAttribute(new Uint8Array(capacity),1).setUsage(THREE.DynamicDrawUsage));
      mesh = new THREE.Mesh(g,first.material);
      mesh.name = first.name;
      mesh.frustumCulled = mesh.matrixAutoUpdate = false;
      ids.length = 0;
    }
    mesh.material = first.material;
    const g = mesh.geometry, cards = g.attributes.foot.data, slot = g.attributes.portrait;
    let start = 0, i = 0;
    while (i < n && ids[i] === stands[i].geometry.id) start += stands[i++].geometry.instanceCount;
    let offset = start;
    for (; i < n; i++) {
      const src = stands[i].geometry;
      cards.array.set(src.attributes.foot.data.array, offset * 8);
      slot.array.set(src.attributes.portrait.array, offset);
      ids[i] = src.id;
      offset += src.instanceCount;
    }
    ids.length = n;
    if (offset > start) {
      upload(cards,start,offset,8);
      upload(slot,start,offset);
    }
    g.instanceCount = count;
    flat.push(mesh);
    stands.length = 0;
    return n - 1;
  }
  return { add, flush };
}
const byMaterial = (a,b) => a.material.id - b.material.id;

export function viewBatches(test, outsideVehicle, outsideCrown) {
  // One scratch list shared by all geometries. Keep just numeric indices so
  // we can reuse the storage without keeping unloaded tiles alive.
  const rows = [], active = [], pools = new WeakMap();
  // Four complementary dither phases share draws across transitioning cars.
  // Only nearby boundaries blend. Camera cuts go straight to the new level.
  const N = budgets.length, phases = 4, duration = 160;
  const bins = Array.from({length:N*(1+2*phases)}, () => []);
  const counts = new Uint32Array(bins.length), used = [];
  function queue(bin, source, slot) {
    const i = counts[bin]++ * 2;
    if (!i) used.push(bin);
    bins[bin][i] = source;
    bins[bin][i+1] = slot;
  }
  const groves = groveBatch();
  // Crowns overlap, and a leaf that is covered later was shaded for nothing. So
  // the detailed trees are packed nearest first, by rings 6 m wide: the depth
  // test then throws the far leaves out and the picture stays the same. A
  // counting sort: linear, and trees in one ring keep their order, so few
  // slots change (and are sent again) as the camera moves.
  const RINGS = 32, ringAt = new Uint32Array(RINGS + 1);
  let ringOf = new Uint8Array(256), sorted = [];
  function nearestFirst(sources, n) {
    if (ringOf.length < n) ringOf = new Uint8Array(THREE.MathUtils.ceilPowerOfTwo(n));
    ringAt.fill(0);
    let near = Infinity, at = 0;
    for (let i = 0; i < n; i++) {
      const a = sources[rows[i*2]].instanceMatrix.array, k = rows[i*2+1] * 16;
      const x = a[k+12] - eye.x, z = a[k+14] - eye.z, d = x*x + z*z;
      if (d < near) { near = d; at = i; }
      const ring = ringOf[i] = Math.min(RINGS - 1, Math.sqrt(d) / 6 | 0);
      ringAt[ring+1]++;
    }
    const a = sources[rows[at*2]].instanceMatrix.array, k = rows[at*2+1] * 16;
    nearest.set(a[k+12], a[k+13], a[k+14]);
    for (let q = 1; q <= RINGS; q++) ringAt[q] += ringAt[q-1];
    for (let i = 0; i < n; i++) {
      const to = ringAt[ringOf[i]]++;
      sorted[to*2] = rows[i*2]; sorted[to*2+1] = rows[i*2+1];
    }
    for (let i = 0; i < 2*n; i++) rows[i] = sorted[i];
  }
  const nearest = new THREE.Vector3(), eye = new THREE.Vector3();
  const stats = { tested: 0, culled: 0, joined: 0, skippedTris: 0 };
  function add(o, wholeVehicles = false) {
    if (o.userData.groveFade) return groves.add(o);
    if (wholeVehicles && o.userData.viewVehicle) return false;
    if (!o.visible || !o.count || o.material !== o.userData.viewMaterial || o.material.transparent ||
        !o.receiveShadow || o.renderOrder || o.children.length) return false;
    const key = o.userData.streetNear || o.geometry;
    let pool = pools.get(key);
    if (!pool) pools.set(key, pool = poolFor(o));
    if (pool.tree !== !!o.userData.viewTree || pool.vehicle !== !!o.userData.viewVehicle || pool.mat !== o.material || pool.color !== !!o.instanceColor) return false;
    if (!pool.sources.length) active.push(pool);
    pool.sources.push(o);
    return true;
  }
  let frame = 0;
  function flush(flat, wholeTrees = false, camera = null, planes = null, near = true) {
    stats.tested = stats.culled = stats.joined = stats.skippedTris = 0;
    const now = performance.now();
    frame++;
    if (camera) eye.setFromMatrixPosition(camera.matrixWorld);
    for (const pool of active) {
      const { sources } = pool, first = sources[0], g = first.geometry;
      // Keep cheap tree models contiguous. Cull detailed trees and parked
      // vehicles against the view planes and the building depth fan.
      const wholeCell = first.userData.wholeProp || (pool.tree && (wholeTrees || !pool.detailed || !outsideVehicle));
      const reject = pool.detailed && outsideVehicle ? outsideVehicle : test;
      const levels = camera && first.userData.streetLevels;
      let n = 0, total = 0;
      for (let source = 0; source < sources.length; source++) {
        const o = sources[source];
        total += o.count;
        if (wholeCell) { n += o.count; continue; }
        const boxes = bounds(o, pool);
        const radii = outsideCrown && o.userData.viewBounds.radii;
        for (let j = 0; j < o.count; j++) {
          if (radii ? outsideCrown(boxes, j*6, radii[j]) : reject(boxes, j*6)) continue;
          if (levels) {
            // History belongs to the physics slot, never the packed draw.
            const state = o.userData.detailSlots ||= new Uint8Array(o.instanceMatrix.count).fill(255);
            const start = o.userData.blendStart ||= new Float64Array(state.length);
            const from = o.userData.blendFrom ||= new Uint8Array(state.length);
            const seen = o.userData.lastDetailFrame ||= new Uint32Array(state.length);
            const old = seen[j] === frame-1 ? state[j] : 255;
            seen[j] = frame;
            const tier = state[j] = instanceTier(old,o.userData.streetSpan,o.instanceMatrix.array,j*16,camera);
            if (tier !== old) {
              const blend = Math.abs(tier-old) === 1 && Math.max(tier,old) <= 2 && levels[tier] !== levels[old];
              start[j] = blend ? now : -Infinity;
              from[j] = old;
            }
            const phase = Math.floor((now-start[j])*phases/duration);
            if (phase < phases) {
              queue(N*(1+phase*2)+tier,source,j);
              queue(N*(2+phase*2)+from[j],source,j);
            } else queue(levels.indexOf(levels[tier]),source,j);
            n++;
            continue;
          }
          rows[n*2] = source; rows[n*2+1] = j; n++;
        }
      }
      if (!wholeCell) stats.tested += total;
      stats.culled += total - n;
      stats.skippedTris += (total - n) * (g.index || g.attributes.position).count / 3;
      if (levels) {
        const views = pool.views ||= [];
        for (const bin of used) {
          const view = views[bin] ||= poolFor(first);
          const group = Math.floor(bin/N);
          emit(flat,view,sources,levels[bin%N],bins[bin],counts[bin],total,false,group);
          if (group) setViewFade(view.mesh,group%2 === 1,(Math.floor((group-1)/2)+.5)/phases);
          counts[bin] = 0;
        }
        used.length = 0;
      } else if (n) {
        const order = near && camera && pool.tree && pool.detailed && !wholeCell;
        if (order) nearestFirst(sources,n);
        emit(flat,pool,sources,g,rows,n,total,wholeCell,false,order);
      }
      if (n) stats.joined += sources.length - 1;
      sources.length = 0;
    }
    active.length = 0;
    stats.joined += groves.flush(flat, planes, wholeTrees);
  }
  function emit(flat,pool,sources,g,rows,n,total,wholeCell,blending = false,order = false) {
    const first = sources[0];
    if (!blending && !order && n === total && sources.length === 1 && g === first.geometry) {
      flat.push(first);
      return;
    }
    let m = pool.mesh;
    if (!m || m.instanceMatrix.count < n) {
      m?.dispose();
      // Traffic slots are reordered here for the main view only. Keep
      // the original buffer untouched for mirrors and shadow passes.
      const motion=g.attributes.wheelMotion;
      const capacity = motion ? motion.count : Math.max(8, THREE.MathUtils.ceilPowerOfTwo(n));
      const geometry=motion ? wheelBatchGeometry(g,capacity) : g;
      m = pool.mesh = new THREE.InstancedMesh(geometry, pool.mat, capacity);
      m.name = first.name; m.matrixAutoUpdate = false; m.frustumCulled = false; m.receiveShadow = true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (pool.color) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
      pool.keys = new Float64Array(capacity * 4).fill(-1);
      if (motion) pool.wheelVersions = new Float64Array(capacity).fill(-1);
    }
    const keys = pool.keys, wheels=m.geometry.attributes.wheelMotion;
    // The whole-cell comparison uses offsets and counts instead of
    // individual instance indices. Never reuse keys across formats.
    if (pool.wholeCell !== wholeCell) {
      keys.fill(-1);
      pool.wholeCell = wholeCell;
    }
    let dirtyStart = n, dirtyEnd = 0, paintStart = n, paintEnd = 0, wheelStart = n, wheelEnd = 0;
    // Small props and distant trees are culled and faded as a unit. Copy contiguous
    // cells only when a source changes or moves within the packed draw.
    if (wholeCell) {
      let offset = 0;
      for (const o of sources) {
        const k = 4 * offset, a = o.instanceMatrix, c = o.instanceColor;
        // A signal can change colour without moving. Only a new occupant
        // or a changed span invalidates both streams and interior offsets.
        const moved = keys[k] !== o.id || keys[k+1] !== o.count;
        if (moved) {
          keys.fill(-1, k, k + 4 * o.count);
          keys[k] = o.id; keys[k+1] = o.count;
        }
        if (moved || keys[k+2] !== a.version) {
          keys[k+2] = a.version;
          m.instanceMatrix.array.set(a.count === o.count ? a.array : a.array.subarray(0, 16 * o.count), offset * 16);
          if (offset < dirtyStart) dirtyStart = offset;
          dirtyEnd = offset + o.count;
        }
        if (c && (moved || keys[k+3] !== c.version)) {
          keys[k+3] = c.version;
          m.instanceColor.array.set(c.count === o.count ? c.array : c.array.subarray(0, 3 * o.count), offset * 3);
          if (offset < paintStart) paintStart = offset;
          paintEnd = offset + o.count;
        }
        offset += o.count;
      }
    } else for (let i = 0; i < n; i++) {
      const o = sources[rows[i*2]], j = rows[i*2+1], k = i*4, a = o.instanceMatrix, c = o.instanceColor;
      // A new occupant invalidates all streams. Otherwise motion alone
      // must not resend paint, and a repaint must not resend transforms.
      const moved = keys[k] !== o.id || keys[k+1] !== j;
      if (moved) { keys[k] = o.id; keys[k+1] = j; }
      if (moved || keys[k+2] !== a.version) {
        keys[k+2] = a.version;
        for (let v = 0; v < 16; v++) m.instanceMatrix.array[i*16+v] = a.array[j*16+v];
        if (i < dirtyStart) dirtyStart = i;
        dirtyEnd = i + 1;
      }
      if (c && (moved || keys[k+3] !== c.version)) {
        keys[k+3] = c.version;
        m.instanceColor.copyAt(i,c,j);
        if (i < paintStart) paintStart = i;
        paintEnd = i + 1;
      }
      if (wheels) {
        const motion = o.geometry.attributes.wheelMotion;
        if (moved || pool.wheelVersions[i] !== motion.version) {
          pool.wheelVersions[i] = motion.version;
          wheels.copyAt(i,motion,j);
          if (i < wheelStart) wheelStart = i;
          wheelEnd = i + 1;
        }
      }
    }
    // For one partially visible cell, keep the original sort depth.
    // A pooled mesh may have last been used somewhere else in town.
    if (pool.detailed) {
      if (order) {
        // The draws of one material go by the depth of their centres: this
        // species takes the place of its nearest tree.
        m.boundingSphere = pool.sphere ||= new THREE.Sphere(new THREE.Vector3(), 1);
        m.boundingSphere.center.copy(nearest);
        m.frustumCulled = false;
      } else if (sources.length === 1 && first.boundingSphere) {
        m.boundingSphere = first.boundingSphere;
        m.frustumCulled = first.frustumCulled;
      } else {
        if (m.frustumCulled) m.boundingSphere = null;
        m.frustumCulled = false;
      }
    }
    m.count = n;
    if (dirtyEnd) {
      upload(m.instanceMatrix, dirtyStart, dirtyEnd);
    }
    if (paintEnd) upload(m.instanceColor,paintStart,paintEnd);
    if (wheelEnd) upload(wheels,wheelStart,wheelEnd);
    flat.push(m);
  }
  return { add, flush, stats };
}
