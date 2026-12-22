import { shadowTarget } from './shadow-target.js';
import { shadowPropCell } from '../props/prop-cell.js';
import { groupBounds, staticDrawer } from './static-runs.js';
import { BINS, SIDE_REC, facesAway, facingBins } from './facing.js';
// The same picture from less work, on top of three.js (docs/PERF-ENGINE.md has the measurements and the reasoning). On by default; ?engine=off leaves three.js to itself, for comparing.
//   occ     street-canyon culling: a fan of rays over a height grid of the buildings says what the walls hide, computed on the CPU in the same frame (no readback, no lag),
//           and three.js walks a flat list of what is left instead of the whole scene graph
//   shadow  the static casters (tiles, props, markets) are drawn into a cached depth map once a second or so, a few per frame; every frame only copies it and adds what moves
//   walk    the per-frame matrix walk skips the static part of the scene
//   sort    opaque draws front to back instead of by material, for GPUs that shade before the depth test has seen everything
// The default is occ, shadow and walk; ?lean=occ,sort picks parts by name for measuring. game.lean.stats() with ?debug.
import * as THREE from 'three';
import { transformedBox, instanceBounds } from './instance-bounds.js';
import { renderTrial } from '../services/render-trial.js';
import { viewLights } from './view-lights.js';
import { boatView } from './boat-view.js';
import { createScrubView } from './scrub-view.js';
import { viewBatches } from './view-batches.js';
import { createFanGrid } from './fan-grid.js';
import { hooks } from '../core/core.js';

const T = 500;                        // tile size (src/city/world.js)
const CELL = 4, NC = T / CELL;        // occluder cells: a cell blocks only if every sample in it is inside a solid, so an alley stays open
const SP = CELL / 2, NS = NC * 2 + 1; // raster samples of a tile (3 x 3 per cell, shared along the edges)
const NEAR_STEP = CELL, NEAR_R = 100, FAR_STEP = CELL * 2, MAXR = 450;   // ray march: a skipped cell only means a wall that does not occlude, and past the walls of the street little more is hidden (further out a street fits between two rays: a run to 1400 m let the hills' pixels fall through such gaps)
const EYE_R = 10;                     // metres
const CD = CELL * Math.SQRT2;         // a cell's diagonal: a sample anywhere in a cell, the roof counts at the far side of the cell when it is above the eye, at the near side when below
const RAYS = 320, REC = 24;           // rays are even in screen x, so at the centre of a 2.2 : 1 screen they are about 0.45 degrees apart, 3.5 m at 450 m
const GAP = 3 * (+new URLSearchParams(location.search).get('gap') || 350);   // indices: a run left out must be longer than this, or the extra draw costs more than its triangles
const KEEP_ORDER = new URLSearchParams(location.search).has('keeporder');   // a check: the order before the sides is kept beside the sorted one (tools/perf/probe.js, sides0)
const EMPTY = -1e9, BOX = 6;          // a box: x0, z0, x1, z1, top, bottom
const key = (i, j) => (i + 2048) * 4096 + j + 2048;

// The order of the opaque draws, for every path (src/main.js sets it, with or without the engine): three's own, by material, except that the cut-outs (alphaTest: the shader may discard a pixel)
// come after the solid draws of the same renderOrder. A tile-based GPU (every iPhone) shades a solid pixel only if nothing solid ends up in front of it, in whatever order; a pixel that may be
// discarded is shaded wherever nothing drawn before it is in front. So, as Apple advises: solid, then cut-out, then transparent (docs/PERF-ENGINE.md, "Cut-outs after the solid draws").
// Where a cut-out and a solid cross, the odd sample has the same depth in both and the later draw wins it, so a material with userData.keepOrder stays where three puts it (the fence panels,
// src/walls/fences.js). ?order=off leaves three's order, for comparing; ?order=all moves those too.
const ORDER = new URLSearchParams(location.search).get('order');
const kind = [];   // by material id: 1 solid, 2 cut-out. Asked once per material: alphaTest is a getter, and reading it at every comparison cost more than the rest of the sort
const mark = m => kind[m.id] = m.alphaTest > 0 && (ORDER === 'all' || !m.userData.keepOrder) ? 2 : 1;
const cut = ORDER === 'off' ? () => 0 : m => kind[m.id] || mark(m);
export const cutoutsLast = ORDER === 'off' ? null : (a, b) => {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  const ma = a.material, mb = b.material, ia = ma.id, ib = mb.id;
  if (ia !== ib) return (kind[ia] || mark(ma)) - (kind[ib] || mark(mb)) || ia - ib;
  return a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;
};

// Less main-thread work for the same draws (docs/PERF.md, "The draw path"). Test switches: ?draw=off leaves all of it out, ?draw=tree,quick keeps only the parts named;
// game.lean.draw.quick = false turns one off while the game runs (a part left out in the address stays out).
//   tree   the occlusion test asks a tree over the rays instead of every ray a box spans
//   quick  a draw with the same material as the one before it goes straight to GL, past three's program and state checks
//   uni    an array uniform is not sent again while it holds the same numbers (three compares single values only)
//   first  a draw whose material differs from the one before it still skips three's vertex array setup and draw: three does its program and state work, the rest is the quick path's
//   depth  instanced shadow casters have a depth material of their own, so three does not work the shared one's program out again at each change between instanced and plain
const DRAW = new URLSearchParams(location.search).get('draw');
const drawPart = n => DRAW === null || (DRAW !== 'off' && DRAW.split(',').includes(n));

// The fade between two shadow maps (createLeanEngine's ghost light): the second directional shadow is not a light of its own, it blends into the first's by its shadow intensity.
// Patched into three's chunk once, before any lit material is built; false (and no fade, the maps swap as before) if this three's chunk is not the one this was written against.
// (src/render/shading.js has rewritten the chunk before this runs: the shadow's test reads lightOn and RE_Direct is behind it, so both spellings are matched.)
const SHADOW_RE = /directLight\.color \*= \( (directLight\.visible|lightOn) && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \], directionalLightShadow\.shadowMapSize, directionalLightShadow\.shadowIntensity, directionalLightShadow\.shadowBias, directionalLightShadow\.shadowRadius, vDirectionalShadowCoord\[ i \] \) : 1\.0;/;
const DIR_LOOP = /for \( int i = 0; i < NUM_DIR_LIGHTS; i \+\+ \) \{\s*directionalLight = directionalLights\[ i \];/;
const RE_DIRECT = /(?:if \( lightOn \) )?RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);/;
let fadePatched = null;
function patchFade() {
  if (fadePatched !== null) return fadePatched;
  const C = THREE.ShaderChunk, src = C.lights_fragment_begin, mt = src.match(DIR_LOOP);
  if (!mt) return (fadePatched = false);
  const at = mt.index, rest = src.slice(at + mt[0].length), me = rest.match(RE_DIRECT), ms = rest.match(SHADOW_RE);
  if (!me || !ms || ms.index > me.index) return (fadePatched = false);
  const close = me.index + me[0].length, vis = ms[1], G = 'directionalLightShadows[ 1 ]', V = 'leanShUNROLLED_LOOP_INDEX';
  C.lights_fragment_begin = src.slice(0, at)
    + 'for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {\n\t\t#if !( NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 1 )\n\t\tdirectionalLight = directionalLights[ i ];'
    + rest.slice(0, close).replace(SHADOW_RE,
      `float ${V} = ( ${vis} && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;\n`
      + '\t\t#if NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 0\n'
      + `\t\tif ( ${G}.shadowIntensity > 0.0 && ${vis} && receiveShadow ) ${V} = mix( ${V}, getShadow( directionalShadowMap[ 1 ], ${G}.shadowMapSize, directionalLightShadow.shadowIntensity, ${G}.shadowBias, ${G}.shadowRadius, vDirectionalShadowCoord[ 1 ] ), ${G}.shadowIntensity );\n`
      + `\t\t#endif\n\t\tdirectLight.color *= ${V};`)
    + '\n\t\t#endif'
    + rest.slice(close);
  return (fadePatched = true);
}

export function createLeanEngine({ renderer, scene, camera, sun, world, parts }) {
  const on = { occ: parts.includes('occ'), shadow: parts.includes('shadow'), walk: parts.includes('walk'), sort: parts.includes('sort'), parts: parts.includes('occ') && !parts.includes('noparts') };
  const draw = { tree: drawPart('tree'), quick: drawPart('quick'), uni: drawPart('uni'), first: drawPart('first'), depth: drawPart('depth') }, hook = { quick: draw.quick || draw.first, uni: draw.uni };
  const st = { rays: 0, steps: 0, tested: 0, hidden: 0, outside: 0, drawn: 0, leaves: 0, groups: 0, always: 0, rebuilds: 0, reusedLeaves: 0, statics: 0, refreshes: 0, cullMs: 0, rasterMs: 0, grids: 0, pendingBoxes: 0, fanT: 0, leafT: 0, fr: 0 };

  // ---------- occluder grids, one per full detail tile, from the same solids the building generator emits ----------
  const grids = new Map(), rasterQueue = [];
  // Three uploads a mesh's attributes during projection, before it checks
  // material visibility. This proxy never joins the scene or a draw list.
  // Leave index uploads to the eventual draw, after the visibility sort.
  const facades = [];
  const uploadMesh = new THREE.Mesh();
  uploadMesh.material.visible = false;
  const emptyGeometry = uploadMesh.geometry;
  // Keep the old ground visible until the replacement is ready. Only the
  // detached mesh is borrowed, and only for the duration of projection.
  let pendingUpload = null, savedAttributes = null;
  function* stageTerrain(t, m) {
    const g = m.geometry, { position, normal, color, uv } = g.attributes;
    if (position.count < 32000 || api.bypass || !viewPlanes.intersectsSphere(g.boundingSphere)) return;
    const { aPave, aYard, aRoad } = g.attributes;
    // Cut terrain at the port includes 51k vertices and three masks.
    // Stage the masks too, so only the index remains for the first draw.
    // Keep the short path close to the player and for ordinary grids.
    if (position.count > 43690 && t.d > 150 && aPave && aYard && aRoad) {
      yield* stageAttributes(t, m, [
        { position, aPave }, { position, normal, aRoad },
        { position, color, aYard }, { position, uv }
      ]);
    } else yield* stageAttributes(t, m, [{ position, normal }, { position, color, uv }]);
  }
  function* stageFence(t, group) {
    // Only distant tiles. Nearby collisions need the visible wall immediately.
    if (api.bypass || !(t.d > 150)) return;
    for (const m of group.children) {
      if (!m.isMesh || m.isInstancedMesh) continue;
      const g = m.geometry, { position, normal, color, aUv, aLayer } = g.attributes;
      if (!aLayer || !aUv || !normal || !color || position.count < 24000 ||
          !viewPlanes.intersectsSphere(g.boundingSphere)) continue;
      // The UVs and index go up with the first real draw. Reusing position
      // keeps the proxy valid without transferring its buffer again.
      yield* stageAttributes(t, m, [{ position, aLayer }, { position, normal }, { position, color }], group);
    }
  }
  // Limit the extra wait to one frame per distant building group. The
  // low walls and landmark trees can otherwise arrive with all the roofs,
  // facade indices and ornament in the same frame. Skip nested props.
  function* stageBuilding(t, root, nodes, low) {
    if (api.bypass || pendingUpload || !(t.d > 150) || root.parent) return;
    let best, size = 15000;
    for (const m of nodes) {
      if (!m.isMesh || m.isInstancedMesh || !m.visible || !m.parent) continue;
      if (low ? m.name !== 'low_walls' : m.parent.parent !== root || !m.parent.visible) continue;
      const g = m.geometry, a = g.attributes;
      if (!a.normal || !a.color || !a.uv || a.aLayer || !a.position?.array || a.position.count <= size ||
          !g.boundingSphere || !viewPlanes.intersectsSphere(g.boundingSphere)) continue;
      best = m;
      size = a.position.count;
    }
    if (!best) return;
    const { position, normal, color, uv } = best.geometry.attributes;
    const attrs = low || size > 22000 ? { position, normal } : { position, normal, color, uv };
    yield* stageAttributes(t, best, [attrs], best.parent, root, low ? 1 : 2);
  }
  function* stageAttributes(t, m, batches, group = null, root = group, level = 2) {
    const g = m.geometry;
    for (const attrs of batches) {
      if (pendingUpload || t.dead || t.want < level || m.parent !== group || root?.parent) return;
      const job = pendingUpload = { g, attrs };
      // A skipped render is harmless. The first draw uploads whatever remains.
      yield new Promise(resolve => requestAnimationFrame(() => {
        if (pendingUpload === job) pendingUpload = null;
        resolve();
      }));
      if (!job.sent) return;
    }
  }
  function uploadFacade(flat) {
    while (facades.length) {
      const job = facades[0], { t, m } = job;
      if (t.dead || t.want < 2 || !m.visible || !m.parent || m.parent.parent ||
          !viewPlanes.intersectsSphere(m.geometry.boundingSphere)) {
        facades.shift();
        continue;
      }
      const g = m.geometry;
      // A dense facade at Palazzo Butera sends 1.66 MB of attributes.
      // Use the frames spent building landmarks to spread that transfer.
      // Stop immediately on attachment. Normal projection fills any gaps.
      if (job.parts) {
        savedAttributes = g.attributes;
        g.attributes = job.parts[job.step++];
      }
      uploadMesh.geometry = g;
      flat.push(uploadMesh);
      if (!job.parts || job.step === job.parts.length) {
        facades.shift();
        st.stagedFacades++;
      }
      break;
    }
  }
  st.stagedFacades = 0;
  if (on.occ) hooks.occ = {
    stageTerrain, stageFence, stageBuilding, terrainParts: on.parts,
    stageFacade(t, m) {
      const { position, uv, aLayer, normal, color } = m.geometry.attributes;
      // Reusing the position attribute keeps the upload proxy valid. Three
      // recognises the same attribute and only sends its buffer once.
      const parts = position.count >= 22000 && uv && aLayer && normal && color
        ? [{ position, uv, aLayer }, { position, normal }, { position, color }] : null;
      facades.push({ t, m, parts, step: 0 });
    },
    begin() { const solids = []; return { solids, add(flat, holes, roofY) { solids.push(flat, holes, roofY); } }; },
    end(t, job) { rasterQueue.push({ i: t.i, j: t.j, k: key(t.i, t.j), solids: job.solids }); },
    drop(t) { grids.delete(key(t.i, t.j)); if (rasterJob && rasterJob.k === key(t.i, t.j)) rasterJob = null; for (let q = rasterQueue.length - 1; q >= 0; q--) if (rasterQueue[q].k === key(t.i, t.j)) rasterQueue.splice(q, 1); },
  };
  let rasterJob = null;
  const row = new Float64Array(256);
  function rasterStep(budget) {   // a few ms of solids per frame at most; until a tile is done it just does not occlude
    const t0 = performance.now();
    while (performance.now() - t0 < budget) {
      if (!rasterJob) {
        const q = rasterQueue.shift(); if (!q) return;
        rasterJob = { ...q, n: 0, s: new Float32Array(NS * NS).fill(EMPTY) };
      }
      const J = rasterJob, S = J.s, x0 = J.i * T, z0 = J.j * T;
      for (let b = 0; b < 30 && J.n < J.solids.length; b++, J.n += 3) rasterSolid(S, x0, z0, J.solids[J.n], J.solids[J.n + 1], J.solids[J.n + 2]);
      if (J.n < J.solids.length) continue;
      const g = new Float32Array(NC * NC);
      for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) {
        let m = Infinity;
        for (let b = 0; b <= 2; b++) for (let a = 0; a <= 2; a++) { const v = S[(j * 2 + b) * NS + i * 2 + a]; if (v < m) m = v; }
        g[j * NC + i] = m;
      }
      grids.set(J.k, g); rasterJob = null;
    }
  }
  function rasterSolid(S, x0, z0, flat, holes, roofY) {
    let lo = Infinity, hi = -Infinity;
    for (let q = 1; q < flat.length; q += 2) { if (flat[q] < lo) lo = flat[q]; if (flat[q] > hi) hi = flat[q]; }
    const j0 = Math.max(0, Math.ceil((lo - z0) / SP)), j1 = Math.min(NS - 1, Math.floor((hi - z0) / SP));
    for (let j = j0; j <= j1; j++) {
      const z = z0 + j * SP; let n = 0;
      n = crossings(flat, z, n);
      if (holes) for (let h = 0; h < holes.length; h++) n = crossings(holes[h], z, n);
      if (n < 2) continue;
      for (let a = 1; a < n; a++) { const v = row[a]; let b = a - 1; while (b >= 0 && row[b] > v) { row[b + 1] = row[b]; b--; } row[b + 1] = v; }
      for (let q = 0; q + 1 < n; q += 2) {
        const i0 = Math.max(0, Math.ceil((row[q] - x0) / SP)), i1 = Math.min(NS - 1, Math.floor((row[q + 1] - x0) / SP));
        for (let i = i0, o = j * NS + i0; i <= i1; i++, o++) if (S[o] < roofY) S[o] = roofY;
      }
    }
  }
  function crossings(r, z, n) {
    for (let q = 0, m = r.length, p = m - 2; q < m; p = q, q += 2) {
      const za = r[p + 1], zb = r[q + 1];
      if ((za > z) !== (zb > z) && n < 256) row[n++] = r[p] + (z - za) / (zb - za) * (r[q] - r[p]);
    }
    return n;
  }

  // ---------- the scene as flat lists ----------
  // leaves: static meshes with a box that can be tested. always: anything that moves, is not a mesh, or asks not to be frustum culled (kept whole, children and all).
  // groups: the frozen nodes in between; a change in any of them is noticed the frame it happens and the lists are rebuilt before anything stale is drawn.
  const worldRoot = world ? scene.children.find(o => o.name === 'world') : null;
  // One bit per leaf in scene order. Only distance-managed props may
  // clear theirs. Other meshes keep the ordinary dynamic visibility check.
  const leafWords = [];
  const leaves = [], leafGroup = [], always = [], groups = [], groupParent = [], groupKids = [], groupLast = [], boxQueue = [];
  // Each frozen subtree occupies a contiguous span of all three lists.
  // Reuse a settled span in place when the preceding siblings still occupy
  // exactly the same slots. Moved or edited spans take the ordinary walk.
  const firstLeaf = [], endLeaf = [], firstAlways = [], endAlways = [], endGroup = [], dirty = [];
  const watched = new WeakSet(), changed = new WeakSet();
  let edits = false;
  const edited = e => { edits = true; changed.add(e.target); }; // includes same-length replacements
  let boxes = new Float32Array(0), groupOk = new Uint8Array(0), leafCount = 0;
  // Streaming changes the scene several times a second. Reuse the packed box
  // when the same object still occupies this slot. boxFor updates moved
  // objects in place. A leaf awaiting its first box stays visible until ready.
  function addLeaf(l, g) {
    const n = leafCount++, offset = n * BOX;
    if (offset >= boxes.length) {
      const larger = new Float32Array(Math.max(256 * BOX, boxes.length * 2));
      larger.set(boxes);
      boxes = larger;
    }
    leafGroup[n] = g;
    const cell = l._cellLevel;
    if (cell) { cell.words = leafWords; cell.slot = n; }
    l._leanSlot = n;
    if (!cell || l.visible) leafWords[n >>> 5] |= 1 << (n & 31);
    else leafWords[n >>> 5] &= ~(1 << (n & 31));
    // A scene change and a moved mesh can land on the same frame.
    // Don't let the rebuild consume the dirty flag before refreshing its box.
    if (l.matrixWorldNeedsUpdate) {
      l.updateMatrixWorld(true);
      if (l.userData.leanBox) {
        leaves[n] = l;
        boxFor(l, n, true); // also queues the sub-boxes again
        return;
      }
    }
    const u = l.userData;
    if (leaves[n] !== l) {
      leaves[n] = l;
      const b = u.leanBox;
      if (b) copyBox(offset, b);
      else boxes[offset] = NaN;
    }
    if (!u.leanBox) boxQueue.push(n);
    if (u.leanSub === undefined) subQueue.push(l);
  }
  const isStaticRoot = o => o === worldRoot || (o.isGroup && /^props_/.test(o.name));
  function rebuild() {
    st.rebuilds++;
    // The same slot may now belong to a different mesh.
    cachedParts.length = 0;
    cacheReady = false;
    if (worldRoot && worldRoot.matrixAutoUpdate) { worldRoot.updateMatrix(); worldRoot.matrixAutoUpdate = false; }
    // Never strand unfinished bounding boxes. Their subtrees need
    // re-enqueuing in the new traversal order, including work in progress.
    for (const i of boxQueue) dirty[leafGroup[i]] = true;
    for (const l of subQueue) dirty[leafGroup[l._leanSlot]] = true;
    for (let i = groups.length - 1; i > 0; i--) {
      if (dirty[i]) dirty[groupParent[i]] = true;
    }
    let ng = 0, na = 0;
    leafCount = boxQueue.length = subQueue.length = 0;
    const addGroup = (o, parent) => {
      const n = ng++;
      if (!watched.has(o)) {
        watched.add(o);
        o.addEventListener('childadded', edited);
        o.addEventListener('childremoved', edited);
      }
      changed.delete(o);
      groups[n] = o;
      groupParent[n] = parent;
      groupKids[n] = o.children.length;
      groupLast[n] = o.children[o.children.length - 1];
      firstLeaf[n] = leafCount;
      firstAlways[n] = na;
      return n;
    };
    const walk = (o, g, under) => {
      if (under && o.matrixAutoUpdate && o.isMesh && /^(far_|hills_)/.test(o.name)) { o.updateMatrix(); o.matrixAutoUpdate = false; }   // the far terrain and hill chunks never move; they were left out when the tile parts were frozen
      if (o.matrixAutoUpdate || !(o.isMesh || o.isGroup || o.type === 'Object3D')) { always[na++] = o; return; }
      if (o.isMesh && o.frustumCulled && !o.children.length && !o.isSkinnedMesh) { addLeaf(o, g); return; }
      if (o.matrixWorldNeedsUpdate) o.updateMatrixWorld(true);
      if (o.isMesh) { always[na++] = o; return; }
      if (groups[ng] === o && !dirty[ng] && groupParent[ng] === g &&
          firstLeaf[ng] === leafCount && firstAlways[ng] === na) {
        st.reusedLeaves += endLeaf[ng] - leafCount;
        leafCount = endLeaf[ng];
        na = endAlways[ng];
        ng = endGroup[ng];
        return;
      }
      const n = addGroup(o, g);
      for (const c of o.children) {
        // Distance-managed props are instanced meshes under a tile group.
        // Send ordinary frozen cells straight to the packed leaf list.
        if (!under && c._cellLevel && !c.matrixAutoUpdate && c.frustumCulled && !c.children.length)
          addLeaf(c, n);
        else walk(c, n, under);
      }
      endGroup[n] = ng;
      endLeaf[n] = leafCount;
      endAlways[n] = na;
    };
    const r = addGroup(scene, -1);
    for (const c of scene.children) {
      if (isStaticRoot(c)) walk(c, r, c === worldRoot);
      else if (c.isMesh && !c.matrixAutoUpdate && c.frustumCulled && !c.children.length) addLeaf(c, r);
      else always[na++] = c;
    }
    groups.length = groupLast.length = ng;
    always.length = na;
    if (leafCount & 31) leafWords[leafCount >>> 5] &= (1 << (leafCount & 31)) - 1;
    leafWords.length = (leafCount + 31) >>> 5;
    leaves.length = leafGroup.length = leafCount;
    if (groupOk.length < groups.length) groupOk = new Uint8Array(2 * groups.length);
    st.leaves = leaves.length; st.groups = groups.length; st.always = always.length;
    staticsDirty = true;
  }
  const _box = new THREE.Box3(), subQueue = [], st_ = { subs: 0 };
  function boxFor(l, n, again) {   // the world box of a leaf, kept on the leaf (the lists are rebuilt several times a second while tiles stream in); a big geometry's box is computed later, a little at a time, and the leaf stays visible until then
    const o = n * BOX; let c = l.userData.leanBox;
    if (!c || again) {
      const geo = l.geometry; let b;
      if (l.isInstancedMesh) { if (!geo.boundingBox) { if (geo.attributes.position.count > 20000) return false; geo.computeBoundingBox(); } b = instanceBounds(l); l.userData.leanV = l.instanceMatrix.version * 65536 + l.count; }
      else { if (!geo.boundingBox) { if (geo.attributes.position && geo.attributes.position.count > 8000) return false; geo.computeBoundingBox(); } b = geo.boundingBox; }
      transformedBox(_box, b, l.matrixWorld.elements);
      c = l.userData.leanBox = [_box.min.x, _box.min.z, _box.max.x, _box.max.z, _box.max.y, _box.min.y];
      if (again) { l.userData.leanSub = undefined; l.userData.leanJob = null; l.userData.leanLast = 0; l.userData.leanRuns = null; subQueue.push(l); }
    }
    copyBox(o, c);
    return true;
  }
  function copyBox(o, c) {
    if (cacheReady) cachedVerdicts[o / BOX] = 0;
    boxes[o] = c[0]; boxes[o + 1] = c[1]; boxes[o + 2] = c[2]; boxes[o + 3] = c[3]; boxes[o + 4] = c[4]; boxes[o + 5] = c[5];
  }
  // A single box round a 250 m chunk or a whole market catches one open street and the lot is drawn. So big leaves also get boxes per part of their area, each grown to hold whole triangles
  // or instances (none of them is cut, so there is no gap between them), and a leaf is hidden when every part is. The far terrain and far city change their index ranges as tiles come and go: they keep the one box.
  let frameNo = 0;
  const SUB_MIN = 96, SUB_DIV = 5, SUB_TRIS = 1500, MAX_TRIS_STEP = 40000;   // under SUB_TRIS triangles a draw costs less than testing its parts
  const MODEL_TRIS = 900, sorted = new WeakSet();   // sorted: geometries put in order already (one that two meshes share would lose the first one's runs)
  function subBoxes(l, budget) {
    const u = l.userData, geo = l.geometry, pos = geo.attributes.position;
    if (u.leanSub !== undefined) return budget;
    if (!pos || !pos.array) { u.leanSub = null; return budget; }   // (a tile mesh that has given up its arrays, src/city/world.js)
    const c = u.leanBox, tris = (geo.index ? geo.index.count : pos.count) / 3 * (l.isInstancedMesh ? l.count : 1);
    const model = u.byFacing === 'model' && !l.isInstancedMesh && geo.index && l.material.side === THREE.FrontSide && !sorted.has(geo), big = c && Math.max(c[2] - c[0], c[3] - c[1]);
    if (!c || tris < (model ? MODEL_TRIS : SUB_TRIS) || (!model && big < SUB_MIN) || /^(far_|hills_|farcity)/.test(l.name)) { u.leanSub = null; return budget; }
    // A tunnel cut changes the indices, so these meshes miss the worker's
    // 50 m cells for dense terrain. Use the same spacing here. The extra
    // 500 m edge skirts belong to the adjacent cell, with their full bounds.
    const denseCut = u.cut && u.tris > 40000;
    let J = u.leanJob;
    if (!J) J = u.leanJob = { i: 0, one: model && tris < SUB_TRIS, cell: denseCut ? 50 : model && big < SUB_MIN ? Math.max(12, big / 4) : Math.max(32, big / SUB_DIV), m: new Map() };   // (a model of a building stands round a corner or a court: smaller parts; a light one is one part)
    // Adjacent triangles usually land in the same cell. Keep the last
    // lookup local to this slice, including when it resumes a partial mesh.
    let lastKey, lastPart;
    const m = J.m, cell = J.cell, add = (cx, cz, x0, z0, x1, z1, y, yb) => {
      if (denseCut) { cx = Math.min(cx, c[2] - .001); cz = Math.min(cz, c[3] - .001); }
      const k = J.one ? 0 : Math.floor(cx / cell) * 65536 + Math.floor(cz / cell); let b = k === lastKey ? lastPart : m.get(k);
      if (!b) { m.set(k, b = [x0, z0, x1, z1, y, yb]); b.part = m.size - 1; }
      else { if (x0 < b[0]) b[0] = x0; if (z0 < b[1]) b[1] = z0; if (x1 > b[2]) b[2] = x1; if (z1 > b[3]) b[3] = z1; if (y > b[4]) b[4] = y; if (yb < b[5]) b[5] = yb; }
      lastKey = k; lastPart = b;
      return b.part;
    };
    const P = pos.array, st = pos.itemSize, idx = geo.index ? geo.index.array : null;
    if (l.isInstancedMesh) {
      // The geometry can change between queued slices. Keep the full draw
      // until its new bounds are ready rather than transforming a null box.
      if (!geo.boundingBox) { u.leanJob = null; u.leanSub = null; return budget; }
      const A = l.instanceMatrix.array, gb = geo.boundingBox, n = l.count;
      for (; J.i < n && budget > 0; J.i++, budget--) {   // (a step's share of instances, as the triangles below: a market's thousand stalls were one step)
        transformedBox(_box, gb, A, J.i * 16);
        add((_box.min.x + _box.max.x) / 2, (_box.min.z + _box.max.z) / 2, _box.min.x, _box.min.z, _box.max.x, _box.max.z, _box.max.y, _box.min.y);
      }
      if (J.i < n) return budget;
    } else {
      const me = l.matrixWorld.elements, ox = me[12], oy = me[13], oz = me[14];
      if (me[0] !== 1 || me[5] !== 1 || me[10] !== 1 || me[1] || me[2] || me[4] || me[6] || me[8] || me[9]) { u.leanSub = null; u.leanJob = null; return budget; }
      const dr = geo.drawRange, n = idx ? idx.length : pos.count, end = Math.min(n, dr.start + (dr.count === Infinity ? n : dr.count));
      if (!J.i) J.i = dr.start;
      const whole = !!idx && dr.start === 0 && end === n && !geo.groups.length;   // an index can be sorted by part, so that only the parts in view are drawn
      if (whole && !J.tp) { J.tp = new Uint16Array(n / 3); if (u.byFacing && on.parts && l.material.side === THREE.FrontSide && !sorted.has(geo)) J.sides = facingBins((c[4] + c[5]) / 2); }
      const sides = J.sides;
      for (; J.i + 2 < end && budget > 0; J.i += 3, budget--) {
        const a = idx ? idx[J.i] : J.i, b = idx ? idx[J.i + 1] : J.i + 1, d = idx ? idx[J.i + 2] : J.i + 2;
        const ax = P[a * st], ay = P[a * st + 1], az = P[a * st + 2], bx = P[b * st], by = P[b * st + 1], bz = P[b * st + 2], dx = P[d * st], dy = P[d * st + 1], dz = P[d * st + 2];
        let part = add((ax + bx + dx) / 3 + ox, (az + bz + dz) / 3 + oz, Math.min(ax, bx, dx) + ox, Math.min(az, bz, dz) + oz, Math.max(ax, bx, dx) + ox, Math.max(az, bz, dz) + oz, Math.max(ay, by, dy) + oy, Math.min(ay, by, dy) + oy);
        if (sides) {   // (and by the way each faces: src/render/facing.js)
          const mx = J.one ? (c[0] + c[2]) / 2 : (Math.floor(((ax + bx + dx) / 3 + ox) / cell) + 0.5) * cell, mz = J.one ? (c[1] + c[3]) / 2 : (Math.floor(((az + bz + dz) / 3 + oz) / cell) + 0.5) * cell;
          part = sides.add(part, mx, mz, ax + ox, ay + oy, az + oz, bx + ox, by + oy, bz + oz, dx + ox, dy + oy, dz + oz);
        }
        if (whole) J.tp[J.i / 3] = part;
      }
      if (J.i + 2 < end) return budget;
      if (whole && (m.size > 1 || sides) && on.parts) {
        if (denseCut) {
          // Traverse alternate rows in reverse so visible parts still join
          // across the row ends. Reorder boxes and triangle IDs together.
          const order = [...m.keys()].sort((a, b) => {
            // The low 16 bits of the cell key hold the signed row.
            const az = (a << 16) >> 16, bz = (b << 16) >> 16;
            return az - bz || ((az & 1) ? b - a : a - b);
          });
          const remap = new Uint16Array(m.size);
          for (let i = 0; i < order.length; i++) {
            const key = order[i];
            const part = m.get(key);
            m.delete(key);
            m.set(key, part);
            remap[part.part] = i;
          }
          for (let i = 0; i < J.tp.length; i++) J.tp[i] = remap[J.tp[i]];
        }
        sortByPart(u, geo, J.tp, m.size, sides, model && big < SUB_MIN);
      }
    }
    const F = new Float32Array(m.size * BOX); let q = 0; for (const b of m.values()) { F[q] = b[0]; F[q + 1] = b[1]; F[q + 2] = b[2]; F[q + 3] = b[3]; F[q + 4] = b[4]; F[q + 5] = b[5]; q += BOX; }
    u.leanSub = F; u.leanJob = null; st_.subs++;
    return budget;
  }
  // The triangles of an indexed mesh in the order of their parts (within a part as they were), with where each part's run lies in the index. Each frame only the runs in view are drawn, as one draw.
  function sortByPart(u, geo, tp, parts, sides, small) {   // small: its parts are only asked whether they are in the view, not whether a wall hides them (the walls' rays miss a pixel now and then: such a model is asked once, as a whole)
    if (sides) { parts *= BINS; sorted.add(geo); }
    const idx = geo.index.array, start = new Int32Array(parts), count = new Int32Array(parts);
    for (let t = 0; t < tp.length; t++) count[tp[t]] += 3;
    for (let p = 1; p < parts; p++) start[p] = start[p - 1] + count[p - 1];
    const put = start.slice(), out = new idx.constructor(idx.length);
    for (let t = 0; t < tp.length; t++) { const q = put[tp[t]]; put[tp[t]] = q + 3; out[q] = idx[t * 3]; out[q + 1] = idx[t * 3 + 1]; out[q + 2] = idx[t * 3 + 2]; }
    if (KEEP_ORDER && sides) {   // the order without the sides: by part, or as built for a small model
      const by = small ? () => 0 : t => tp[t] / BINS | 0, order = Array.from(tp, (_, t) => t).sort((a, b) => by(a) - by(b) || a - b);
      u.leanOrder = idx.slice(); order.forEach((t, i) => { for (let k = 0; k < 3; k++) u.leanOrder[i * 3 + k] = idx[t * 3 + k]; });
    }
    idx.set(out); geo.index.needsUpdate = true;
    // the array goes up again the next time this mesh is drawn; if src/city/world.js has freed the geometry's arrays by then, this one goes after that upload
    const ix = geo.index, was = ix.onUploadCallback;
    u.leanSorting = true;
    ix.onUpload(function () { was.call(this); u.leanSorting = false; if (u.freed) this.array = null; });
    u.leanRuns = { start, count, frame: -1, n: 0, firsts: new Int32Array(parts), counts: new Int32Array(parts) };
    if (sides) {   // only the groups that hold something: from[p] is where part p's begin
      const n = parts / BINS, all = sides.done(n), full = [], from = new Int32Array(n + 1), R = u.leanRuns;
      for (let g = 0; g < parts; g++) { if (count[g]) full.push(g); if (g % BINS === BINS - 1) from[(g + 1) / BINS] = full.length; }
      R.sides = new Float64Array(full.length * SIDE_REC); full.forEach((g, i) => R.sides.set(all.subarray(g * SIDE_REC, (g + 1) * SIDE_REC), i * SIDE_REC));
      R.start = Int32Array.from(full, g => start[g]); R.count = Int32Array.from(full, g => count[g]); R.firsts = new Int32Array(full.length); R.counts = new Int32Array(full.length);
      R.from = from; R.inView = small;
    }
  }
  function boxStep() {   // the big ones, about a tile's worth of vertices a frame
    const started = performance.now();
    let left = 60000;
    while (boxQueue.length && left > 0) {
      const n = boxQueue.pop(), l = leaves[n], geo = l.geometry;
      if (!geo.boundingBox) { left -= geo.attributes.position.count; geo.computeBoundingBox(); }
      if (l.isInstancedMesh) left -= l.count + 16;
      else left -= 16;
      boxFor(l, n);
    }
    st.pendingBoxes = boxQueue.length;
    if (on.occ) {
      // A triangle limit alone can take several ms on slower devices.
      // Check time between chunks. Unfinished meshes keep their full draw.
      let budget = MAX_TRIS_STEP, steps = 0, checked = budget;
      while (subQueue.length && budget > 0) {
        const l = subQueue[subQueue.length - 1];
        if (!l.userData.leanBox && boxQueue.length) break;
        const chunk = Math.min(4096, budget);
        budget -= chunk - subBoxes(l, chunk);
        if (l.userData.leanSub !== undefined) subQueue.pop();
        if (++steps >= 16 || checked - budget >= 4096 || l.userData.leanSub === undefined) {
          if (performance.now() - started >= 0.75) break;
          checked = budget; steps = 0;
        }
      }
    }
  }
  function structureChanged() {
    let repair = false;
    for (let n = 0; n < groups.length; n++) {
      const o = groups[n], c = o.children;
      dirty[n] = c.length !== groupKids[n] || c[c.length - 1] !== groupLast[n] ||
        (n !== 0 && o.parent !== groups[groupParent[n]]) || (edits && changed.has(o));
      if (dirty[n]) repair = true;
    }
    edits = false;
    return repair;
  }

  // ---------- the fan of rays ----------
  const fanGrid = createFanGrid(NC, EMPTY);
  const recD = new Float32Array((RAYS + 1) * REC), recS = new Float32Array((RAYS + 1) * REC), recN = new Int32Array(RAYS + 1);
  const _c = new THREE.Vector3(), _f = new THREE.Vector3();
  const sTop = new Float32Array(RAYS + 1), sBot = new Float32Array(RAYS + 1);   // per ray: the slope of the top and the bottom of the view along it
  const topA = new THREE.Vector3(), topB = new THREE.Vector3(), botA = new THREE.Vector3(), botB = new THREE.Vector3(), _nT = new THREE.Vector3(), _nB = new THREE.Vector3();
  let camX = 0, camY = 0, camZ = 0, fx = 0, fz = 1, X = 1, fanOK = false;
  // The angular fan encloses the widest part of a pitched view. Reject
  // boxes wholly beyond its actual sides before dividing all four corners.
  const viewClip = new THREE.Matrix4(), viewPlanes = new THREE.Frustum();
  // The supporting corner of every box is the same for a given plane.
  // Resolve its three offsets once per camera instead of branching per box.
  const side = new Float64Array(4 * 4), corner = new Uint8Array(4 * 4);
  const horizontal = new Float64Array(4);
  // Reuse wall rays only when every camera input and all nine immutable
  // height tiles still match. On consecutive identical views we can
  // also reuse the static tests. Dynamic objects, transforms, visibility
  // flags and instance versions are always checked, even at a standstill.
  let cachedVerdicts = new Uint8Array(0), cacheReady = false;
  const cachedParts = [];
  const lastProjection = new THREE.Matrix4(), lastWorld = new THREE.Matrix4();
  let lastGrid = -1, treeReady = false;
  function setupFan(cam) {
    const left = Math.floor(cam.matrixWorld.elements[12] / T) - 1;
    const north = Math.floor(cam.matrixWorld.elements[14] / T) - 1;
    fanGrid.update(grids, key, left, north);
    if (lastGrid === fanGrid.version && lastWorld.equals(cam.matrixWorld) &&
        lastProjection.equals(cam.projectionMatrix)) return true;
    lastWorld.copy(cam.matrixWorld);
    lastProjection.copy(cam.projectionMatrix);
    lastGrid = fanGrid.version;
    treeReady = false;
    viewPlanes.setFromProjectionMatrix(viewClip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (let i = 0; i < 4; i++) {
      const p = viewPlanes.planes[i], n = p.normal, k = i * 4;
      horizontal[i] = Math.hypot(n.x, n.z);
      side[k] = n.x; side[k+1] = n.z; side[k+2] = n.y; side[k+3] = p.constant;
      corner[k] = n.x < 0 ? 0 : 2; corner[k+1] = n.z < 0 ? 1 : 3; corner[k+2] = n.y < 0 ? 5 : 4;
    }
    cam.getWorldPosition(_c); camX = _c.x; camY = _c.y; camZ = _c.z;
    cam.getWorldDirection(_f);
    const h = Math.hypot(_f.x, _f.z);
    fanOK = h > 0.5; if (!fanOK) return;   // looking steeply up or down: no fan, everything is tested by three as usual
    fx = _f.x / h; fz = _f.z / h;
    // the four corners of the view, on the horizontal plane (a pitched camera sees wider than its forward slice) and in elevation
    const v = cam.projectionMatrixInverse.elements, w = cam.matrixWorld.elements; let mx = 0;
    for (let a = -1; a <= 1; a += 2) for (let b = -1; b <= 1; b += 2) {
      const ww = v[3] * a + v[7] * b + v[11] + v[15], px = (v[0] * a + v[4] * b + v[8] + v[12]) / ww, py = (v[1] * a + v[5] * b + v[9] + v[13]) / ww, pz = (v[2] * a + v[6] * b + v[10] + v[14]) / ww;
      const dx = w[0] * px + w[4] * py + w[8] * pz, dy = w[1] * px + w[5] * py + w[9] * pz, dz = w[2] * px + w[6] * py + w[10] * pz;
      const f = dx * fx + dz * fz; if (f <= 0) { fanOK = false; return; }
      const r = dx * -fz + dz * fx; if (Math.abs(r / f) > mx) mx = Math.abs(r / f);
      (b > 0 ? a > 0 ? topA : topB : a > 0 ? botA : botB).set(dx, dy, dz);
    }
    X = mx * 1.02;
    _nT.crossVectors(topB, topA); _nB.crossVectors(botA, botB);   // the top and bottom planes of the view, through the eye. On a plane the slope along a horizontal direction is a straight sum, so it is known ray by ray
    const nearlyFlat = Math.abs(_nT.y) < 1e-4 * _nT.length() || Math.abs(_nB.y) < 1e-4 * _nB.length();
    castFan(fanGrid.heights, fanGrid.clear, fanGrid.width, left * T, north * T, camX, camY, camZ, X, fx, fz, nearlyFlat, fanGrid.highest);
  }
  // Keep the camera numbers local to the inner loop. WebKit can optimise
  // this independently of the matrix and grid setup, even on a moving view.
  function castFan(heights, clear, width, x0, z0, camX, camY, camZ, X, fx, fz, nearlyFlat, highest = Infinity) {
    let steps = 0;
    for (let e = 0; e <= RAYS; e++) {
      const sx = -X + 2 * X * e / RAYS, q = 1 / Math.sqrt(1 + sx * sx), dx = (fx - fz * sx) * q, dz = (fz + fx * sx) * q, base = e * REC;
      const top = nearlyFlat ? Infinity : -(_nT.x * dx + _nT.z * dz) / _nT.y + 0.002; sTop[e] = top; sBot[e] = nearlyFlat ? -Infinity : -(_nB.x * dx + _nB.z * dz) / _nB.y - 0.002;
      let n = 0, cur = -Infinity, open = false, step = NEAR_STEP;
      let limit = highest === EMPTY ? 0 : MAXR;
      for (let d = 0; d < limit; d += step) {
        if (d >= NEAR_R) step = FAR_STEP;
        const x = camX + dx * d, z = camZ + dz * d;
        steps++;
        const cell = ((z - z0) / CELL | 0) * width + ((x - x0) / CELL | 0);
        const h = heights[cell];
        if (h === EMPTY) {
          open = true;
          // Keep the exact 4 m / 8 m sampling lattice. The 100 m sample
          // must run in the loop so it can change the step before advancing.
          const radius = clear[cell];
          if (radius > 1) d += d < NEAR_R ? Math.min(NEAR_R - d - NEAR_STEP, radius * CELL) : (radius >> 1) * FAR_STEP;
          continue;
        }
        if (h !== h) { open = true; continue; }
        if (d < EYE_R) open = false;   // a solid this close may have the eye in it (the high camera in a narrow street stands in the buildings, and their walls are not drawn from inside): the first one a ray meets does not count
        if (!open) continue;
        const y = h - camY, sl = y >= 0 ? y / (d + CD) : y / Math.max(1, d - CD);
        if (sl > cur + 0.01) {
          cur = sl;
          if (n < REC) { recD[base + n] = d + CD; recS[base + n] = sl; n++; } else break;
          if (cur >= top) break;
          // Beyond this distance even the tallest loaded roof cannot
          // exceed the recorded slope. Leave the cell diagonal as slack.
          if (cur > 0) limit = Math.min(limit, (highest - camY) / cur);
        }
      }
      recN[e] = n;
    }
    st.steps = steps;
  }
  // A tree over the rays, rebuilt with the fan. A node knows, of the rays under it: the furthest first wall and the lowest slope of a first wall, the same of the last (highest) walls,
  // and the widest view. A box beyond every first wall and under the lowest of them is hidden along all those rays at once; so is one beyond every last wall and under the lowest of those,
  // and one above or below the view along all of them. Where a node cannot say, its halves are asked, down to the single ray and the test as it was: the answer is the same as asking every ray.
  const TN = 512, tD1 = new Float32Array(2 * TN).fill(Infinity), tS1 = new Float32Array(2 * TN).fill(-Infinity), tDL = new Float32Array(2 * TN).fill(Infinity), tSL = new Float32Array(2 * TN).fill(-Infinity);
  const tTop = new Float32Array(2 * TN).fill(Infinity), tBot = new Float32Array(2 * TN).fill(-Infinity);
  let useTree = false;
  function buildTree() {
    for (let e = 0, i = TN; e <= RAYS; e++, i++) {
      const n = recN[e], base = e * REC;
      if (n) { tD1[i] = recD[base]; tS1[i] = recS[base]; tDL[i] = recD[base + n - 1]; tSL[i] = recS[base + n - 1]; }
      else { tD1[i] = Infinity; tS1[i] = -Infinity; tDL[i] = Infinity; tSL[i] = -Infinity; }
      tTop[i] = sTop[e]; tBot[i] = sBot[e];
    }
    // Only ancestors of live rays need reduction. The unused right
    // subtrees keep their initial unbounded values, including the sibling
    // of the last live node at each level.
    for (let base = TN >> 1, last = RAYS >> 1; base; base >>= 1, last >>= 1) {
      for (let i = base + last; i >= base; i--) {
        const a = 2 * i, b = a + 1;
        tD1[i] = tD1[a] > tD1[b] ? tD1[a] : tD1[b]; tS1[i] = tS1[a] < tS1[b] ? tS1[a] : tS1[b];
        tDL[i] = tDL[a] > tDL[b] ? tDL[a] : tDL[b]; tSL[i] = tSL[a] < tSL[b] ? tSL[a] : tSL[b];
        tTop[i] = tTop[a] > tTop[b] ? tTop[a] : tTop[b]; tBot[i] = tBot[a] < tBot[b] ? tBot[a] : tBot[b];
      }
    }
  }
  function hid(i, qd, qt, qb) {   // is the box at distance qd, with slopes qt and qb of its top and bottom, hidden along every ray under node i (arguments, not variables of the closure: a number kept there is made anew on the heap at every test)
    const top = tTop[i];
    if (qt < tBot[i] || qb > top) return true;
    const t = qt < top ? qt : top;
    if (tD1[i] <= qd && tS1[i] > t) return true;
    if (tDL[i] <= qd && tSL[i] > t) return true;
    if (i < TN) return hid(2 * i, qd, qt, qb) && hid(2 * i + 1, qd, qt, qb);
    const e = i - TN, base = e * REC; let k = recN[e] - 1;
    if (k < 0 || recS[base + k] <= t) return false;
    while (k >= 0 && recD[base + k] > qd) k--;
    return k >= 0 && recS[base + k] > t;
  }
  // Test the four sides explicitly so WebKit can use constant offsets
  // in the plane and supporting-corner arrays for every scene box.
  function outsideView(B, o) {
    return side[0] * B[o + corner[0]] + side[1] * B[o + corner[1]] + side[2] * B[o + corner[2]] + side[3] < -0.5 ||
      side[4] * B[o + corner[4]] + side[5] * B[o + corner[5]] + side[6] * B[o + corner[6]] + side[7] < -0.5 ||
      side[8] * B[o + corner[8]] + side[9] * B[o + corner[9]] + side[10] * B[o + corner[10]] + side[11] < -0.5 ||
      side[12] * B[o + corner[12]] + side[13] * B[o + corner[13]] + side[14] * B[o + corner[14]] + side[15] < -0.5;
  }
  function outsideCrown(B, o, radius) {
    const x = (B[o] + B[o+2]) * 0.5, z = (B[o+1] + B[o+3]) * 0.5;
    for (let k = 0; k < 16; k += 4) {
      // Both bounds enclose the tree. Use the smaller projection per plane.
      const limit = -0.5 - side[k+3] - side[k+2]*B[o + corner[k+2]];
      if (side[k]*x + side[k+1]*z + horizontal[k >> 2]*radius < limit ||
          side[k]*B[o + corner[k]] + side[k+1]*B[o + corner[k+1]] < limit) return true;
    }
    // A visible cell can straddle an entire block. Only skip an individual
    // crown when its full wind-expanded box is hidden on every covered ray.
    return !api.skipInstanceDepth && fanTest(B, o) === 1;
  }
  // 0 visible, 1 behind the walls, 2 outside the fan
  function test(B, o) {
    if (outsideView(B, o)) return 2;
    return fanTest(B, o);
  }
  function fanTest(B, o) {
    const x0 = B[o], z0 = B[o + 1], x1 = B[o + 2], z1 = B[o + 3], top = B[o + 4], bot = B[o + 5];
    const ax = x0 - camX, bx = x1 - camX, az = z0 - camZ, bz = z1 - camZ;
    const ndx = Math.max(0, ax, -bx), ndz = Math.max(0, az, -bz), near2 = ndx * ndx + ndz * ndz;
    if (near2 < 1) return 0;
    // Reuse each axis projection for both corners. Keep boxes straddling
    // the camera plane for Three and skip division for boxes behind it.
    const u = ax * fx, v = bx * fx, w = az * fz, h = bz * fz;
    if ((fx >= 0 ? u : v) + (fz >= 0 ? w : h) <= 0.1)
      return (fx >= 0 ? v : u) + (fz >= 0 ? h : w) <= 0.1 ? 2 : 0;
    // In front of the camera, projected slope increases with z for
    // positive x and decreases with x for positive z. Select the two
    // silhouette corners directly, including boxes spanning either axis.
    let lo, hi;
    if (az >= 0) {
      lo = bx >= 0 ? (az * fx - bx * fz) / (v + w) : (bz * fx - bx * fz) / (v + h);
      hi = ax >= 0 ? (bz * fx - ax * fz) / (u + h) : (az * fx - ax * fz) / (u + w);
    } else if (bz <= 0) {
      lo = ax >= 0 ? (az * fx - ax * fz) / (u + w) : (bz * fx - ax * fz) / (u + h);
      hi = bx >= 0 ? (bz * fx - bx * fz) / (v + h) : (az * fx - bx * fz) / (v + w);
    } else if (ax >= 0) {
      lo = (az * fx - ax * fz) / (u + w);
      hi = (bz * fx - ax * fz) / (u + h);
    } else {
      lo = (bz * fx - bx * fz) / (v + h);
      hi = (az * fx - bx * fz) / (v + w);
    }
    if (hi < -X || lo > X) return 2;
    const d0 = Math.sqrt(near2);
    let e0 = Math.floor((lo + X) / (2 * X) * RAYS) - 1, e1 = Math.ceil((hi + X) / (2 * X) * RAYS) + 1;
    if (e0 < 0) e0 = 0; if (e1 > RAYS) e1 = RAYS;
    const y = top - camY, yb = bot - camY,
      fd = y < 0 || yb >= 0 ? Math.sqrt(Math.max(ax * ax, bx * bx) + Math.max(az * az, bz * bz)) : 0,
      tan = y >= 0 ? y / d0 : y / fd, tanB = yb >= 0 ? yb / fd : yb / d0;
    // One visible ray suffices. Along the middle ray the wall distances
    // and slopes both increase. If the nearest wall is beyond the box or
    // even the steepest wall is too low, skip the whole tree traversal.
    const mid = (e0 + e1) >> 1;
    if (tan >= sBot[mid] && tanB <= sTop[mid]) {
      const n = recN[mid], base = mid * REC;
      if (!n || recD[base] > d0 || recS[base+n-1] <= Math.min(tan, sTop[mid])) return 0;
    }
    if (useTree) {
      // Drop the differing low bits of the endpoint indices to get
      // their smallest common subtree. Its range may include extra rays,
      // so it can prove occlusion, never visibility. The maximum wall
      // distance and minimum slope must both clear the entire box.
      const node = (TN + e0) >> (32 - Math.clz32(e0 ^ e1));
      if ((tD1[node] <= d0 && tS1[node] > tan) ||
          (tDL[node] <= d0 && tSL[node] > tan)) return 1;
      for (let l = e0 + TN, r = e1 + TN + 1; l < r; l >>= 1, r >>= 1) {
        if (l & 1 && !hid(l++, d0, tan, tanB)) return 0;
        if (r & 1 && !hid(--r, d0, tan, tanB)) return 0;
      }
      return 1;
    }
    for (let e = e0; e <= e1; e++) {
      // along this ray all of it above the top of the view or below its bottom: from the high camera that is the hills and the far city, drawn for nothing
      const st = sTop[e], t = tan < st ? tan : st;
      if (tan < sBot[e] || tanB > st) continue;
      const base = e * REC; let k = recN[e] - 1;
      if (k < 0 || recS[base + k] <= t) return 0;
      while (k >= 0 && recD[base + k] > d0) k--;
      if (k < 0 || recS[base + k] <= t) return 0;
    }
    return 1;
  }

  // The same with the parts of a big object: the whole box in view, is any part of it? U.leanLast: the part that was visible last frame goes first, it usually still is.
  function verdict(B, o, F, U) {
    const v = test(B, o); if (v !== 0 || !F) return v;
    const last = U.leanLast | 0;
    if (test(F, last) === 0) return 0;
    for (let q = 0; q < F.length; q += BOX) if (q !== last && test(F, q) === 0) { U.leanLast = q; return 0; }
    return 1;
  }

  // A coarse ground block is only 200 triangles. Keep the first through
  // last visible blocks in one draw, without testing the ones in between.
  function pickSpan(F, R) {
    let a = 0, b = F.length / BOX - 1;
    while (a <= b && test(F, a * BOX) !== 0) a++;
    if (a > b) return 1;
    while (b > a && test(F, b * BOX) !== 0) b--;
    const end = F.length / BOX - 1;
    R.n = 1; R.frame = frameNo;
    R.firsts[0] = R.start[a];
    R.indices = R.counts[0] = R.start[b] + R.count[b] - R.start[a];
    st.runTris += R.counts[0] / 3;
    st.runWhole += (R.start[end] + R.count[end]) / 3;
    return 0;
  }

  // The parts of a mesh sorted by part: which runs of its index to draw this frame. Neighbouring runs in view join up.
  function pickRuns(B, o, F, R) {
    const v = test(B, o); if (v !== 0) return v;
    if (R.singleSpan) return pickSpan(F, R);
    if (R.sides) return pickFacing(F, R);
    let n = 0, tot = 0;
    const { start, count, firsts, counts } = R;
    const groups = F.length >= BOX * 24 && !api.linearParts ? groupBounds(F) : null;
    for (let p = 0, q = 0; q < F.length; p++, q += BOX) {
      // The enclosing box covers every child ray, starts no farther
      // away and spans all child slopes. Only reject a whole block when
      // it is outside the view or hidden across that entire interval.
      if (groups && !(p & 7) && test(groups, q >> 3) !== 0) {
        p += 7; q += 7 * BOX; continue;
      }
      if (test(F, q) !== 0) continue;
      tot += count[p];
      if (n && firsts[n - 1] + counts[n - 1] === start[p]) counts[n - 1] += count[p];
      else { firsts[n] = start[p]; counts[n] = count[p]; n++; }
    }
    if (!n) return 1;
    R.indices = tot; R.n = n; R.frame = frameNo; st.runTris += tot / 3; st.runWhole += (start[F.length / BOX - 1] + count[F.length / BOX - 1]) / 3;
    return 0;
  }

  let facingWas = false;
  // The same for a mesh whose parts are also sorted by the way their triangles face: a wall turned away from the camera is not sent. A gap too short to be worth a draw of its own is drawn with its neighbours
  // (it is hidden or facing away, so it puts nothing on the screen).
  function pickFacing(F, R) {
    const { start, count, firsts, counts, sides, from, inView } = R, groups = F.length >= BOX * 24 && !api.linearParts ? groupBounds(F) : null, all = api.wholeFacing;
    let n = 0;
    for (let p = 0, q = 0; q < F.length; p++, q += BOX) {
      if (groups && !(p & 7) && test(groups, q >> 3) !== 0) { p += 7; q += 7 * BOX; continue; }
      if (inView ? outsideView(F, q) : test(F, q) !== 0) continue;
      for (let b = from[p], e = from[p + 1]; b < e; b++) {
        if (!all && facesAway(sides, b, camX, camY, camZ)) continue;
        const k = count[b], s = start[b];
        if (n && s - firsts[n - 1] - counts[n - 1] <= GAP) counts[n - 1] = s + k - firsts[n - 1];
        else { firsts[n] = s; counts[n] = k; n++; }
      }
    }
    if (!n) return 1;
    let tot = 0; for (let i = 0; i < n; i++) tot += counts[i];
    const end = start.length - 1;
    R.indices = tot; R.n = n; R.frame = frameNo; st.runTris += tot / 3; st.runWhole += (start[end] + count[end]) / 3;
    return 0;
  }

  // ---------- each frame, after the props' distance cull and before three walks the scene ----------
  function outsideVehicle(B, o) {
    return outsideView(B, o) || (!api.skipInstanceDepth && fanTest(B, o) === 1);
  }
  const scrub = createScrubView(outsideView);
  const batches = viewBatches(test, outsideVehicle, outsideCrown);
  const trueChildren = { saved: null }, flat = [];
  const hiddenNow = [];   // what occ removed this frame (read by the validator in tools/build/enginebench.mjs)
  let lightsByView = viewLights(renderer.info);
  const prevBR = scene.onBeforeRender, prevAR = scene.onAfterRender;
  scene.onBeforeRender = function (r, sc, cam, ...rest) {
    prevBR.call(this, r, sc, cam, ...rest);
    drawReset();
    lightsByView.reset(cam === camera && !api.bypass && draw.uni && !api.repeatLights);
    if (cam !== camera || api.bypass) return;
    const t0 = performance.now();
    if (!groups.length || structureChanged()) rebuild();
    if (boxQueue.length || subQueue.length) boxStep();
    groupOk[0] = 1;
    for (let n = 1; n < groups.length; n++) groupOk[n] = groups[n].visible && groupOk[groupParent[n]] ? 1 : 0;
    if (on.occ) {
      if (rasterQueue.length || rasterJob) { const t1 = performance.now(); rasterStep(1); st.rasterMs += performance.now() - t1; }
      st.grids = grids.size;
      const t2 = performance.now();
      const still = setupFan(cam) && fanOK && api.wholeFacing === facingWas && !api.retestStatics && !api.linearParts && draw.tree;
      facingWas = api.wholeFacing;
      if (still && !cacheReady) {
        if (cachedVerdicts.length < leafCount) cachedVerdicts = new Uint8Array(leafCount * 2);
        else cachedVerdicts.fill(0, 0, leafCount);
      }
      cacheReady = still;
      let reused = 0;
      useTree = draw.tree && fanOK;
      if (useTree && !treeReady) { buildTree(); treeReady = true; }
      const t3 = performance.now(); st.fanT += t3 - t2;
      flat.length = 0; hiddenNow.length = 0; frameNo++; st.runTris = 0; st.runWhole = 0;
      const trackHidden = api.trackHidden;
      const batch = on.parts && fanOK && !api.wholeInstances && on.shadow && sun.castShadow;
      for (let n = 0; n < always.length; n++) {
        const a = always[n]; if (!a.visible || (a.isInstancedMesh && a.count === 0)) continue;   // an empty pool still costs three a full program setup
        const m = a.userData.leanMover;   // something that moves but stays inside known boxes (src/environment/sea.js, the boats)
        if (m && fanOK && verdict(m.box, 0, m.parts, m) !== 0) { if (trackHidden) hiddenNow.push(a); continue; }
        if (m && a.userData.boatFleet && on.parts && !api.wholeInstances && !api.wholeBoats) {
          const visible = boatView(a, viewPlanes);
          if (visible) flat.push(visible);
          else if (trackHidden) hiddenNow.push(a);
          continue;
        }
        if (!batch || !a.userData.viewMaterial || !batches.add(a, api.wholeVehicles)) flat.push(a);
      }
      const dynamicCount = flat.length;
      let hid = 0, out = 0, tested = 0;
      const clipPlants = on.parts && fanOK && !api.wholeInstances && !api.wholeScrub;
      if (clipPlants) scrub.begin();
      let remaining = 0, word = -1;
      while (remaining || word + 1 < leafWords.length) {
        if (!remaining) { remaining = leafWords[++word]; if (!remaining) continue; }
        const n = word * 32 + 31 - Math.clz32(remaining & -remaining);
        remaining &= remaining - 1;
        const l = leaves[n];
        if (l.matrixWorldNeedsUpdate) { l.updateMatrixWorld(true); boxFor(l, n, true); staticsDirty = true; }   // a frozen object that was moved
        if (!l.visible || !groupOk[leafGroup[n]]) continue;
        if (l.isInstancedMesh && l.userData.leanV !== l.instanceMatrix.version * 65536 + l.count) { boxFor(l, n, true); staticsDirty = true; }   // placed or knocked about since the box was made (markets lay their stalls out when they come into range): the box and the cached shadow follow
        const o = n * BOX;
        if (fanOK && boxes[o] === boxes[o]) {
          tested++;
          const U = l.userData, runs = on.parts && U.leanRuns;
          // Published sub-boxes are immutable. Terrain swaps publish a
          // new subarray, even when reusing the underlying index storage.
          const sub = U.leanSub;
          let v;
          if (still && cachedVerdicts[n] && cachedParts[n] === sub) {
            v = cachedVerdicts[n] - 1;
            reused++;
            if (!v && runs) {
              runs.frame = frameNo;
              st.runTris += runs.indices / 3;
              const end = runs.sides ? runs.start.length - 1 : sub.length / BOX - 1;
              st.runWhole += (runs.start[end] + runs.count[end]) / 3;
            }
          } else {
            v = runs ? pickRuns(boxes, o, sub, runs) : verdict(boxes, o, sub, U);
            if (still) { cachedVerdicts[n] = v + 1; cachedParts[n] = sub; }
          }
          if (v === 1) { hid++; if (trackHidden) hiddenNow.push(l); continue; }
          if (v === 2) { out++; if (trackHidden) hiddenNow.push(l); continue; }
          if (clipPlants && U.kind === 'spr') {
            const visible = scrub.select(l);
            if (visible) flat.push(visible);
            else if (trackHidden) hiddenNow.push(l);
            continue;
          }
        }
        if ((!batch && !(fanOK && !api.wholeInstances && l.userData.streetLevels)) || !l.userData.viewMaterial || !batches.add(l, api.wholeVehicles)) flat.push(l);
      }
      batches.flush(flat, api.wholeTrees, cam, viewPlanes);
      st.leafT += performance.now() - t3; st.fr++;
      st.reusedTests = reused; st.tested = tested; st.hidden = hid; st.outside = out; st.drawn = flat.length - dynamicCount;
      if (pendingUpload) {
        const { g, attrs } = pendingUpload;
        savedAttributes = g.attributes;
        g.attributes = attrs;
        uploadMesh.geometry = g;
        flat.push(uploadMesh);
        pendingUpload.sent = true;
      } else if (facades.length) uploadFacade(flat);
      trueChildren.saved = scene.children; scene.children = flat;
    }
    st.cullMs = performance.now() - t0;
  };
  scene.onAfterRender = function (...a) { lightsByView.reset(false); restore(); drawReset(); prevAR.apply(this, a); };
  const restore = () => {
    if (!trueChildren.saved) return;
    scene.children = trueChildren.saved;
    trueChildren.saved = null;
    if (savedAttributes) { uploadMesh.geometry.attributes = savedAttributes; savedAttributes = null; }
    uploadMesh.geometry = emptyGeometry;
  };

  // ---------- drawing only the runs in view ----------
  // Between three's own call and GL: its render of a mesh with runs picked this frame becomes a few plain draws with no state change in between, for the main view only.
  const gl0 = renderer.getContext(), de = gl0.drawElements.bind(gl0), rbd = renderer.renderBufferDirect;
  const staticDraw = staticDrawer(gl0, de, on.parts && !new URLSearchParams(location.search).has('plainRuns'));
  const runsOf = (c, mat, ob) => { const R = ob.userData.leanRuns; return R && R.frame === frameNo && c === camera && !api.bypass && !api.wholeParts && !mat.isMeshDepthMaterial && !mat.isMeshDistanceMaterial ? R : null; };
  let cur = null, drawReset = () => {};
  if (on.parts && !hook.quick) {
    renderer.renderBufferDirect = function (c, sc, g, mat, ob, grp) {
      cur = runsOf(c, mat, ob);
      rbd.call(this, c, sc, g, mat, ob, grp);
      cur = null;
    };
    gl0.drawElements = function (mode, cnt, type, off) {
      if (!cur) return de(mode, cnt, type, off);
      const R = cur, b = type === gl0.UNSIGNED_INT ? 4 : type === gl0.UNSIGNED_SHORT ? 2 : 1; cur = null;
      // Three subsequently counts one full-buffer draw. Account for the difference.
      const counters = renderer.info.render;
      counters.calls += staticDraw.submit(mode, type, b, R) - 1;
      if (mode === gl0.TRIANGLES) counters.triangles += (R.indices - cnt) / 3;
    };
  }

  // ---------- a draw that repeats the last one's material ----------
  // Two draws in three of the main view use the material of the draw before them (the list is sorted by material), and so do most of the shadow map's. three still goes through all of it again:
  // which program, every render state, the shadow maps' texture units, the vertex array's attributes one by one, and finds nothing to do. Here such a draw is the three matrices (through three's
  // own uniform cache), the vertex array three made for the mesh, and the draw. Everything three would look at is checked first, and what cannot be checked cheaply (a skinned or morphed mesh, a wireframe, callbacks, clipping planes,
  // a shader material that asks for its uniforms again) is left to three.
  let contextLost = () => {};
  if (hook.quick) {
    const TRI = gl0.TRIANGLES, bva = gl0.bindVertexArray.bind(gl0), usp = gl0.useProgram.bind(gl0), dva = gl0.deleteVertexArray.bind(gl0), da = gl0.drawArrays.bind(gl0), dei = gl0.drawElementsInstanced.bind(gl0), dai = gl0.drawArraysInstanced.bind(gl0);
    let info = renderer.info, props = renderer.properties;
    const noBR = THREE.Object3D.prototype.onBeforeRender, noAR = THREE.Object3D.prototype.onAfterRender, noMBR = THREE.Material.prototype.onBeforeRender, noBS = THREE.Object3D.prototype.onBeforeShadow, noAS = THREE.Object3D.prototype.onAfterShadow;
    let threeVao = gl0.getParameter(gl0.VERTEX_ARRAY_BINDING), glVao = threeVao, prog = gl0.getParameter(gl0.CURRENT_PROGRAM), epoch = 1, dType = -1, plain = true;
    let runMat = null, runCam = null, runSc = null, runVer = 0, runSig = 0, runSide = 0, runRS = false, runTM = 0, runU = false, uMV, uN, uM;   // the draw three made last: its material, and what of its mesh three's choice of program and state hung on
    gl0.bindVertexArray = v => { threeVao = glVao = v; bva(v); };
    gl0.useProgram = p => { prog = p; runMat = null; usp(p); };
    const srt = renderer.setRenderTarget; renderer.setRenderTarget = function (a, b, c) { runMat = null; return srt.call(this, a, b, c); };   // three starts its materials over there too
    // Colour and depth records (and multiple meshes) can share one VAO.
    // Retiring it invalidates all of its users without flushing unrelated
    // draws. Only a lost context invalidates the entire generation.
    const lives = new WeakMap(), retired = { epoch: 0 };
    function lifetime(vao) {
      if (!vao) return retired;
      let life = lives.get(vao);
      if (!life) { life = { epoch }; lives.set(vao, life); }
      return life;
    }
    gl0.deleteVertexArray = v => {
      const life = lives.get(v);
      if (life) life.epoch = 0;
      if (v === glVao) glVao = null;
      if (v === threeVao) threeVao = null;
      dva(v);
    };
    // three is not told that another vertex array is bound; the one it believes in comes back the moment it draws or touches a vertex array's state without binding one first
    const backToThree = () => { if (glVao !== threeVao) { bva(threeVao); glVao = threeVao; } };
    for (const name of ['enableVertexAttribArray', 'disableVertexAttribArray', 'vertexAttribPointer', 'vertexAttribIPointer', 'vertexAttribDivisor']) { const f = gl0[name].bind(gl0); gl0[name] = (a, b, c, d, e, g) => { backToThree(); f(a, b, c, d, e, g); }; }
    const bb = gl0.bindBuffer.bind(gl0), EAB = gl0.ELEMENT_ARRAY_BUFFER; gl0.bindBuffer = (t, b) => { if (t === EAB) backToThree(); bb(t, b); };
    gl0.drawElements = function (mode, cnt, type, off) {
      dType = type; backToThree();
      if (!cur) return de(mode, cnt, type, off);
      const R = cur, b = type === gl0.UNSIGNED_INT ? 4 : type === gl0.UNSIGNED_SHORT ? 2 : 1; cur = null;
      // Three subsequently counts one full-buffer draw. Account for the difference.
      const counters = renderer.info.render;
      counters.calls += staticDraw.submit(mode, type, b, R) - 1;
      if (mode === gl0.TRIANGLES) counters.triangles += (R.indices - cnt) / 3;
    };
    gl0.drawArrays = (m, s, n) => { dType = 0; backToThree(); da(m, s, n); };
    gl0.drawElementsInstanced = (m, n, t, o, k) => { dType = t; backToThree(); dei(m, n, t, o, k); };
    gl0.drawArraysInstanced = (m, s, n, k) => { dType = 0; backToThree(); dai(m, s, n, k); };
    drawReset = () => { backToThree(); runMat = null; plain = renderer.clippingPlanes.length === 0 && !renderer.localClippingEnabled; };
    contextLost = () => {
      // Three creates fresh per-context counters and program caches on restore.
      info = renderer.info;
      props = renderer.properties;
      epoch++; threeVao = glVao = null; prog = null; runMat = null; };
    // What three's choice of program and of face winding takes from the mesh and its geometry; -1 for what is left to three.
    const sig = (ob, g, mat) => {
      if (ob.isMesh !== true || ob.isSkinnedMesh === true || ob.isBatchedMesh === true || g.isInstancedBufferGeometry === true) return -1;
      const M = g.morphAttributes; if (M.position !== undefined || M.normal !== undefined || M.color !== undefined) return -1;
      const A = g.attributes, col = A.color; let s = ob.matrixWorld.determinantAffine() < 0 ? 1 : 0;
      if (ob.isInstancedMesh === true) { s |= 2; if (ob.instanceColor !== null) s |= 4; if (ob.morphTexture !== null) s |= 8; }
      if (mat.vertexColors === true && !!col && col.itemSize === 4) s |= 16;
      if (!!A.tangent && (!!mat.normalMap || mat.anisotropy > 0)) s |= 32;
      return s;
    };
    // The vertex array three bound for a mesh, kept on the mesh, good while the geometry has the same attributes and the same index, uploaded (three sends a changed index up in its own draw).
    const stale = d => { d.life = retired; return false; };
    const fresh = (d, g, ob) => {
      const ix = g.index; if (d.idx !== ix || (ix !== null && ix.version !== d.idxVer) || d.im !== ob.instanceMatrix || d.ic !== ob.instanceColor) return stale(d);
      // freeStep in city/world releases every vertex buffer of these meshes
      // after upload. Their index can still change and was checked above.
      if (ob._pdReleased === g) return true;
      const A = g.attributes, ao = d.ao; let i = 0;
      for (const k in A) if (A[k] !== ao[i++]) return stale(d);
      return i === ao.length || stale(d);
    };
    const record = (ob, g, depth) => {
      let d = depth ? ob._leanDepth : ob._leanDraw; const ix = g.index;
      if (d === undefined) d = ob[depth ? '_leanDepth' : '_leanDraw'] = { geo: null, prog: null, vao: null, life: retired, idx: null, idxVer: 0, type: 0, bytes: 1, im: undefined, ic: undefined, ao: [] };   // (not in userData: three copies that as JSON)
      else if (d.life.epoch === epoch && d.geo === g && d.prog === prog && d.vao === threeVao && d.type === dType) return;
      d.geo = g; d.prog = prog; d.vao = threeVao; d.life = lifetime(threeVao); d.idx = ix; d.idxVer = ix !== null ? ix.version : 0; d.type = dType; d.bytes = dType === gl0.UNSIGNED_INT ? 4 : dType === gl0.UNSIGNED_SHORT ? 2 : 1; d.im = ob.instanceMatrix; d.ic = ob.instanceColor;
      const A = g.attributes, ao = d.ao; let i = 0; for (const k in A) ao[i++] = A[k]; ao.length = i;
    };
    const reuseFirst = renderTrial.uniforms;
    let runView = 0;
    // Both Three paths call setProgram (including all model matrices) before
    // checking drawRange. A static neighbour in the same verified material
    // run can therefore skip even the first program lookup and matrix setters.
    // Keep runU separate: a moving neighbour still needs its own uniforms.
    function startMatrices(ob, view) {
      runU = false;
      runView = reuseFirst && ob.onBeforeRender === noBR ? view : 0;
    }
    function quick(g, mat, ob, grp, R, view) {
      const d = mat.isMeshDepthMaterial === true || mat.isMeshDistanceMaterial === true ? ob._leanDepth : ob._leanDraw;   // a mesh is drawn into the shadow map with another program, so another vertex array
      if (d === undefined || d.geo !== g || d.prog !== prog || d.life.epoch !== epoch || !fresh(d, g, ob)) return false;
      // Consecutive world-space objects use exactly the same three matrices.
      if (view && view === runView && mat.onBeforeRender === noMBR) {
        tail(g, ob, grp, R, d);
        return true;
      }
      if (!runU) {
        const cp = props.get(mat).currentProgram; if (!cp || cp.program !== prog) { runMat = null; return false; }
        const U = cp.getUniforms().map; uMV = U.modelViewMatrix; uN = U.normalMatrix; uM = U.modelMatrix; runU = true;
      }
      runView = mat.onBeforeRender === noMBR ? view : 0;
      if (uMV !== undefined) uMV.setValue(gl0, ob.modelViewMatrix);
      if (uN !== undefined) uN.setValue(gl0, ob.normalMatrix);
      if (uM !== undefined) uM.setValue(gl0, ob.matrixWorld);
      tail(g, ob, grp, R, d);
      return true;
    }
    // The draw itself, as three works it out: the range, the vertex array it made for the mesh, the call.
    function tail(g, ob, grp, R, d) {
      const ix = g.index, dr = g.drawRange; let s = dr.start, e = dr.start + dr.count;
      if (grp !== null) { if (grp.start > s) s = grp.start; if (grp.start + grp.count < e) e = grp.start + grp.count; }
      if (ix !== null) { if (s < 0) s = 0; if (ix.count < e) e = ix.count; }
      else { const p = g.attributes.position; if (p !== undefined && p !== null) { if (s < 0) s = 0; if (p.count < e) e = p.count; } }
      const n = e - s; if (n < 0 || n === Infinity) return;
      if (glVao !== d.vao) { bva(d.vao); glVao = d.vao; }
      if (ob.isInstancedMesh === true) {
        const k = ob.count; if (k === 0) return;
        if (ix !== null) dei(TRI, n, d.type, s * d.bytes, k); else dai(TRI, s, n, k);
        info.update(n, TRI, k);
      } else {
        if (ix === null) da(TRI, s, n);
        else if (R) {
          info.render.calls += staticDraw.submit(TRI, d.type, d.bytes, R);
          info.render.triangles += R.indices / 3;
          return;
        }
        else de(TRI, n, d.type, s * d.bytes);
        info.update(n, TRI, 1);
      }
    }
    // A draw whose material is not the last one's. three's renderBufferDirect is run on a stand-in geometry that has the real attributes and a draw range that ends before it starts: it does
    // its program, uniform and state work (setProgram, setMaterial) and returns where the vertex array and the draw would follow. Those are done here, from the vertex array three made for the
    // mesh, unless it was made for another program than the one three has just chosen: then three draws it itself.
    const stand = { attributes: null, morphAttributes: null, index: null, drawRange: { start: 0, count: -1 } };
    function first(self, c, sc, g, mat, ob, grp, R) {
      const d = mat.isMeshDepthMaterial === true || mat.isMeshDistanceMaterial === true ? ob._leanDepth : ob._leanDraw;
      if (d === undefined || d.geo !== g || d.life.epoch !== epoch || !fresh(d, g, ob)) return false;
      stand.attributes = g.attributes; stand.morphAttributes = g.morphAttributes;
      rbd.call(self, c, sc, stand, mat, ob, null);
      if (d.prog !== prog || d.life.epoch !== epoch) return false;
      tail(g, ob, grp, R, d);
      return true;
    }
    renderer.renderBufferDirect = function (c, sc, g, mat, ob, grp, view) {
      const R = on.parts ? runsOf(c, mat, ob) : null, s = (draw.quick || draw.first) && plain && !api.bypass ? sig(ob, g, mat) : -1;
      if (draw.quick && mat === runMat && s === runSig && c === runCam && sc === runSc && mat.version === runVer && mat.side === runSide && mat.wireframe !== true && ob.receiveShadow === runRS && ob.onBeforeRender === noBR && ob.onBeforeShadow === noBS && renderer.toneMapping === runTM && quick(g, mat, ob, grp, R, view)) {
        if (ob.onAfterRender !== noAR || ob.onAfterShadow !== noAS) runMat = null;
        return;
      }
      const ug = mat.uniformsGroups;
      const known = s >= 0 && ob.onAfterRender === noAR && ob.onAfterShadow === noAS && mat.onBeforeRender === noMBR && mat.wireframe !== true && mat.isNodeMaterial !== true && mat.uniformsNeedUpdate !== true && (ug === undefined || ug.length === 0);
      if (draw.first && known && first(this, c, sc, g, mat, ob, grp, R)) {
        runMat = mat; runCam = c; runSc = sc; runVer = mat.version; runSig = s; runSide = mat.side; runRS = ob.receiveShadow; runTM = renderer.toneMapping; startMatrices(ob, view);
        return;
      }
      cur = R; dType = -1;
      rbd.call(this, c, sc, g, mat, ob, grp);
      cur = null;
      if (known) {
        if (sc === scene && c === camera && !mat.isShaderMaterial) lightsByView.install(props.get(mat).currentProgram);
        runMat = mat; runCam = c; runSc = sc; runVer = mat.version; runSig = s; runSide = mat.side; runRS = ob.receiveShadow; runTM = renderer.toneMapping; startMatrices(ob, view);
        if (dType >= 0) record(ob, g, mat.isMeshDepthMaterial === true || mat.isMeshDistanceMaterial === true);
      } else runMat = null;
    };
  }

  // ---------- array uniforms that have not changed ----------
  // three keeps the last value of a single uniform and skips the upload when it is the same; arrays always go up: the nine light probe vectors and the shadow matrix of every lit material, each frame.
  if (hook.uni) {
    let held = new WeakMap(); const lost = contextLost; contextLost = () => { lost(); held = new WeakMap(); };
    // Only what no other call can set: an array of more than one vector (a single one may also go up through uniform3f, which is not watched here) and a matrix.
    const same = (loc, v, min) => {
      if (loc === null) return false;
      if (!draw.uni || !(v instanceof Float32Array) || v.length <= min) { held.delete(loc); return false; }
      const n = v.length; let c = held.get(loc);
      if (c !== undefined && c.length === n) { let i = 0; while (i < n && c[i] === v[i]) i++; if (i === n) return true; } else held.set(loc, c = new Float32Array(n));
      c.set(v); return false;
    };
    for (const [name, min] of [['uniform2fv', 2], ['uniform3fv', 3], ['uniform4fv', 4]]) { const f = gl0[name].bind(gl0); gl0[name] = function (loc, v, o, n) { if (o !== undefined) { if (loc !== null) held.delete(loc); return f(loc, v, o, n); } if (!same(loc, v, min)) f(loc, v); }; }
    const m4 = gl0.uniformMatrix4fv.bind(gl0); gl0.uniformMatrix4fv = function (loc, tr, v, o, n) { if (o !== undefined || tr) { if (loc !== null) held.delete(loc); return m4(loc, tr, v, o, n); } if (!same(loc, v, 0)) m4(loc, false, v); };
  }

  // ---------- the matrix walk ----------
  if (on.walk) {
    const uwm = scene.updateMatrixWorld;
    scene.updateMatrixWorld = function (force) {
      if (force || !groups.length) return uwm.call(this, force);
      this.matrixWorldNeedsUpdate = false;
      for (let n = 0; n < always.length; n++) always[n].updateMatrixWorld();
      if (!on.occ) for (let n = 0; n < leaves.length; n++) if (leaves[n].matrixWorldNeedsUpdate) leaves[n].updateMatrixWorld(true);
    };
  }

  // ---------- front to back ----------
  if (on.sort) renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || cut(a.material) - cut(b.material) || a.z - b.z || a.id - b.id);

  // ---------- the cached shadow map ----------
  let origRender = null;
  const gl = renderer.getContext(), noop = () => {};
  const MOVE = 16, ANG = Math.cos(0.3 * Math.PI / 180), SLICES = 6, MAXAGE = 1000, FADE = 800;   // a new static map when the car has gone 16 m (half a street) from the last one's centre, the sun has turned 0.3 degrees, or the world has changed
  // Only a turn of the sun gives the map a new direction: a map made because the car moved or the world changed keeps the last one, so its edges land on the same texels and nothing in view
  // jumps (it took the sun as it was, and the world is changed by traffic knocking parked cars about about once a second, so every refresh made all the shadows step: the owner, 8 Dec 2026).
  // A turn does move every edge, so the map it replaces stays on screen for FADE ms and the two are blended (the ghost light below), instead of all the shadows stepping at once.
  let staticsDirty = true, liveRT = null, staticRT = null, pendRT = null, oldStaticRT = null, oldLiveRT = null, poseReady = false, statics = [], job = null, lastRefresh = -1e9, size = 0, fadeT0 = -1e9;
  const pose = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 }, oldPose = { ...pose };
  const lightAt = () => { const l = new THREE.Object3D(); l.target = new THREE.Object3D(); l.isPointLight = false; l.name = 'lean'; return l; };
  const liveLight = lightAt(), pendLight = lightAt(), oldLight = lightAt();
  pendLight.shadow = new THREE.DirectionalLight().shadow; liveLight.shadow = sun.shadow;
  // The ghost: a second shadow-casting sun of no light, so three gives every lit material a second shadow map and matrix with no uniforms of our own. The shader chunk patched below skips its
  // lighting and, while its shadow intensity is above 0, blends the sun's shadow towards the old map by that much. It holds the replaced map (and what moves, drawn at the old pose) while it fades.
  const ghost = on.shadow && patchFade() ? new THREE.DirectionalLight(0xffffff, 0) : null;
  if (ghost) { ghost.name = 'lean-ghost'; ghost.castShadow = true; ghost.shadow.intensity = 0; ghost.shadow.autoUpdate = false; oldLight.shadow = ghost.shadow; scene.add(ghost); }
  const dynGroup = new THREE.Group(), staGroup = new THREE.Group();
  function ensureMaps() {
    const s = sun.shadow.mapSize.x;
    if (s === size && sun.shadow.map === liveRT) return;
    size = s;
    for (const rt of [liveRT, staticRT, pendRT, oldStaticRT, oldLiveRT]) rt?.dispose();
    if (sun.shadow.map && sun.shadow.map !== liveRT) { sun.shadow.map.depthTexture?.dispose(); sun.shadow.map.dispose(); }
    liveRT = shadowTarget(renderer, s);
    staticRT = shadowTarget(renderer, s);
    pendRT = shadowTarget(renderer, s);
    oldStaticRT = ghost ? shadowTarget(renderer, s) : null;
    oldLiveRT = ghost ? shadowTarget(renderer, s) : null;
    sun.shadow.map = liveRT; pendLight.shadow.map = pendRT; poseReady = false; job = null; fadeT0 = -1e9;
    const a = sun.shadow.camera, b = pendLight.shadow.camera;
    Object.assign(b, { left: a.left, right: a.right, top: a.top, bottom: a.bottom, near: a.near, far: a.far }); b.updateProjectionMatrix(); a.updateProjectionMatrix();
    for (const sh of ghost ? [pendLight.shadow, ghost.shadow] : [pendLight.shadow]) { sh.mapSize.copy(sun.shadow.mapSize); sh.bias = sun.shadow.bias; sh.normalBias = sun.shadow.normalBias; sh.radius = sun.shadow.radius; }
    if (ghost) { const g = ghost.shadow.camera; Object.assign(g, { left: a.left, right: a.right, top: a.top, bottom: a.bottom, near: a.near, far: a.far }); g.updateProjectionMatrix(); ghost.shadow.map = oldLiveRT; ghost.shadow.intensity = 0; }
  }
  const setLight = (l, p) => {
    l.matrixWorld.makeTranslation(p.x + p.dx, p.y + p.dy, p.z + p.dz);
    l.target.matrixWorld.makeTranslation(p.x, p.y, p.z);
  };
  // The centre lands on whole shadow texels of the light's view, so a new map at a new centre draws the same edges in the same places (three's own map slides under the texels every frame).
  function snapped(out, cx, cy, cz, dx, dy, dz) {
    const len = Math.hypot(dx, dy, dz), zx = dx / len, zy = dy / len, zz = dz / len;
    let rx = zz, rz = -zx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;   // up x z of three's lookAt, up = +y
    const ux = zy * rz, uy = zz * rx - zx * rz, uz = -zy * rx;
    const tx = (sun.shadow.camera.right - sun.shadow.camera.left) / size;
    const a = rx * cx + rz * cz, b = ux * cx + uy * cy + uz * cz, sa = parts.includes('nosnap') ? 0 : Math.round(a / tx) * tx - a, sb = parts.includes('nosnap') ? 0 : Math.round(b / tx) * tx - b;
    out.x = cx + rx * sa + ux * sb; out.y = cy + uy * sb; out.z = cz + rz * sa + uz * sb; out.dx = dx; out.dy = dy; out.dz = dz;
  }
  // three draws every caster that has no cut-out through one MeshDepthMaterial, and works its program out again (the parameters, the key, the uniform list) each time the caster before was
  // instanced and this one is not, or the other way round: 2 to 4 times a frame. The instanced casters get a depth material of their own, made as three makes its one, so neither changes.
  const instDepth = new THREE.MeshDepthMaterial();
  const ownDepth = o => {
    if (o.isInstancedMesh !== true || !o.castShadow) return;
    if (!draw.depth) { if (o.customDepthMaterial === instDepth) { o.customDepthMaterial = undefined; } return; }   // (game.lean.draw.depth = false: three's one material again, for comparing)
    if (o.customDepthMaterial !== undefined) return;
    const m = o.material;
    if (m && !Array.isArray(m) && !m.map && !m.alphaMap && !m.displacementMap && !(m.alphaTest > 0) && m.alphaToCoverage !== true && m.clipShadows !== true) o.customDepthMaterial = instDepth;
  };
  function collectStatics() {
    statics.length = 0;
    // Distance-managed cells clear their bits synchronously with visibility.
    // This is the pre-camera mask: off-screen casters must still participate.
    for (let word = 0; word < leafWords.length; word++) {
      let bits = leafWords[word];
      while (bits) {
        const n = word * 32 + 31 - Math.clz32(bits & -bits);
        bits &= bits - 1;
        const l = leaves[n];
        if (l.castShadow && l.visible && groupOk[leafGroup[n]]) {
          ownDepth(l);
          statics.push(l);
        }
      }
    }
    for (let n = 0; n < always.length; n++) always[n].traverse(ownDepth);
  }
  // A single tree cell can outweigh a whole street of small casters.
  // Schedule the largest draws first, without dropping off-camera meshes:
  // the shadow renderer still checks each one at its actual draw time.
  const slices = Array.from({ length: SLICES }, () => []);
  const load = new Float64Array(SLICES), weights = [], order = [];
  const byCost = (a, b) => weights[b] - weights[a];
  function scheduleStatics() {
    const per = poseReady ? Math.max(1, Math.ceil(statics.length / SLICES)) : Math.max(1, statics.length);
    const count = Math.max(1, Math.ceil(statics.length / per));
    for (const slice of slices) slice.length = 0;
    if (count === 1 || api.linearShadows) {
      for (let i = 0; i < statics.length; i++) slices[Math.floor(i / per)].push(statics[i]);
      return count;
    }
    pendLight.shadow.updateMatrices(pendLight);
    const frustum = pendLight.shadow.getFrustum();
    load.fill(0);
    order.length = 0;
    let next = 0;
    for (let i = 0; i < statics.length; i++) {
      const o = statics[i], g = o.geometry;
      if (!g || (o.frustumCulled && !o.intersectsFrustum(frustum))) {
        slices[next++ % count].push(o);
        continue;
      }
      const elements = (g.index || g.attributes.position)?.count || 0;
      // Include fixed per-draw work, even on tiny objects.
      weights[i] = 900 + Math.min(elements, g.drawRange.count) * (o.isInstancedMesh ? o.count : 1);
      order.push(i);
    }
    order.sort(byCost);
    for (const i of order) {
      let lightest = 0;
      for (let j = 1; j < count; j++) if (load[j] < load[lightest]) lightest = j;
      slices[lightest].push(statics[i]);
      load[lightest] += weights[i];
    }
    return count;
  }
  const dynamicCasters = [], staticSlice = [];
  const shadowRender = function (lights, sc, cam) {
    restore();   // what occ took out of the main view may still cast a shadow into it
    if (this.autoUpdate === false && this.needsUpdate === false) return;
    if (!on.shadow || api.bypass || sc !== scene || !this.enabled || !lights.length || lights[0] !== sun || !groups.length) { if (ghost) ghost.shadow.intensity = 0; return origRender.call(this, ghost ? lights.filter(l => l !== ghost) : lights, sc, cam); }
    ensureMaps();
    const now = performance.now(), tx = sun.target.position, sx = sun.position.x - tx.x, sy = sun.position.y - tx.y, sz = sun.position.z - tx.z;
    const moved = !poseReady || Math.hypot(tx.x - pose.x, tx.z - pose.z) > MOVE;
    const fading = now - fadeT0 < FADE;
    const turned = poseReady && !fading && (sx * pose.dx + sy * pose.dy + sz * pose.dz) / (Math.hypot(sx, sy, sz) * Math.hypot(pose.dx, pose.dy, pose.dz)) < ANG;   // (a turn waits for the last fade to end)
    if (!job && (moved || turned || (staticsDirty && now - lastRefresh > MAXAGE))) {
      job = { n: 0, pose: {}, first: true, turn: !poseReady || turned };
      if (job.turn) snapped(job.pose, tx.x, tx.y, tx.z, sx, sy, sz); else snapped(job.pose, tx.x, tx.y, tx.z, pose.dx, pose.dy, pose.dz);
      setLight(pendLight, job.pose);
      collectStatics(); job.count = scheduleStatics(); staticsDirty = false; st.statics = statics.length; lastRefresh = now;
    }
    const clear = renderer.clear;
    if (job) {   // a slice of the static casters into the map that is on its way; the very first map, or a jump, is drawn whole
      if (job.first) pendLight.shadow.updateMatrices(pendLight);
      const lightPlanes = pendLight.shadow.getFrustum();
      staticSlice.length = 0;
      for (const source of slices[job.n++]) {
        const caster = shadowPropCell(source, lightPlanes);
        if (caster) staticSlice.push(caster);
      }
      staGroup.children = staticSlice;
      if (!job.first) renderer.clear = noop;
      origRender.call(this, [pendLight], staGroup, cam);
      renderer.clear = clear; job.first = false;
      if (job.n >= job.count) {
        if (ghost && job.turn && poseReady && Math.abs(job.pose.x - pose.x) < MOVE * 4 && Math.abs(job.pose.z - pose.z) < MOVE * 4) {   // the sun turned: the map it replaces fades out (not after a teleport)
          const r = oldStaticRT; oldStaticRT = staticRT; staticRT = pendRT; pendRT = r; Object.assign(oldPose, pose); setLight(oldLight, oldPose); fadeT0 = now; st.fades = (st.fades || 0) + 1;
        } else { const r = staticRT; staticRT = pendRT; pendRT = r; }
        pendLight.shadow.map = pendRT; Object.assign(pose, job.pose); setLight(liveLight, pose); poseReady = true; job = null; st.refreshes++;
      }
    }
    if (!poseReady) return;
    // the static map, then what moves on top of it
    const P = renderer.properties, S = renderer.state;
    S.setScissorTest(false);
    S.bindFramebuffer(gl.READ_FRAMEBUFFER, P.get(staticRT).__webglFramebuffer);
    S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.get(liveRT).__webglFramebuffer);
    gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    S.bindFramebuffer(gl.READ_FRAMEBUFFER, null); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    // Pool sizes change every frame. Three still runs material setup for a
    // zero-count draw. Keep groups intact, including any off-camera casters.
    dynamicCasters.length = 0;
    for (let i = 0; i < always.length; i++) {
      const o = always[i];
      if (!o.visible) continue;
      if (!o.children.length && ((!o.castShadow && this.type !== THREE.VSMShadowMap) ||
          (o.isInstancedMesh && o.count === 0))) continue;
      dynamicCasters.push(o);
    }
    dynGroup.children = dynamicCasters;
    renderer.clear = noop;
    origRender.call(this, [liveLight], dynGroup, cam);
    renderer.clear = clear;
    if (!ghost) return;
    const w = 1 - (performance.now() - fadeT0) / FADE;
    ghost.shadow.intensity = w > 0 ? w * w * (3 - 2 * w) : 0;   // the old map's share, eased
    if (w <= 0) return;
    S.bindFramebuffer(gl.READ_FRAMEBUFFER, P.get(oldStaticRT).__webglFramebuffer);
    S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.get(oldLiveRT).__webglFramebuffer);
    gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    S.bindFramebuffer(gl.READ_FRAMEBUFFER, null); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    ghost.shadow.needsUpdate = true; renderer.clear = noop;
    origRender.call(this, [oldLight], dynGroup, cam);   // what moves, in the old map too, or the cars' shadows would pale while it fades
    renderer.clear = clear;
  };

  const hookShadows = () => { origRender = renderer.shadowMap.render; renderer.shadowMap.render = shadowRender; };
  hookShadows();
  // A lost GL context takes the render targets with it (phones can do this when the app goes to the background) and three comes back with a new shadow map object: hook it again, the maps start over.
  renderer.domElement.addEventListener('webglcontextrestored', () => { contextLost(); lightsByView = viewLights(renderer.info); staticDraw.reset(); hookShadows(); liveRT = staticRT = pendRT = oldStaticRT = oldLiveRT = null; sun.shadow.map = null; pendLight.shadow.map = null; if (ghost) { ghost.shadow.map = null; ghost.shadow.intensity = 0; } size = 0; poseReady = false; job = null; fadeT0 = -1e9; staticsDirty = true; });

  const api = {
    bypass: false,   // set by the bench: one render exactly as without this module (the whole scene, three's own shadow pass)
    linearShadows: false,   // compare with the original equal-object slices
    wholeVehicles: false,
    wholeTrees: false,   // compare against complete tree cells at the same camera
    wholeInstances: false, instances: batches.stats,
    wholeFacing: false,   // set by the bench: draw the walls that face away too
    wholeParts: false,   // set by the bench: draw every part of a mesh sorted by part
    parts: on,
    draw,   // the draw path's switches, live: game.lean.draw.quick = false
    stats: () => ({ ...st, subs: st_.subs, subPending: subQueue.length }),
    trackHidden: false, hiddenNow,
    debug: { recN, recD, recS, grids, leaves: () => leaves, always: () => always, pose, view: () => ({ X, fanOK, camY, sTop, sBot }) },
  };
  return api;
}
