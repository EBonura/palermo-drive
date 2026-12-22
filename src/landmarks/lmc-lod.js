// Mid level of the landmark models (the same idea as the detail pass of the generic buildings, src/buildings/buildings.js, at the same distance, 150 m, which does not change with the quality level).
//   A landmark is built once, as before, but when its geometry is merged into one mesh per material (src/landmarks/lmc-kit.js end(), src/landmarks/landmarks.js finish()) the small parts, the ones
//   whose longest side is under LOD.small metres (window frames, finials, urns, lamps, small statues, ornaments and the like), are merged apart: one detail mesh per material per 64 m cell,
//   userData.lmDet, hidden when it is built. The rest, the masses, walls, roofs, domes, columns and everything alpha-tested (railings, balustrades and crenellations have their own distance in
//   world.js stepRails), stays in the base meshes, which are drawn at any distance as before. stepLmDetail() (called from world.js with the camera) shows each detail mesh with the same dither fade
//   as the other mid-level pieces (lodfade.js fadeStep) while the camera is within the detail distance of its box, and hides it beyond. The meshes use the materials of the base, so no program is added.
//   ?nolmlod keeps every part in the base (before and after pictures). window.__lmStat = {} before the build collects the triangles by material and size (tools/bench/lmlod.mjs --heavy).
import * as THREE from 'three';
import { slice } from '../core/slice.js';

export const LOD = { small: 2.0, cell: 64, min: 240, dist: 150 };   // dist: one distance for every device, the same as the buildings' detail by default   // min: a cell with fewer triangles than this stays in the base (a draw call near is worth more than those triangles far)
export const lmLodOff = typeof location !== 'undefined' && location.search.includes('nolmlod');

const _b = new THREE.Box3(), _v = new THREE.Vector3();
// geos: non-indexed geometries of one material, in world coordinates. Returns { base, det } where det is a Map cell -> geometries
export function splitBin(key, geos, alphaTest, model) {
  const st = globalThis.__lmStat;
  if ((lmLodOff || alphaTest) && !st) return { base: geos, det: null };
  const base = [], det = new Map();
  for (const g of geos) {
    const b = _b.setFromArray(g.position); b.getSize(_v);
    const e1 = Math.max(_v.x, _v.y, _v.z), tris = g.count / 3;
    if (st) { const s = st[key] ||= { tris: 0, alpha: !!alphaTest, h: new Array(8).fill(0) }, m = (st.__m ||= {})[model] ||= { tris: 0, small: 0 }; s.tris += tris; s.h[e1 < 0.5 ? 0 : e1 < 1 ? 1 : e1 < 1.5 ? 2 : e1 < 2 ? 3 : e1 < 3 ? 4 : e1 < 5 ? 5 : e1 < 10 ? 6 : 7] += tris; m.tris += tris; if (!alphaTest && e1 < LOD.small) m.small += tris; }
    if (lmLodOff || alphaTest || e1 >= LOD.small) { base.push(g); continue; }
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, c = Math.floor(cx / LOD.cell) + ',' + Math.floor(cz / LOD.cell);
    let a = det.get(c); if (!a) det.set(c, a = []); a.push(g); a.tris = (a.tris || 0) + tris;
  }
  for (const [c, a] of det) if (a.tris < LOD.min) { det.delete(c); base.push(...a); }
  return { base, det: det.size ? det : null };
}

// The stepper: world.js makes one and calls step() every frame with the streamed tiles. fadeStep (lodfade.js) and fadeS (its ramp, s) come from there.
export function createLmLod({ fadeStep, settleFade, fadeS, nofade }) {
  const found = new WeakMap();   // a root group -> its detail meshes
  const meshesOf = root => { let a = found.get(root); if (!a) { a = []; root.traverse(m => { if (m.isMesh && m.userData.lmDet) a.push(m); }); found.set(root, a); } return a; };
  // A mesh with userData.lazy (riprap.js) has its geometry only near: built within AHEAD metres of where it shows, one mesh at a time and a slice a frame, and dropped KEEP metres beyond.
  const AHEAD = 60, KEEP = 120;
  let job = null, spent = false, tick = 0;
  function ready(m, on, d2) {
    const p = m.userData.lazy, built = m.geometry !== p.packedGeometry, reach = p.near + (built ? KEEP : AHEAD), wanted = on && d2 < reach * reach;
    if (built) {
      if (!wanted && !m.visible) { const g = m.geometry; m.geometry = p.packedGeometry; g.dispose(); }
      return true;
    }
    if (!wanted) { if (job?.m === m) job = null; return false; }
    if (job && job.m !== m && tick - job.seen < 2) return false;   // (one not asked about any more went with its tile)
    if (job?.m !== m) job = { m, steps: p.build() };
    job.seen = tick; if (spent) return false;
    spent = true; slice.t0 = performance.now();
    const s = job.steps.next(); if (!s.done) return false;
    job = null; m.geometry = s.value;
    s.value.addEventListener('dispose', () => { if (m.geometry === s.value) p.packedGeometry.dispose(); });   // the tile goes: what its empty stand-in holds on to goes too (the texture, src/landmarks/map-cache.js)
    return true;
  }
  function run(root, on, dt, x, z, detD) {
    for (const m of meshesOf(root)) {
      const b = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox);
      const dx = Math.max(b.min.x - x, 0, x - b.max.x), dz = Math.max(b.min.z - z, 0, z - b.max.z);
      const radius = (m.userData.lmDist || detD) + (m.userData.fs ? 15 : 0);
      let want = on && dx * dx + dz * dz < radius * radius;
      if (m.userData.lazy && !ready(m, on, dx * dx + dz * dz)) want = false;
      if (nofade) m.visible = want; else m.visible = fadeStep(m, want, dt, fadeS) !== 0;
    }
  }
  return {
    // Only setPart mutates a tile's landmark roots. Keep the short list
    // here so even tiles with no landmarks never enumerate their parts.
    replacePart(tile, old, next) {
      if (old) tile.lmRoots.delete(old);
      if (next) (tile.lmRoots ||= new Set()).add(next);
    },
    // a tile whose buildings are dithering in or out waits (its detail is hidden then, and goes with them)
    step(tiles, dt, x, z) {
      const detD = LOD.dist; spent = false; tick++;
      for (const t of tiles.values()) {
        const P = t.parts;
        if (P.bldFull && !t.fade) run(P.bldFull, t.lod === 2, dt, x, z, detD);
        if (t.lmRoots) for (const root of t.lmRoots) run(root, true, dt, x, z, detD);
      }
    },
    // the meshes of a group that is about to go in a crossfade are put back on their own material and made solid (or gone), as world.js settleDetail does for the buildings' detail
    settle(root) { for (const m of meshesOf(root)) settleFade(m); },
  };
}
