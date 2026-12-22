// One draw for everything of a vehicle that wears its palette paint (src/player/vehicle-art.js paintMaterial): body, wheels, handlebar and needle move on their own, so they were
// a mesh each, and each mesh costs a phone 70 to 85 microseconds in the picture and again in the shadow. Here they are one mesh whose vertices say which part they belong to
// (aPart), and the shader takes that part's matrices from a small table. The table is filled with the very matrices three.js would have made for the separate meshes, and the
// arithmetic in the shader is the same, so the picture is too.
// The separate meshes stay where they are, posed and switched as before by whoever owns them. While the batch stands in for them only their layers are off. A frame in which one of
// them has another material (a remote player fading in), or more parts show than the table holds, is drawn the old way. ?rigbatch=off draws everything the old way, to compare.
import * as THREE from 'three';

export const RIG_PARTS = 14;   // (11 vectors each: 154 of the 256 every WebGL2 phone has)
const ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('rigbatch') !== 'off';

const HEAD = `attribute float aPart;
uniform mat4 uPartView[${RIG_PARTS}];
uniform mat4 uPartWorld[${RIG_PARTS}];
uniform mat3 uPartNormal[${RIG_PARTS}];
#define modelViewMatrix uPartView[int(aPart + 0.5)]
#define modelMatrix uPartWorld[int(aPart + 0.5)]
#define normalMatrix uPartNormal[int(aPart + 0.5)]
`;

function parted(material, table) {
  const base = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) {
    base.call(this, sh, r);
    sh.uniforms.uPartView = table.view; sh.uniforms.uPartWorld = table.world; sh.uniforms.uPartNormal = table.normal;
    sh.vertexShader = HEAD + sh.vertexShader;
  };
  material.customProgramCacheKey = function () { return key.call(this) + '|parts'; };
  return material;
}

const NAMES = ['position', 'normal', 'aPal'];
const merged = new WeakMap();   // a template's first geometry > the merged ones, by what they are made of

// list: [{ geometry, part }] in the order they are drawn in. A geometry without a palette slot is there for the shadow alone.
function merge(list) {
  let verts = 0, count = 0;
  for (const { geometry: g } of list) {
    if (NAMES.some(n => n !== 'aPal' && !(g.attributes[n]?.array instanceof Float32Array))) return null;
    verts += g.attributes.position.count; count += (g.index || g.attributes.position).count;
  }
  const out = new THREE.BufferGeometry(), index = new (verts > 65535 ? Uint32Array : Uint16Array)(count), part = new Float32Array(verts);
  const slots = list.find(e => e.geometry.attributes.aPal).geometry.attributes.aPal.itemSize;
  for (const n of NAMES) {
    const size = n === 'aPal' ? slots : 3, data = new Float32Array(verts * size);
    let at = 0;
    for (const { geometry: g } of list) { if (g.attributes[n]) data.set(g.attributes[n].array, at); at += g.attributes.position.count * size; }
    out.setAttribute(n, new THREE.BufferAttribute(data, size));
  }
  let v = 0, i = 0;
  for (const { geometry: g, part: p } of list) {
    const n = g.attributes.position.count, ix = g.index?.array;
    part.fill(p, v, v + n);
    for (let k = 0, c = ix ? ix.length : n; k < c; k++) index[i++] = v + (ix ? ix[k] : k);
    v += n;
  }
  out.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

const sphere = new THREE.Sphere(), view = new THREE.Matrix4(), normal = new THREE.Matrix3();
const castsPlainly = m => m.isMeshStandardMaterial && !m.transparent && m.alphaTest === 0 && m.side === THREE.FrontSide && m.shadowSide === null && m.visible;

// The matrices and the shadow material that reads them go from a vehicle that is gone to the next one. Disposing the last such material deletes its program, and a program deleted while the
// loading screen's others are still being linked holds up every one of them: WebKit waited 15 s and dropped the context (a race's rival is built and let go behind the loading screen).
const spare = [];
function newSeat() {
  const table = { view: { value: new Float32Array(RIG_PARTS * 16) }, world: { value: new Float32Array(RIG_PARTS * 16) }, normal: { value: new Float32Array(RIG_PARTS * 9) } };
  return { table, depth: parted(new THREE.MeshDepthMaterial(), table) };
}

// root: the vehicle's VehicleRoot; meshes: all of its own, those in `paint` and the others; make(): one more of that paint, reading the same palette.
// None of them has a pose of its own (instantiate): those that hang on one group share its matrices.
export function rigBatch(root, meshes, paint, make) {
  if (!ON) return null;
  const seat = spare.pop() || newSeat(), table = seat.table;
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), parted(make(), table));
  mesh.name = 'rig-batch'; mesh.visible = false;
  mesh.customDepthMaterial = seat.depth;
  // { mesh, material: what it must be wearing, geometry: its copy with a palette slot (adopt), mask, cast }
  const painted = [], casters = [], own = new Map();
  for (const m of meshes) if (m.material === paint) painted.push({ mesh: m, material: paint, geometry: null, mask: 1 }); else if (m.castShadow && castsPlainly(m.material)) casters.push({ mesh: m, material: m.material, cast: true });
  let standing = false, kept = false, held = 0, still = 0, drawn = 0, total = 0;
  const shown = [], casts = [], dark = [], seats = [], last = [], was = [];   // in the picture only, in both, in the shadow only; and the groups they hang on

  function fill(camera) {
    const V = table.view.value, W = table.world.value, N = table.normal.value;
    for (let i = 0; i < seats.length; i++) {
      const m = seats[i];
      view.multiplyMatrices(camera.matrixWorldInverse, m.matrixWorld).toArray(V, i * 16);
      m.matrixWorld.toArray(W, i * 16);
      normal.getNormalMatrix(view).toArray(N, i * 9);
    }
  }
  mesh.onBeforeRender = (r, scene, camera) => fill(camera);
  mesh.onBeforeShadow = (r, o, camera, shadowCamera) => { fill(shadowCamera); mesh.geometry.setDrawRange(still, total - still); };
  mesh.onAfterShadow = () => { mesh.geometry.setDrawRange(0, drawn); };
  mesh.intersectsFrustum = frustum => {
    for (const { mesh: m } of shown) {
      const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      if (frustum.intersectsSphere(sphere.copy(g.boundingSphere).applyMatrix4(m.matrixWorld))) return true;
    }
    return false;
  };

  function stand(on) {
    if (on === standing) return;
    standing = mesh.visible = on;
    for (const e of painted) if (on) { e.mask = e.mesh.layers.mask; e.mesh.layers.mask = 0; } else e.mesh.layers.mask = e.mask;
    for (const e of casters) if (on) { e.cast = e.mesh.castShadow; e.mesh.castShadow = false; } else e.mesh.castShadow = e.cast;
  }
  const visible = m => { for (let o = m; o && o !== root; o = o.parent) if (!o.visible) return false; return true; };
  const shape = e => e.geometry || e.mesh.geometry, size = e => { const g = shape(e); return (g.index || g.attributes.position).count; };

  // Before each picture (VehicleRoot.update): what shows, in which geometry, and may one draw stand for it?
  function update() {
    if (held) return;
    shown.length = casts.length = dark.length = seats.length = 0;
    let adopted = false;
    for (const e of painted) {
      if (!visible(e.mesh)) continue;
      if (e.mesh.material !== e.material || e.mesh.receiveShadow) { stand(false); return; }
      (e.mesh.castShadow ? casts : shown).push(e); if (e.geometry) adopted = true;
    }
    for (const e of casters) if ((standing ? e.cast : e.mesh.castShadow) && visible(e.mesh)) {
      if (e.mesh.material !== e.material) { stand(false); return; }
      dark.push(e);
    }
    const first = shown.length;
    for (const e of casts) shown.push(e);
    const lit = shown.length;
    for (const e of dark) shown.push(e);
    let same = last[0] === first && last[1] === lit && last.length === 2 + shown.length;   // (every frame, so nothing is made here while nothing changes; the seats follow from the pieces)
    for (let k = 0; k < shown.length; k++) {
      const e = shown[k], p = e.mesh.parent, id = shape(e).id;
      if (!seats.includes(p)) seats.push(p);
      if (last[k + 2] !== id) { last[k + 2] = id; same = false; }
      if (was[k] !== e) { was[k] = e; same = false; }
    }
    if (!lit || shown.length < 2 || seats.length > RIG_PARTS) { last.length = 0; stand(false); return; }
    if (!same) {
      last[0] = first; last[1] = lit; last.length = 2 + shown.length;
      const sig = first + ':' + lit + ':' + shown.map(e => shape(e).id + '.' + seats.indexOf(e.mesh.parent)).join();
      let shapes = own;   // a merge with pieces of this vehicle alone is its own; the others are shared by all of its kind
      if (!adopted) {
        const owner = shown[0].mesh.geometry;
        shapes = merged.get(owner);
        if (!shapes) {
          merged.set(owner, shapes = new Map());
          owner.addEventListener('dispose', () => { for (const s of shapes.values()) s.geometry?.dispose(); merged.delete(owner); });
        }
      }
      let s = shapes.get(sig);
      if (!s) {
        s = { geometry: merge(shown.map(e => ({ geometry: shape(e), part: seats.indexOf(e.mesh.parent) }))), still: 0, drawn: 0 };
        for (let i = 0; i < lit; i++) { if (i < first) s.still += size(shown[i]); s.drawn += size(shown[i]); }
        shapes.set(sig, s);
      }
      total = 0;
      if (s.geometry) { mesh.geometry = s.geometry; still = s.still; drawn = s.drawn; total = s.geometry.index.count; mesh.geometry.setDrawRange(0, drawn); }
    }
    mesh.castShadow = total > still;
    stand(total > 0);
  }

  root.add(mesh);
  update();   // with its real geometry from the start: what warms the shaders looks at it
  return {
    mesh, update,
    // a small fixed piece mounted on the finished vehicle (a lamp's housing, a door panel), in a plain material that has a slot of the palette
    adopt(m, slot) {
      m.updateMatrix();
      const g = new THREE.BufferGeometry(), W = painted.find(e => !e.geometry).mesh.geometry.attributes.aPal.itemSize, a = new Float32Array(m.geometry.attributes.position.count * W);
      for (let i = 0; i < a.length; i += W) a[i] = slot;
      g.setAttribute('position', m.geometry.attributes.position.clone()); g.setAttribute('normal', m.geometry.attributes.normal.clone()); g.setAttribute('aPal', new THREE.BufferAttribute(a, W));
      if (m.geometry.index) g.setIndex(m.geometry.index);
      stand(false);
      painted.push({ mesh: m, material: m.material, geometry: g.applyMatrix4(m.matrix), mask: 1 });
    },
    drop() { stand(false); },              // before somebody reads or sets castShadow of the separate meshes; the next picture takes it from there
    hold() { held++; stand(false); },      // while somebody needs the separate meshes themselves (src/player/vehicle-door.js)
    release() { held--; },
    keepPaint() { kept = true; return mesh.material; },   // it outlives the vehicle, for its program's sake (src/events/races.js)
    dispose() { stand(false); root.remove(mesh); for (const s of own.values()) s.geometry?.dispose(); if (!kept) mesh.material.dispose(); spare.push(seat); }
  };
}
