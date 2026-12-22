// One shared distance mesh per source, including tuned rigs. Preserve material
// boundaries, UVs, tyre axes and the separate attributes used by the paint shader.
import * as THREE from 'three';

export const vehicleLOD = typeof location === 'undefined' || new URLSearchParams(location.search).get('vehicleLOD') !== 'off';
const cache = new WeakMap();

// Fraction of the view height covered by a vehicle's longest dimension.
// Keep this independent of resolution scaling and vehicle ownership.
export const budgets = [3000, 1600, 625, 280, 130, 60];
// Diameter of a sphere enclosing the longest axis, projected as a fraction
// of viewport height. Using view depth avoids downgrading cars at the edges
// of wide phone screens. No dependence on pixel ratio or adaptive resolution.
const boundaries = [.15, .08, .04, .02, .01];
export function vehicleTier(previous, span, x, y, z, camera) {
  if (!vehicleLOD || !camera) return 0;
  const eye = camera.matrixWorld.elements;
  const depth = (eye[12]-x)*eye[8] + (eye[13]-y)*eye[9] + (eye[14]-z)*eye[10];
  const radius = span * .5;
  const projected = radius * Math.abs(camera.projectionMatrix.elements[5]);
  const size = camera.isOrthographicCamera ? projected :
    projected / Math.sqrt(Math.max(.0001, depth*depth - radius*radius));
  return tierForSize(previous, size);
}

function tierForSize(previous, size) {
  // First sight and camera cuts can jump straight to any level. Only
  // use hysteresis across the boundary adjacent to the previous level.
  let i = 0;
  while (i < boundaries.length) {
    const bias = previous === i ? .88 : previous === i+1 ? 1.12 : 1;
    if (size >= boundaries[i]*bias) break;
    i++;
  }
  return i;
}

function instanceScale(a, k) {
  return Math.sqrt(Math.max(
    a[k]**2+a[k+1]**2+a[k+2]**2,
    a[k+4]**2+a[k+5]**2+a[k+6]**2,
    a[k+8]**2+a[k+9]**2+a[k+10]**2));
}

export function instanceTier(previous, span, a, k, camera) {
  return vehicleTier(previous,span*instanceScale(a,k),a[k+12],a[k+13],a[k+14],camera);
}

// A shadow cell has a common previous tier. The largest projected size
// therefore selects exactly the same tier as taking the minimum over
// individual slots. Keep the per-slot hysteresis in the main view.
const cellScales = new WeakMap();
export function streetCellTier(mesh, camera) {
  if (!mesh.count) return budgets.length-1;
  if (!vehicleLOD || !camera) return 0;
  const data = mesh.userData, attr = mesh.instanceMatrix, a = attr.array;
  let cache = cellScales.get(attr);
  if (!cache || cache.source !== a) {
    cache = { source:a, radii:new Float64Array(attr.count), version:-1 };
    cellScales.set(attr, cache);
  }
  const radii = cache.radii;
  if (cache.version !== attr.version || cache.span !== data.streetSpan) {
    for (let i=0; i<attr.count; i++) radii[i] = data.streetSpan * instanceScale(a,i*16) * .5;
    cache.version = attr.version;
    cache.span = data.streetSpan;
  }
  const e = camera.matrixWorld.elements, focal = Math.abs(camera.projectionMatrix.elements[5]);
  const ortho = camera.isOrthographicCamera;
  let largest = 0;
  for (let i=0,k=12; i<mesh.count; i++,k+=16) {
    const depth = (e[12]-a[k])*e[8] + (e[13]-a[k+1])*e[9] + (e[14]-a[k+2])*e[10];
    const r = radii[i], projected = r*focal;
    const size = ortho ? projected : projected/Math.sqrt(Math.max(.0001, depth*depth-r*r));
    if (size > largest) {
      if (size >= boundaries[0]*1.12) return 0;
      largest = size;
    }
  }
  return tierForSize(data.cellTier, largest);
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
    source.addEventListener('dispose', function release() {
      source.removeEventListener('dispose',release);
      for (const g of levels.selected.values()) if (g !== source) g.dispose();
      cache.delete(source);
    });
  }
  const p = source.attributes.position, index = source.index?.array;
  const count = index ? index.length : p.count;
  if (count < 24 || source.groups.length || source.drawRange.start || source.drawRange.count < count ||
      Object.values(source.attributes).some(a => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.count !== p.count)) return source;
  let best = -1, n = count/3, last = -1;
  for (let j = 0; j < steps.length; j++) {
    if (levels.counts[j] === undefined) {
      last = j;
      levels.counts[j] = countLevel(p,index,count,steps[j]);
    }
    if (levels.counts[j] >= n) continue;
    best = j;
    n = levels.counts[j];
    if (n <= target) break;
  }
  if (best === -1) return source;
  if (!levels.selected.has(best)) levels.selected.set(best,reduce(source,steps[best],last===best));
  return levels.selected.get(best);
}

// A distance mesh that is only drawn, never read: once the graphics card has it, the page's own copy of its numbers goes. After a lost context the same reduction of the source gives
// them back (refillLevels, before anything is drawn again), and they go once more when they are up. The source must keep its numbers, and nobody else may read the mesh.
const freed = [];
export const reducedFrom = (source, low) => [...(cache.get(source)?.selected.values() ?? [])].includes(low);
export function drawnOnly(source, low) {
  const scale = low.userData.reduced;
  if (!scale || low === source) return;
  const attributes = [...Object.values(low.attributes), low.index];
  if (!low.boundingSphere) low.computeBoundingSphere();
  freed.push({ source, scale, names: Object.keys(low.attributes), attributes });
  for (const a of attributes) a.onUpload(function () { this.array = null; });
}
export function refillLevels() {
  for (const { source, scale, names, attributes } of freed) {
    if (attributes.every(a => a.array)) continue;
    const again = reduce(source,scale,false);
    names.forEach((name,i) => { attributes[i].array = again.attributes[name].array; });
    attributes[names.length].array = again.index.array;
  }
}

// A triangle survives exactly when its three rounded positions are distinct.
// Compare the same numeric keys as the centroid map. No temporary geometry,
// normal/paint copies or bounding spheres for the rejected levels.
let keys = new Float64Array(0);
function cellKey(x,y,z,scale) {
  return Math.round(x*scale) + 4096 * (Math.round(y*scale) + 4096*Math.round(z*scale));
}
function countLevel(p,index,count,scale) {
  if (keys.length < p.count) keys = new Float64Array(THREE.MathUtils.ceilPowerOfTwo(p.count));
  for (let i=0;i<p.count;i++) keys[i]=cellKey(p.getX(i),p.getY(i),p.getZ(i),scale);
  let kept=0;
  for (let i=0;i<count;i+=3) {
    const a=keys[index?index[i]:i], b=keys[index?index[i+1]:i+1], c=keys[index?index[i+2]:i+2];
    if (a!==b && b!==c && c!==a) kept++;
  }
  return kept && kept*3 < count*.94 ? kept : count/3;
}

// Reuse only numeric scratch storage. No references to streamed objects or
// returned attributes survive here. The first vertex in a cell owns its sum.
let table=new Int32Array(0), ids=new Uint32Array(0), centre=new Float32Array(0);
function reduce(g, scale, reuseKeys) {
  const p = g.attributes.position, index = g.index?.array;
  const count = index ? index.length : p.count;
  const capacity=THREE.MathUtils.ceilPowerOfTwo(p.count);
  if(ids.length < capacity){
    ids = new Uint32Array(capacity);
    table = new Int32Array(capacity*2);
    centre = new Float32Array(capacity*4);
  }
  table.fill(-1,0,capacity*2);
  const mask=capacity*2-1;
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const key=reuseKeys ? keys[i] : (keys[i]=cellKey(x,y,z,scale));
    const mix=Math.imul(key,0x9e3779b1);
    let slot=(mix^(mix>>>16)) & mask;
    while(table[slot]!==-1 && keys[table[slot]]!==key) slot=(slot+1)&mask;
    if(table[slot]===-1){
      table[slot]=i;
      const k=ids[i]=i*4;
      // Match accumulation into a zero-filled array, including signed zero.
      centre[k]=0+x; centre[k+1]=0+y; centre[k+2]=0+z; centre[k+3]=1;
    }else{
      const k=ids[i]=table[slot]*4;
      centre[k]+=x; centre[k+1]+=y; centre[k+2]+=z; centre[k+3]++;
    }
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
  low.userData.reduced = scale;   // (drawnOnly)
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
    this.batch = null;   // src/vehicles/rig-batch.js: one draw for the parts in the palette paint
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
    this.level(camera);
    this.batch?.update();
  }
  level(camera) {
    if (!this.parts.length || !camera.isPerspectiveCamera || camera.userData.cockpitMirror) return;
    const next = this.inspect ? 0 : instanceTier(this.tier,this.span,this.matrixWorld.elements,0,camera);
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
