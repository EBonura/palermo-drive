// A weed cell covers 125 m. Keep its distance policy, but discard groups of
// cards wholly beyond the camera edges. Only the main view uses the compact
// draw. Mirrors, fades and simulation retain the original arrays and order.
import * as THREE from 'three';

const identity = new THREE.Matrix4();
const SIDE = 5, CELLS = SIDE * SIDE;
const LIMIT = 512 * 1024; // typed storage per renderer, including cached subsets

function partition(g) {
  const a = g.attributes.plant.array, n = g.instanceCount;
  const cells = new Uint8Array(n), counts = new Uint16Array(CELLS), boxes = new Float32Array(CELLS * 6);
  const { min, max } = g.boundingBox;
  const sx = SIDE / (max.x - min.x), sz = SIDE / (max.z - min.z);
  for (let i = 0, k = 0; i < n; i++, k += 4) {
    const x = a[k], y = a[k + 1], z = a[k + 2], radius = 1.12 * a[k + 3];
    // The card can tilt towards the camera. Bound every possible orientation
    // by sqrt(1 + 0.5^2) times the height, about the bottom centre.
    const cell = cells[i] = Math.floor((x - min.x) * sx) + SIDE * Math.floor((z - min.z) * sz);
    const j = cell * 6;
    if (!counts[cell]++) {
      boxes[j] = x - radius; boxes[j + 1] = z - radius;
      boxes[j + 2] = x + radius; boxes[j + 3] = z + radius;
      boxes[j + 4] = y + radius; boxes[j + 5] = y - radius;
    } else {
      boxes[j] = Math.min(boxes[j], x - radius); boxes[j + 1] = Math.min(boxes[j + 1], z - radius);
      boxes[j + 2] = Math.max(boxes[j + 2], x + radius); boxes[j + 3] = Math.max(boxes[j + 3], z + radius);
      boxes[j + 4] = Math.max(boxes[j + 4], y + radius); boxes[j + 5] = Math.min(boxes[j + 5], y - radius);
    }
  }
  return { cells, counts, boxes, mask: 0, mesh: null, bytes: cells.byteLength + counts.byteLength + boxes.byteLength };
}

function subset(source, capacity) {
  const base = source.geometry, g = new THREE.InstancedBufferGeometry();
  // Static corners and indices have exactly the same lifetime as the source.
  for (const key of ['position', 'normal', 'uv']) g.setAttribute(key, base.attributes[key]);
  g.setIndex(base.index);
  g.setAttribute('plant', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('plantTint', new THREE.InstancedBufferAttribute(new Uint8Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.boundingSphere = base.boundingSphere;
  g.boundingBox = base.boundingBox;
  const mesh = new THREE.Mesh(g, source.material);
  mesh.matrixAutoUpdate = false;
  mesh.name = source.name;
  mesh.renderOrder = source.renderOrder;
  mesh.layers.mask = source.layers.mask;
  mesh.receiveShadow = source.receiveShadow;
  return mesh;
}

function upload(a, count) {
  a.clearUpdateRanges();
  if (count < a.count) a.addUpdateRange(0, count * 4);
  a.needsUpdate = true;
}

export function createScrubView(outside) {
  const views = new WeakMap();
  let bytes = 0, available = 0, uploads = 0;
  function begin() {
    // Spread first-use work over frames. Falling back to a full cell never
    // withholds visible plants, even on a camera cut or a rapid turn.
    available = 4096;
    uploads = 2048;
  }
  function select(source) {
    const g = source.geometry, n = g.instanceCount, u = source.userData;
    if (n < 256 || n > 4096 || (u.fbase && source.material !== u.fbase) ||
        !source.matrixWorld.equals(identity)) return source;
    let v = views.get(g);
    if (!v) {
      if (n > available || bytes + n + CELLS * 26 > LIMIT) return source;
      available -= n;
      v = partition(g);
      views.set(g, v);
      bytes += v.bytes;
      g.addEventListener('dispose', function release() {
        g.removeEventListener('dispose', release);
        views.delete(g);
        bytes -= v.bytes;
        v.mesh?.geometry.dispose();
      });
    }
    let mask = 0, count = 0;
    for (let i = 0; i < CELLS; i++) {
      if (!v.counts[i] || outside(v.boxes, i * 6)) continue;
      mask |= 1 << i;
      count += v.counts[i];
    }
    if (!mask) return null;
    const capacity = n >> 1;
    if (count > capacity) return source;
    // Reuse a conservative superset when a few groups just left the screen.
    // Newly visible groups must always be submitted immediately.
    if (v.mesh && !(mask & ~v.mask) && count + (n >> 3) >= v.mesh.geometry.instanceCount) return v.mesh;
    if (!v.mesh) {
      if (bytes + capacity * 20 > LIMIT || capacity > uploads) return source;
      v.mesh = subset(source, capacity);
      bytes += capacity * 20;
      v.bytes += capacity * 20;
      uploads -= capacity;
    } else {
      if (count > uploads) return source;
      uploads -= count;
    }
    const a = g.attributes, b = v.mesh.geometry.attributes;
    for (let i = 0, j = 0; i < n; i++) {
      if (!(mask & (1 << v.cells[i]))) continue;
      b.plant.copyAt(j, a.plant, i);
      b.plantTint.copyAt(j, a.plantTint, i);
      j++;
    }
    upload(b.plant, count);
    upload(b.plantTint, count);
    v.mask = mask;
    v.mesh.geometry.instanceCount = count;
    return v.mesh;
  }
  return { begin, select, get bytes() { return bytes; } };
}
