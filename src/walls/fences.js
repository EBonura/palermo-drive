import { strike, tickBreakables, detach } from './breakables.js';
import { openGates } from '../walls/gate-openings.js';
import { setCrest } from './clearance.js';
// Walls and fences of the world tiles (tile.fences from tools/fences.py: OSM barrier ways and the Regione Siciliana CTR walls).
//
//   * walls (kinds w wall, d dry-stone, r retaining, c city wall, j concrete barrier, h hedge): one merged mesh per tile with one shared material (src/walls/wall-tex.js: a texture array,
//     a layer per kind, uvs in real metres). Their pieces go into the wall grid, so cars, traffic and pedestrians all stop at them. Retaining walls read their height off the ground
//     on both sides. Walls break in 4 m pieces, like fences, above a speed that grows with the mass (see `breakSpeed`): hedges, dry-stone and garden walls easily, a concrete barrier
//     only when hit hard, a retaining wall only when it holds up almost no ground (under 0.8 m of difference between its two sides). Walls that hold up ground, city walls and the
//     walls of buildings and landmarks stay solid. The speed counts the glancing part too (`effective`), so a scrape along a wall at speed breaks it. A broken piece's quads are
//     collapsed in the tile mesh and flying chunks (the same texture, the same colour) or a puff of leaves and clumps take its place; the gap stays for the session.
//   * fences (f, g guard rail): 2.5 m panels in one instanced mesh per tile (seven styles in an alpha-tested array), also in the
//     wall grid, tagged with their panel (seg.fn). A car that meets one at breakSpeed or more (the sphere and classic collide() ask
//     hooks.breakFence before pushing back) smashes it: the panel flies off as a spinning piece, the gap stays for the rest of the session (the
//     `broken` set survives a tile being unloaded and loaded again). Slower, a fence is a wall.
//   * street walls (kinds x worn plaster, n lime wash, s rough stone, q block, p hoarding, o and m old rubble and render grown over, and w or n with a `rail` on top): the fences within 8 m of a carriageway are re-read by src/walls/fence-walls.js (and the mapped walls beside a street or a fast road finished by their surroundings) and arrive
//     here as walls carrying `fence`; they sit on the same 2.5 m pieces on the same line, break at the speed the fence did and push the car back as it did. A rail on a low wall is a panel of
//     the tile batch that goes with its piece. ?nostreetwalls draws the fences as mapped.
//   * named stretches (src/walls/wall-looks.js): a few lines whose real look is known from photos (balustrades, low walls with railings, open fences). Only what is drawn differs: the
//     pieces collide and break as the map's own. The extra stone and planting go into the wall mesh and the panels into the tile's shared panel batch.
// Everything is baked at full detail only (like the building walls); the walls and panels take two calls per tile at most, plus any gantry signs.
import * as THREE from 'three';
import { compactIds, compactUnit16 } from '../render/compact.js';
import { Buf, Grow, groundY, hooks, rasterMaskIter } from '../core/core.js';
import { sliceOver } from '../core/slice.js';
import { wallMaterial, wallTextureSteps, LAYER } from './wall-tex.js';
import { roadsideWalls } from './fence-walls.js';
import { placeWallsIter } from './wall-place.js';
import { dressWalls } from './wall-looks.js';
import { addExtraWalls } from './wall-looks-sud.js';
import { expresswayRails, isFastRoad } from '../roads/expressway.js';
import { buildSigns } from '../roads/direction-signs.js';
import { sfx } from '../audio/sfx.js';
import { PANEL, STYLES, panelMesh } from './fence-panels.js';

const BREAK_SPEED = 2.6, MAX_PANELS = 1400, MAX_RAILS = 2400, POOL = 10;
const EX_BREAK = 5;       // m/s (effective): the rails the fast-road rule builds (src/roads/expressway.js: the median and the sides of Viale Regione Siciliana and the like) give way to a firm push, so a player can cross from one carriageway to the other
const GUARD_BREAK = 15;   // m/s (effective, see breakFence): a steel guard rail holds a scrape and a bump, and gives way to a car that hits it head on at about 55 km/h or more
const KIND = {
  w: { th: 0.35, col: ['#d6caa8', '#cdbe98', '#c4b594', '#ddd2b6', '#c9bba0', '#d3c3a4'] },
  d: { th: 0.55, col: ['#b0a995', '#a39c88', '#b5ae98', '#9f9985'] },
  r: { th: 0.5, col: ['#b4afa2', '#a8a396', '#bcb6a6', '#a29d90'] },
  c: { th: 1.3, col: ['#d6bd8e', '#cdb486', '#dcc597'] },
  j: { th: 0.55, col: ['#c2c0b6', '#b8b6ac'] },
  h: { th: 0.95, col: ['#4c6b34', '#44622f', '#55723a', '#3e5c2d'] },   // hedges: leafy clumps (the texture), a green block
  k: { th: 0.45, col: ['#d9c79f', '#d2bf94', '#ddcca6', '#cfbb90'] },   // the tufa kerb round a lawn bed in a square or a park, knee high (src/walls/wall-place.js; Piazza Magione), on the big tufa blocks of the city wall layer
  // the street walls that replace the mapped fences beside a carriageway (src/walls/fence-walls.js); they carry `fence`, so they collide and break as the fence did
  x: { th: 0.35, col: ['#e2dccd', '#d6cdb6', '#cfc8b8', '#dcd0b4', '#c9c3b4', '#e6ddc8', '#d3bfa0'] },        // worn plaster: patched, posters, tags
  s: { th: 0.5, col: ['#bcb39d', '#c8bea5', '#aca38d', '#d0c7ae', '#b6a98d'] },                    // rough stone (the rubble layer, at any height)
  q: { th: 0.22, col: ['#cbc8bd', '#bfbcb2', '#d2cfc4', '#b7b4aa'] },                              // precast concrete or bare block (the concrete layer)
  n: { th: 0.3, col: ['#ece6d6', '#e4dac0', '#e8d9c4', '#dcc9a8', '#e6d3cb', '#d8d4c4', '#e9dfa8'] },        // lime wash, plain: village, garden and parapet walls (no fallen patch)
  o: { th: 0.5, col: ['#d6d0bc', '#cdc7b2', '#ddd6c0', '#c6c1ae', '#d2c9b0'] },                    // old rubble grown over (moss and ivy are in the texture, so the colours stay near neutral)
  m: { th: 0.3, col: ['#d8d4c6', '#cfcab8', '#e0d9c4', '#c9c6ba'] },                               // old render, grey and mossy
  v: { th: 0.4, col: ['#ffffff', '#f6f6f0', '#eef0e8', '#f8f4ea'] },   // villa wall: hedge over a stone plinth (the texture carries the colours)
  u: { th: 0.4, col: ['#ffffff', '#f8f6ee', '#f2f2ea'] },   // the same hedge on a cream plaster plinth
  b: { th: 0.22, col: ['#ffffff', '#f6f2e6', '#fbf9f0', '#efeadb'] },   // an industrial estate's plot wall: cream block panels between white pilasters (the texture carries the colours)
  p: { th: 0.1, col: ['#8a9a86', '#b8b2a0', '#7f8c9a', '#a8654b', '#93928b', '#c9c1a8'] },       // hoarding: faded green, cream, blue-grey, rust, grey, beige
};
const LAYER_OF = { s: LAYER.r, q: LAYER.j, k: LAYER.c };   // kinds that borrow a texture layer
// the speed (m/s, effective, see below) at which a piece breaks. Hedge lightest, dry-stone and a low wall next, a taller wall more, a concrete barrier the most; a retaining wall that holds up
// real ground (a drop of 0.8 m or more between its two sides) and a city wall do not break at all (0)
const breakSpeed = (k, h, drop) => k === 'h' ? 1.8 : k === 'd' ? 3.6 : k === 'w' ? (h < 1.6 ? 4.0 : h < 2.2 ? 5.2 : 6.6) : k === 'r' ? (drop < 0.8 ? 5.4 : 0) : k === 'j' ? 9.0 : 0;
const HOLDS = 0.8;   // metres of ground between the two sides of a retaining wall that make it hold something up
const LOSS = { hedge: 0.12, low: 0.26, wall: 0.38, barrier: 0.5 };            // share of the closing speed the car loses to a broken piece
const rnd01 = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

let wallGrid = null, root = null;
const broken = new Set();          // ids of smashed panels, for the session
export function initFences({ wall, scene }) { wallGrid = wall; root = scene; }

const flyers = [];                 // { st, x, y, z, vx, vy, vz, yaw, wy, tilt, wt, len, h, age }
let debris = null;
const styleCounts = new Uint8Array(STYLES.length);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function setFinish(mesh, i, f) {
  // A slightly warmer, aged finish on hillside steel. Key brightness to the
  // piece's position, so a broken neighbour never repaints the whole row.
  const tint = ((f.x * 41 + f.z * 23) | 0) & 15;
  const wear = f.st === 3 || f.st === 4 ? Math.min(180, Math.max(0, f.y)) : 0;
  mesh.instanceColor.setXYZ(i, f.st, 120 + tint, wear);
}
function writeFlyers() {
  if (!debris) {
    debris = panelMesh(POOL * 3);
    debris.frustumCulled = false; debris.name = 'fence_debris_panels';
    root.add(debris);
  }
  styleCounts.fill(0);
  let n = 0, changed = false;
  for (const f of flyers) {
    if (styleCounts[f.st]++ >= POOL) continue;
    _e.set(f.tilt, f.yaw, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(f.x, f.y, f.z); _s.set(f.len / PANEL, f.h, 1);
    debris.setMatrixAt(n, _m.compose(_p, _q, _s));
    if (f.slot !== n) {
      debris.instanceColor.setXYZ(n, f.st, f.tint, f.wear);
      changed = true; f.slot = n;
    }
    n++;
  }
  if (changed) debris.instanceColor.needsUpdate = true;
  publishDebris(debris, n);
}
// Only the prefix through the last live slot is needed. Replace the pending
// range because several physics steps can precede a single render.
function publishDebris(mesh, n) {
  mesh.count = n;
  mesh.visible = n > 0;
  if (!n) return;
  const a = mesh.instanceMatrix;
  a.clearUpdateRanges();
  a.addUpdateRange(0, n * a.itemSize);
  a.needsUpdate = true;
}
// chunks of a broken wall and leaves of a broken hedge: two small instanced pools shared by the whole world
const CH = 150, LF = 240;
let chunkIM = null, leafIM = null;
const chunks = [], leafs = []; let chunkN = 0, leafN = 0;
let chunkLayer = null;
function debrisPools() {
  if (chunkIM) return;
  const g = new THREE.BoxGeometry(1, 1, 1), n = g.attributes.position.count, uv = g.attributes.uv, au = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { au[i * 2] = uv.getX(i) * 0.16; au[i * 2 + 1] = uv.getY(i) * 0.16; }   // a chunk shows a hand-sized piece of the layer
  g.setAttribute('aUv', new THREE.BufferAttribute(au, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  chunkLayer = new THREE.InstancedBufferAttribute(new Float32Array(CH), 1); g.setAttribute('aLayer', chunkLayer);
  g.deleteAttribute('uv');
  chunkIM = new THREE.InstancedMesh(g, wallMaterial(), CH); chunkIM.frustumCulled = false; chunkIM.name = 'wall_debris'; chunkIM.castShadow = false;
  leafIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), LF); leafIM.frustumCulled = false; leafIM.name = 'hedge_debris';
  for (const mesh of [chunkIM, leafIM]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    publishDebris(mesh, 0);
  }
  root.add(chunkIM); root.add(leafIM);
}
function spawnChunk(x, y, z, vx, vy, vz, sx, sy, sz, col, life, layer) {
  const i = chunkN++ % CH; chunks[i] = { i, x, y, z, vx, vy, vz, rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 12, wy: (Math.random() - 0.5) * 12, sx, sy, sz, age: 0, life, on: true };
  chunkIM.setColorAt(i, col); chunkIM.instanceColor.needsUpdate = true; chunkLayer.setX(i, layer); chunkLayer.needsUpdate = true;
}
function spawnLeaf(x, y, z, vx, vy, vz, s, col, life) {
  const i = leafN++ % LF; leafs[i] = { i, x, y, z, vx, vy, vz, rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 14, wy: (Math.random() - 0.5) * 14, s, age: 0, life, on: true };
  leafIM.setColorAt(i, col); leafIM.instanceColor.needsUpdate = true;
}
function stepDebris(dt) {
  if (!chunks.length && !leafs.length) return;
  let chunkEnd = 0, leafEnd = 0;
  for (const f of chunks) {
    if (!f.on) continue;
    f.age += dt; f.vy -= 9.8 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt; f.rx += f.wx * dt; f.ry += f.wy * dt;
    const g = groundY(f.x, f.z) + f.sy * 0.5;
    if (f.y < g) { f.y = g; f.vy *= -0.3; f.vx *= 0.65; f.vz *= 0.65; f.wx *= 0.5; f.wy *= 0.5; }
    if (f.age > f.life) { f.on = false; _m.makeScale(0, 0, 0); } else { _e.set(f.rx, f.ry, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(f.x, f.y, f.z); const k = Math.min(1, (f.life - f.age) * 2); _s.set(f.sx * k, f.sy * k, f.sz * k); _m.compose(_p, _q, _s); }
    if (f.on) chunkEnd = f.i + 1;
    chunkIM.setMatrixAt(f.i, _m);
  }
  for (const f of leafs) {
    if (!f.on) continue;
    f.age += dt; f.vy -= 4.5 * dt; f.vx *= 1 - 0.8 * dt; f.vz *= 1 - 0.8 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt; f.rx += f.wx * dt; f.ry += f.wy * dt;
    const g = groundY(f.x, f.z) + 0.03;
    if (f.y < g) { f.y = g; f.vy = 0; f.vx *= 0.6; f.vz *= 0.6; f.wx *= 0.4; f.wy *= 0.4; }
    if (f.age > f.life) { f.on = false; _m.makeScale(0, 0, 0); } else { _e.set(f.rx, f.ry, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(f.x, f.y, f.z); const k = Math.min(1, (f.life - f.age) * 2); _s.set(f.s * k, f.s * k, f.s * k); _m.compose(_p, _q, _s); }
    if (f.on) leafEnd = f.i + 1;
    leafIM.setMatrixAt(f.i, _m);
  }
  // Keep ring order and matching colours/layers until the pool empties.
  // Expired interior slots were zeroed above. Start the next burst at zero.
  publishDebris(chunkIM, chunkEnd);
  publishDebris(leafIM, leafEnd);
  if (!chunkEnd) chunks.length = chunkN = 0;
  if (!leafEnd) leafs.length = leafN = 0;
}
export function tickFences(dt) {
  tickBreakables(dt);
  stepDebris(dt);
  if (!flyers.length) return;
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i];
    f.age += dt; f.vy -= 9.8 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt;
    f.yaw += f.wy * dt; f.tilt += f.wt * dt;
    const g = groundY(f.x, f.z);
    if (f.y < g + 0.05) { f.y = g + 0.05; f.vy *= -0.25; f.vx *= 0.7; f.vz *= 0.7; f.wy *= 0.6; f.wt *= 0.5; if (f.tilt > 1.4) f.tilt = 1.5; }
    if (f.age > 6) flyers.splice(i, 1);
  }
  writeFlyers();
}

// a broken wall piece or hedge piece: the quads are collapsed in the tile mesh, chunks or leaves fly
const LEAFCOL = ['#4a7a30', '#5f8a3a', '#7aa04a', '#3f6a2a'].map(h => new THREE.Color(h));
const HEDGECOL = ['#4c6b34', '#44622f', '#55723a', '#3e5c2d'].map(h => new THREE.Color(h));   // the hedge's own greens, for the chunks (the leaf texture lightens them as on the wall)
function collapsePanel(m, index) {
  _m.makeScale(0, 0, 0);
  m.setMatrixAt(index, _m);
  const a = m.instanceMatrix;
  a.addUpdateRange(index * a.itemSize, a.itemSize);
  a.needsUpdate = true;
}
// The two buried ends at every joint are absent from the index buffer.
// On impact, use the fallen section's two spent side quads for the exposed
// ends. Each end still belongs to its standing neighbour, so taking out a
// second section automatically removes the first reveal too.
function collapseWall(g, f) {
  const pos = g.attributes.position;
  for (let i = f.v0; i < f.v1; i++) pos.setXYZ(i, f.x, f.y, f.z);
  pos.addUpdateRange(f.v0 * pos.itemSize, (f.v1 - f.v0) * pos.itemSize);
  pos.needsUpdate = true;
  if (f.leftEnd < 0 && f.rightEnd < 0) return;
  const index = g.index;
  const reveal = (i, v) => {
    if (v < 0) return;
    const dst = index.array;
    dst[i] = dst[i+3] = v;
    dst[i+1] = v+1;
    dst[i+2] = dst[i+4] = v+2;
    dst[i+5] = v+3;
  };
  reveal(f.firstIndex, f.leftEnd);
  reveal(f.firstIndex + 6, f.rightEnd);
  index.addUpdateRange(f.firstIndex, 12);
  index.needsUpdate = true;
}
function breakWall(f, vs, nx, nz, car, vsIn) {
  f.gone = true; broken.add(f.id);
  const m = f.tile && f.tile.wall;
  if (m && f.v1 > f.v0) collapseWall(m.geometry, f);
  if (f.rails) for (const q of f.rails) {
    const rail = f.tile && f.tile.panels;
    if (rail) collapsePanel(rail, q.i);
    q.gone = true;
  }
  debrisPools();
  const k = 2 + vs * 0.45, hedge = f.kind === 'hedge', n = hedge ? 5 : 9;
  for (let q = 0; q < n; q++) {   // chunks (a hedge: green clumps of twigs)
    const t = (q + Math.random()) / n - 0.5, x = f.x + f.dx * t * f.len, z = f.z + f.dz * t * f.len, y = f.y + 0.2 + Math.random() * Math.max(0.5, f.h - 0.3), sz = hedge ? 0.5 + Math.random() * 0.5 : 0.22 + Math.random() * 0.4;
    const col = (hedge ? HEDGECOL[(Math.random() * 4) | 0] : f.col).clone().multiplyScalar(0.85 + Math.random() * 0.25);
    spawnChunk(x, y, z, -nx * k * (0.4 + Math.random() * 0.8) + car.vx * 0.35 + (Math.random() - 0.5) * 3, 2 + Math.random() * 4 + vs * 0.15, -nz * k * (0.4 + Math.random() * 0.8) + car.vz * 0.35 + (Math.random() - 0.5) * 3,
      sz * (0.8 + Math.random() * 0.6), sz * (0.6 + Math.random() * 0.6), sz * (0.8 + Math.random() * 0.6), col, hedge ? 3.2 + Math.random() * 1.5 : 3.8 + Math.random() * 2, f.layer);
  }
  if (hedge) for (let q = 0; q < 26; q++) {   // a puff of leaves
    const t = Math.random() - 0.5, x = f.x + f.dx * t * f.len, z = f.z + f.dz * t * f.len;
    spawnLeaf(x, f.y + 0.3 + Math.random() * f.h, z, -nx * k * Math.random() * 0.7 + (Math.random() - 0.5) * 4, 1 + Math.random() * 3.5, -nz * k * Math.random() * 0.7 + (Math.random() - 0.5) * 4, 0.22 + Math.random() * 0.2, LEAFCOL[(Math.random() * 4) | 0], 2.4 + Math.random() * 2);
  }
  else for (let q = 0; q < 8; q++) {   // and dust-coloured flakes
    spawnLeaf(f.x + (Math.random() - 0.5) * f.len, f.y + Math.random() * f.h, f.z + (Math.random() - 0.5) * f.len, -nx * k * Math.random() * 0.5 + (Math.random() - 0.5) * 3, 0.5 + Math.random() * 2.5, -nz * k * Math.random() * 0.5 + (Math.random() - 0.5) * 3, 0.14 + Math.random() * 0.14, f.col, 1.4 + Math.random());
  }
  if (f.fence) { car.vx += nx * vs * 0.22; car.vz += nz * vs * 0.22; }   // a street wall that was a fence: the same little push-back as a smashed panel
  else {
    const loss = LOSS[f.kind];
    const sp0 = Math.hypot(car.vx, car.vz), share = sp0 > 0.1 ? Math.min(1, Math.max(0.3, vsIn / sp0 + 0.25)) : 1;   // a square hit costs the full share of the speed, a scrape less
    car.vx *= 1 - loss * share; car.vz *= 1 - loss * share;
  }
  if (car.vf !== undefined) car.vf = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th);
  try { dispatchEvent(new CustomEvent('pd-fence', { detail: { x: f.x, z: f.z, kind: f.fence ? 'fence' : f.kind === 'hedge' ? 'hedge' : 'wall' } })); } catch (e) { /* no events */ }
}

// ---------- the collision hook ----------
// seg: a wall-grid segment carrying .fn (its panel); vs: the car's speed into it (m/s); (nx, nz): from the wall to the car.
function breakFence(seg, vs, nx, nz, car) {
  const f = seg.fn; if (!f || f.gone) return false;
  // effective speed: the speed into the wall plus part of the speed along it (a scrape at speed breaks a piece; a head-on hit counts in full)
  const sp2 = car.vx * car.vx + car.vz * car.vz, vt = Math.sqrt(Math.max(0, sp2 - vs * vs)), eff = Math.hypot(vs, 0.55 * vt);
  if (eff < (f.thr || BREAK_SPEED)) return false;
  if (f.edges) {
    strike(f, car, nx, nz, vs);
    sfx(f.kind === 'cabin' ? 'crunch' : ['cone','parasol','lounger'].includes(f.kind) ? 'tock' : 'metal-rail', Math.min(1, .35 + vs/14));
    return true;
  }
  const vsIn = vs; vs = Math.max(vs, eff * 0.8);   // the debris flies as if hit at about the effective speed
  if (f.wk) { seg[0] = seg[1] = seg[2] = seg[3] = 1e7; breakWall(f, vs, nx, nz, car, vsIn); return true; }   // a garden wall or a hedge piece (below)
  f.gone = true; broken.add(f.id);
  seg[0] = seg[1] = seg[2] = seg[3] = 1e7;                       // out of every query: the gap stays open
  if (f.tile) collapsePanel(f.tile.panels, f.i);
  const sp = Math.hypot(car.vx, car.vz);
  const finish = f.tile?.panels?.instanceColor;
  flyers.push({ st: f.st, tint: finish?.getY(f.i) ?? 128, wear: finish?.getZ(f.i) ?? 0, x: f.x, y: f.y, z: f.z, vx: -nx * (2.5 + vs * 0.5) + car.vx * 0.35, vz: -nz * (2.5 + vs * 0.5) + car.vz * 0.35, vy: 3 + Math.min(5, vs * 0.45),
    yaw: f.yaw, wy: (rnd01(f.x, f.z) - 0.5) * 9, tilt: 0, wt: 3 + sp * 0.2, len: f.len, h: f.h, age: 0 });
  if (flyers.length > POOL * 3) flyers.shift();
  car.vx += nx * vs * 0.22; car.vz += nz * vs * 0.22;            // the panel takes a little speed with it
  if (car.vf !== undefined) car.vf = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th);
  if (f.st !== 1) sfx('metal-rail', Math.min(1.2, Math.max(0.35, 0.35 + vsIn / 14)));   // a railing, a mesh fence or a guard rail rings (the wooden fence stays quiet: it has no recording); louder with the speed of the blow, as in src/props/props.js
  try { dispatchEvent(new CustomEvent('pd-fence', { detail: { x: f.x, z: f.z, kind: 'fence' } })); } catch (e) { /* no events */ }
  return true;
}
hooks.breakFence = breakFence;
hooks.tick = tickFences;

// ---------- building a tile ----------
const hh = Math.hypot;
// a wall or fence that runs into a tunnel's open cutting (src/roads/bridges.js) stood on the ground the cutting took away: it was drawn from the top of the
// retaining wall down to the floor, a tilted slab. It keeps the parts outside the cutting. Nor does one stand on the road of a bridge at ground level (bridges.js inLane).
function outOfCuts(r) {
  const pts = resample(r.p, 1), runs = []; let run = [];
  for (const q of pts) { if (hooks.inCut(q[0], q[1]) || (hooks.inLane && hooks.inLane(q[0], q[1]))) { if (run.length >= 4) runs.push(run); run = []; } else run.push(q[0], q[1]); }
  if (run.length === pts.length * 2) return [r];
  if (run.length >= 4) runs.push(run);
  return runs.map(p => ({ ...r, p }));
}
const stepOf = r => r.k === 'f' || r.k === 'g' || r.fence ? PANEL : 4;   // the length of the pieces a record is built in
function resample(p, step) { // flat polyline -> points about `step` apart (at most 20 % longer), keeping the corners
  const out = [[p[0], p[1]]];
  for (let k = 2; k < p.length; k += 2) {
    const ax = p[k - 2], az = p[k - 1], bx = p[k], bz = p[k + 1], n = Math.max(1, Math.round(hh(bx - ax, bz - az) / step));
    for (let i = 1; i <= n; i++) out.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
  }
  return out;
}

// the wall mesh: Buf plus a texture layer per vertex; uvs are in layer units (src/walls/wall-tex.js), attributes aUv and aLayer
class WBuf extends Buf {
  constructor() { super(); this.ly = new Grow(); this.layer = 0; this.indices = new Grow(); }
  v(x, y, z, nx, ny, nz, col, u, w, k) { super.v(x, y, z, nx, ny, nz, col, u, w, k); this.ly.push(this.layer); }
  // Share the two corners of a face's diagonal, never vertices across
  // faces or pieces. Breaking one piece still collapses its own [v0,v1).
  quad() {
    const i = this.ly.length - 4;
    this.indices.push3(i, i + 1, i + 2);
    this.indices.push3(i, i + 2, i + 3);
  }
  tri() {
    const i = this.ly.length - 3;
    this.indices.push3(i, i + 1, i + 2);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    // Positions stay writable at full precision for breakage. Pack static
    // channels directly from the grow buffers without an extra float copy.
    const normal = new Int8Array(this.n.length);
    for (let i=0;i<normal.length;i++) normal[i]=Math.round(this.n.a[i]*127);
    const src=this.c.a.subarray(0,this.c.length), colors=compactUnit16(src,false);
    g.setAttribute('position', new THREE.BufferAttribute(this.p.done(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(colors===src ? this.c.done() : colors, 3, colors!==src));
    g.setAttribute('aUv', new THREE.BufferAttribute(this.uv.done(), 2)); g.setAttribute('aLayer', new THREE.BufferAttribute(compactIds(this.ly.done()), 1));
    const Index = this.ly.length < 65536 ? Uint16Array : Uint32Array;
    g.setIndex(new THREE.BufferAttribute(new Index(this.indices.a.subarray(0, this.indices.length)), 1));
    return new THREE.Mesh(g, mat);
  }
}
// Fontana Pretoria: OSM maps the fountain's precinct as two walls, and the bake gives a wall a plausible 2.5 m, which hid the whole fountain from a piazza eye. The real precinct is low, with the iron railing inside it
// that src/landmarks/landmarks.js builds. So these two are drawn 0.45 m high (vh); the break threshold still uses the original record.
const PRETORIA = [71.5, 25.8, 26];
const lowPrecinct = r => r.k === 'w' && r.h > 2 && r.p.every((v, i) => i % 2 || Math.hypot(v - PRETORIA[0], r.p[i + 1] - PRETORIA[1]) < PRETORIA[2]) ? { ...r, vh: 0.45 } : r;
// ---------- the stone and planting of a named stretch (src/walls/wall-looks.js), into the wall mesh ----------
// an upright box of the texture layer `ly` along the unit direction (ux, uz): half length hl, half width hw, from y0 to y1; four sides, and the top when asked
function block(B, ly, cx, cz, ux, uz, hl, hw, y0, y1, col, top = true, foot = 0.85) {
  B.layer = ly.i;
  const side = (nx, nz, out, half) => {
    const dx = nz, dz = -nx, x = cx + nx * out, z = cz + nz * out;
    for (const [e, up] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) B.v(x + dx * e * half, up ? y1 : y0, z + dz * e * half, nx, 0, nz, col, e * half / ly.pw, up ? 0 : (y1 - y0) / ly.ph, up ? 1 : foot);
    B.quad();
  };
  side(-uz, ux, hw, hl); side(uz, -ux, hw, hl); side(ux, uz, hl, hw); side(-ux, -uz, hl, hw);
  if (top) {
    for (const [e, s] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { const x = cx + ux * e * hl - uz * s * hw, z = cz + uz * e * hl + ux * s * hw; B.v(x, y1, z, 0, 1, 0, col, x / ly.pw, z / ly.ph, 1.08); }
    B.quad();
  }
}
const BUSH = ['#58763a', '#4a6a30', '#6a8242', '#51703a'].map(h => new THREE.Color(h));
function bush(B, x, y, z, r, col) {   // a squat six sided clump: 30 triangles
  const rings = [[0.75, -0.08], [1, 0.34], [0.62, 0.7]], at = (k, i) => { const a = i / 6 * Math.PI * 2, [q, h] = rings[k]; return [x + Math.cos(a) * r * q, y + h * r * 1.35, z + Math.sin(a) * r * q, Math.cos(a), Math.sin(a), h]; };
  const put = (p, ny) => B.v(p[0], p[1], p[2], p[3] * (1 - ny), ny, p[4] * (1 - ny), col, (p[0] + p[2]) / 1.2, -p[1] / 1.2, 0.75 + p[5] * 0.45);
  for (let i = 0; i < 6; i++) {
    for (let k = 0; k < 2; k++) {
      put(at(k, i + 1), k * 0.25); put(at(k, i), k * 0.25);
      put(at(k + 1, i), (k + 1) * 0.25); put(at(k + 1, i + 1), (k + 1) * 0.25);
      B.quad();
    }
    put(at(2, i + 1), 0.7); put(at(2, i), 0.7); put([x, y + r * 1.12, z, 0, 0, 1], 1); B.tri();
  }
}
// The coping and balustrade rail follow both end heights and the same
// mitres as the wall. Horizontal blocks separated on inclined streets.
function coping(B, a, b, ux, uz, half, bottom, top, col) {
  const ly = LAYER.cap;
  B.layer = ly.i;
  const v = (e, sign, h, nx, ny, nz, shade) => {
    const x = e.x + sign * half * e.nx, z = e.z + sign * half * e.nz;
    B.v(x, e.y1 + h, z, nx, ny, nz, col, (ny ? x : e.s) / ly.pw, (ny ? z : top - h) / ly.ph, shade);
  };
  for (const sign of [1,-1]) {
    const side = (e,h,k) => v(e,sign,h,-uz*sign,0,ux*sign,k);
    const l = sign > 0 ? a : b, r = sign > 0 ? b : a;
    side(l,bottom,.67); side(r,bottom,.67); side(r,top,1); side(l,top,1); B.quad();
    const end = (s,h,k) => v(r,s,h,ux*sign,0,uz*sign,k);
    end(sign,bottom,.67); end(-sign,bottom,.67); end(-sign,top,1); end(sign,top,1); B.quad();
  }
  const n = (e,s) => v(e,s,top,0,1,0,1.08);
  n(a,1); n(b,1); n(b,-1); n(a,-1); B.quad();
}
// what stands on and round one piece a-b of a stretch with the look L: a coping, a balustrade, pillars, a bush
function dressing(B, L, a, b, i, last, col) {
  const dx = b.x - a.x, dz = b.z - a.z, len = hh(dx, dz); if (len < 0.3) return;
  const ux = dx / len, uz = dz / len, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
  const along = t => [a.x + dx * t, a.z + dz * t, a.y1 + (b.y1 - a.y1) * t];
  if (L.coping) coping(B, a, b, ux, uz, L.th / 2 + .07, -.02, .13, new THREE.Color(L.coping));
  if (L.balus) {   // balusters under a coping
    const n = Math.max(2, Math.round(len / 0.44)), h = L.balus.h - 0.16;
    for (let k = 0; k < n; k++) { const [x, z, y] = along((k + 0.5) / n); block(B, LAYER.cap, x, z, ux, uz, 0.08, 0.1, y - 0.02, y + h, col, false); }
    coping(B, a, b, ux, uz, L.th / 2 + .04, h, L.balus.h, col);
  }
  if (L.pier) {
    const p = L.pier, ends = []; if (i % p.every === 0) ends.push(a); if (i === last) ends.push(b);
    for (const e of ends) {
      const g = groundY(e.x, e.z), w = p.w / 2;
      block(B, LAYER[L.ly], e.x, e.z, ux, uz, w, w, g - 0.45, g + p.h, col, false, 0.76);
      block(B, LAYER.cap, e.x, e.z, ux, uz, w + 0.07, w + 0.07, g + p.h, g + p.h + 0.12, col); block(B, LAYER.cap, e.x, e.z, ux, uz, w * 0.5, w * 0.5, g + p.h + 0.12, g + p.h + 0.28, col);
    }
  }
  if (L.shrub && rnd01(mx, mz) < L.shrub.share) {
    const t = 0.25 + 0.5 * rnd01(mz, mx), [x, z, y] = along(t), r = 0.45 + 0.3 * rnd01(x * 1.7, z * 0.6);
    B.layer = LAYER.h.i; bush(B, x, y - 0.05, z, r, BUSH[(rnd01(z, x * 2.3) * BUSH.length) | 0]);
  }
}
const OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nofences');   // ?nofences: debug, the world as it was before walls and fences
const NOROAD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nostreetwalls');   // ?nostreetwalls: debug, the fences beside a street as mapped
const RETAIN_MAX = 6;   // m, the tallest face a retaining wall is drawn with (the city walls are 7 m; a road cutting wall higher than that is the hillside, not masonry)
// walls baked from a mapping that is wrong, until the tiles are baked again (tools/fences.py NOT_THERE drops them from then on): a wall is known by its kind and first point.
// OSM 288643769, a "city_wall" L 6.5 m high across Piazza Vittorio Emanuele Orlando in front of the tribunale (the owner, 9 Dec 2026: not there)
const NOT_THERE = [['c', -882.5, -382.9]];
const notThere = r => r.p && NOT_THERE.some(([k, x, z]) => r.k === k && Math.abs(r.p[0] - x) < 0.3 && Math.abs(r.p[1] - z) < 0.3);
export function* buildFences(list, key, ctx) {   // ctx: the tile's roads and buildings, to tell the fences beside a street (src/walls/fence-walls.js)
  if (!wallGrid || OFF) return null;
  if (list) list = list.filter(r => !notThere(r));
  if (ctx && ctx.streets && ctx.streets.aoi && ctx.roads && ctx.roads.some(r => isFastRoad(r) || r.k === 'primary_link')) yield* rasterMaskIter([ctx.streets.asphalt || []], ctx.streets.aoi, 2);   // (so that the rules below find it done)
  if (ctx) list = yield* placeWallsIter(list, ctx, undefined, sliceOver, key);   // the survey's walls where they really stand: bed borders in squares and parks low, walls mid-pavement and loose stubs out (src/walls/wall-place.js)
  list = openGates(list, key);
  if (sliceOver()) yield;
  const rails = ctx ? expresswayRails(ctx, list) : [];   // the guard rails of the fast roads, by rule (src/roads/expressway.js); asked first, so a mapped wall beside a fast road knows whether a rail already stands there
  if (sliceOver()) yield;
  if (ctx && !NOROAD && list && list.length) list = yield* roadsideWalls(list, ctx.er && ctx.roads ? ctx.roads.concat(ctx.er) : ctx.roads, ctx.buildings, ctx.tram, ctx.areas, rails);   // er: the neighbours' roads just past the tile's edge (tools/tiles.py EDGE_REACH), read by these rules only
  yield;
  if (rails.length) list = (list || []).concat(rails);
  list = addExtraWalls(list, key);   // walls the survey never mapped, traced from the photos (src/walls/wall-looks-sud.js)
  yield;
  const signs = ctx ? buildSigns(ctx) : null;   // direction signs and gantries of the motorways (src/roads/direction-signs.js)
  if ((!list || !list.length) && !signs) return null;
  list = (list || []).map(lowPrecinct);
  if (hooks.inCut) {
    const clipped = [];
    for (const r of list) {
      for (const piece of outOfCuts(r)) clipped.push(piece);
      if (sliceOver()) yield;
    }
    list = clipped;
  }
  list = dressWalls(list, r => resample(r.p, stepOf(r)));   // the named stretches with their real look (src/walls/wall-looks.js)
  yield* wallTextureSteps();   // the wall textures, a layer per step, the first time only
  const group = new THREE.Group(); group.name = 'fences';
  const wall = new WBuf(), panels = [], wallPieces = [];
  let nPanels = 0, nRail = 0, n = 0, nBreak = 0, nSolid = 0;
  const tk = 'f' + key;
  const addSeg = (ax, az, bx, bz, fn, h, a, b, posts) => {
    const s = [ax, az, bx, bz];
    if (fn) s.fn = fn;
    if (h) s.h = h;
    if (Number.isFinite(a) && Number.isFinite(b)) setCrest(s, a, b, posts);
    wallGrid.addSeg(tk, s, ax, az, bx, bz);
  };
  for (let li = 0; li < list.length; li++) {
    const r = list[li], pts = resample(r.p, stepOf(r));
    if (sliceOver()) yield;
    if (r.k === 'f' || r.k === 'g') {
      const st = r.k === 'g' ? (r.s >= 3 ? r.s : 3) : !r.s && r.h === 1.1 && r.p[0] > -2900 && r.p[0] < -2650 && r.p[1] > -1700 && r.p[1] < 1000 ? 5 : r.s || 0, rail = r.k === 'g';   // (5: the black arched railing of the Viale Regione Siciliana median, west)   // a guard rail is a W-beam, single unless it says double
      let previous, previousY;
      for (let i = 0; i + 1 < pts.length && (rail ? nRail < MAX_RAILS : nPanels < MAX_PANELS); i++) {
        const a = pts[i], b = pts[i + 1], len = hh(b[0] - a[0], b[1] - a[1]); if (len < 0.6) continue;
        const id = key + ':' + li + ':' + i; if (broken.has(id)) continue;
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
        // Consecutive pieces meet at one terrain sample. A skipped or
        // broken panel can interrupt the run, in which case read both.
        const ya = previous === a ? previousY : groundY(a[0], a[1]), yb = groundY(b[0], b[1]);
        previous = b; previousY = yb;
        const f = { id, st, x: mx, z: mz, y: (ya + yb) / 2 - 0.04, rise: yb - ya, yaw, len, h: r.h, i: panels.length, tile: null, gone: false };
        if (rail) { f.thr = r.ex ? EX_BREAK : GUARD_BREAK; nRail++; } else nPanels++;
        panels.push(f);
        addSeg(a[0], a[1], b[0], b[1], f, 0, ya + r.h - .04, yb + r.h - .04);
      }
      continue;
    }
    // solid and breakable walls
    const L0 = r.look;   // a named stretch: the drawn profile also sets collision height
    const conc = r.k === 'r' && !L0 && r.p[0] > -5500 && r.p[0] < -3400 && r.p[1] > -6100 && r.p[1] < -4000;   // the retaining walls along the cuttings and ramps of Via Ugo La Malfa are cast concrete, board marked and pale (Mapillary 295770655353830, 178732787452190, 303507557959107), not rubble
    const K = (conc ? KIND.j : KIND[r.k]) || KIND.w, hw = (L0?.th ?? K.th) / 2, base = new THREE.Color(L0?.col || K.col[(rnd01(r.p[0], r.p[1]) * K.col.length) | 0]);
    const hedgeTop = r.k === 'v' || r.k === 'u', top = hedgeTop ? new THREE.Color(['#5c8a3c', '#6a9444', '#548038'][(rnd01(r.p[1], r.p[0]) * 3) | 0]) : new THREE.Color().copy(base).multiplyScalar(1.1), foot = 0.76, LY = LAYER[L0?.ly] || LAYER_OF[r.k] || (conc ? LAYER.j : null) || LAYER[r.k] || LAYER.w, CAP = hedgeTop ? LAYER.h : LAYER.cap;   // a hedge wall's top is leaves, not coping
    let sAcc = 0;
    const V = pts.map((q, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = hh(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      if (i) sAcc += hh(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]);
      const g = groundY(q[0], q[1]);
      let y0 = g - 0.45, y1 = g + (L0 ? L0.h : r.vh ?? r.h), drop = 0;
      if (r.k === 'r') { const gl = groundY(q[0] + nx * 1.6, q[1] + nz * 1.6), gr = groundY(q[0] - nx * 1.6, q[1] - nz * 1.6); drop = Math.abs(gl - gr); y0 = Math.min(gl, gr, g) - 0.4; if (!L0) { y1 = Math.max(gl, gr, g) + 0.3; if (y1 - y0 < 1.4) y1 = y0 + 1.4; if (y1 - y0 > RETAIN_MAX) y1 = y0 + RETAIN_MAX; } }   // RETAIN_MAX: where the ground drops more than that across the wall (a cliff, a steep hillside, a deep cutting) the wall stands that high from its foot and the slope is left to go on above it, not a face that climbs to the sky
      return { x: q[0], z: q[1], nx, nz, y0, y1, s: sAcc, drop };
    });
    // Use unit directions on both sides of the turn, even if a surveyed
    // segment is much shorter than its neighbour. Close loops with the same
    // join at both ends. Keep the terrain and retaining-wall samples above.
    const last = V.length - 1;
    const loop = last > 2 && V[0].x === V[last].x && V[0].z === V[last].z;
    for (let i=0; i<=last; i++) {
      if (!loop && (i===0 || i===last)) continue;
      const a=V[i===0 ? last-1 : i-1], v=V[i], b=V[i===last ? 1 : i+1];
      const l=i===0 ? V[last].s-a.s : v.s-a.s, r=i===last ? b.s : b.s-v.s;
      if (l<.01 || r<.01) continue;
      const ax=(v.x-a.x)/l, az=(v.z-a.z)/l, bx=(b.x-v.x)/r, bz=(b.z-v.z)/r;
      const d=1+ax*bx+az*bz;
      if (d<.01) continue;
      // Limit mitres at acute switchbacks to 1.5 half-widths.
      const k=d<.889 ? 1.5/Math.sqrt(2*d) : 1/d;
      v.nx=-(az+bz)*k; v.nz=(ax+bx)*k;
    }
    let previousEnd = -1, previousBreak = null;
    const canBreak = r.fence || breakSpeed(r.bk || r.k, L0?.h ?? r.vh ?? r.h, 0) > 0;
    for (let i = 0; i + 1 < V.length; i++) {
      if ((i & 31) === 31 && sliceOver()) yield;
      const a = V[i], b = V[i + 1], wid = key + ':w' + li + ':' + i, hgt = r.k === 'r' ? Math.max(a.y1 - a.y0, b.y1 - b.y0) : L0?.h ?? r.vh ?? r.h;
      const thr = r.fence ? BREAK_SPEED : breakSpeed(r.bk || r.k, hgt, Math.max(a.drop, b.drop)), breakable = thr > 0;   // see breakSpeed: a wall that holds up ground, a city wall stay solid
      if (breakable && broken.has(wid)) { previousEnd = -1; previousBreak = null; continue; }   // smashed earlier in the session: the gap stays
      const vStart = wall.p.length / 3, E = [a, b], firstIndex = wall.indices.length;
      const leftEnd = previousEnd;
      previousEnd = -1;
      const L = [[a.x + a.nx * hw, a.z + a.nz * hw], [b.x + b.nx * hw, b.z + b.nz * hw]], R = [[a.x - a.nx * hw, a.z - a.nz * hw], [b.x - b.nx * hw, b.z - b.nz * hw]];
      // one vertex: end e (0 a, 1 b) of the face P at height y; u over the layer's width along the wall, v over its height below the wall top (so a stone course follows the wall)
      const vt = (P, e, y, nx, nz, k) => wall.v(P[e][0], y, P[e][1], nx, 0, nz, base, E[e].s / LY.pw, (E[e].y1 - y) / LY.ph, k);
      if (!L0?.bare) {
        const dx = b.x - a.x, dz = b.z - a.z, dl = b.s - a.s || 1;
        const nx = -dz / dl, nz = dx / dl;
        wall.layer = LY.i;
        vt(L, 0, a.y0, nx, nz, foot); vt(L, 1, b.y0, nx, nz, foot);
        vt(L, 1, b.y1, nx, nz, 1); vt(L, 0, a.y1, nx, nz, 1);
        wall.quad();
        vt(R, 1, b.y0, -nx, -nz, foot); vt(R, 0, a.y0, -nx, -nz, foot);
        vt(R, 0, a.y1, -nx, -nz, 1); vt(R, 1, b.y1, -nx, -nz, 1);
        wall.quad();
        // Keep end vertices only where a joint can actually open. On tile
        // reload an existing breach has exposed ends from the start.
        for (const [e, sg] of [[0, -1], [1, 1]]) {
          const visible = e === 0 ? i === 0 || (canBreak && leftEnd < 0)
            : i === V.length - 2 || (canBreak && broken.size && broken.has(key + ':w' + li + ':' + (i+1)));
          if (!visible && !canBreak) continue;
          if (!visible && e === 1) previousEnd = wall.ly.length;
          if (!visible && e === 0 && previousBreak) previousBreak.rightEnd = wall.ly.length;
          const ev = (P, top, u, k) => { const y = top ? E[e].y1 : E[e].y0; wall.v(P[e][0], y, P[e][1], dx / dl * sg * 0.8, 0.6, dz / dl * sg * 0.8, base, E[e].s / LY.pw + u, (E[e].y1 - y) / LY.ph, k); }, uR = sg * 2 * hw / LY.pw;   // the texture runs on round the corner from the left face, away from the wall
          // shaded as tilted up a little (0.6 of the normal): a flat end facing away from the sun was a black slot, which read as a hollow wall; wound so the face looks out of the wall at both ends (the near end used to be wound inwards: seen from the gap it was lit as a back face, nearly black)
          if (sg > 0) { ev(L, 0, 0, foot); ev(R, 0, uR, foot); ev(R, 1, uR, 1); ev(L, 1, 0, 1); }
          else { ev(R, 0, uR, foot); ev(L, 0, 0, foot); ev(L, 1, 0, 1); ev(R, 1, uR, 1); }
          if (visible) wall.quad();
        }
        wall.layer = CAP.i;   // the cap
        for (const [P, e] of [[L, 0], [L, 1], [R, 1], [R, 0]]) wall.v(P[e][0], E[e].y1, P[e][1], 0, 1, 0, top, P[e][0] / CAP.pw, P[e][1] / CAP.ph, 1);
        wall.quad();
      }
      previousBreak = null;
      if (L0) dressing(wall, L0, a, b, i, V.length - 2, base);
      const len = hh(b.x - a.x, b.z - a.z);
      if (len > 0.3) {
        let fn = null, rails = null;
        const onTop = L0 ? L0.rail : r.rail;
        if (onTop && (L0?.bare || nPanels < MAX_PANELS)) {   // a rail on the wall: a panel on top of this piece, gone with it
          const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, st = onTop.s, rp = { id: wid + 'r', st, x: mx, z: mz, rise: b.y1 - a.y1, y: (a.y1 + b.y1) / 2 - 0.04 + (L0?.coping ? 0.13 : 0), yaw: Math.atan2(-(b.z - a.z), b.x - a.x), len, h: onTop.h, i: panels.length, tile: null, gone: false };
          panels.push(rp); nPanels++; rails = [rp];
        }
        if (breakable) {
          const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, y0 = Math.min(a.y0, b.y0);
          fn = { id: wid, wk: true, kind: r.k === 'h' ? 'hedge' : r.k === 'j' ? 'barrier' : (r.k === 'd' || r.k === 'r' || hgt < 1.9) ? 'low' : 'wall', fence: !!r.fence, rails, thr, layer: LY.i, v0: vStart, v1: wall.p.length / 3, firstIndex, leftEnd, rightEnd: -1, x: mx, z: mz, y: y0 + 0.45, h: hgt, len, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len, col: base, tile: null, gone: false };
          previousBreak = fn;
          wallPieces.push(fn); nBreak += len;
        } else nSolid += len;
        // Only count panels that made the draw budget. A pier occupies
        // its own footprint at the end, never the whole sloping span.
        const cap = L0?.coping ? .13 : 0;
        const extra = Math.max(cap, L0?.balus?.h || 0, rails ? cap + onTop.h - .04 : 0);
        const pier = L0?.pier;
        const start = pier && i % pier.every === 0, end = pier && i === V.length - 2;
        const posts = start || end ? {
          span: (pier.w / 2 + .07) / len,
          a: start ? groundY(a.x, a.z) + pier.h + .28 : -Infinity,
          b: end ? groundY(b.x, b.z) + pier.h + .28 : -Infinity
        } : null;
        if (!L0?.bare || rails || extra || posts) {
          addSeg(a.x, a.z, b.x, b.z, fn, r.k === 'r' || L0 ? 0 : (r.vh ?? hgt) + extra,
            a.y1 + extra, b.y1 + extra, posts);
        }
      }
    }
  }
  if (sliceOver()) yield;
  const rec = { panels: null, wall: null };
  if (wall.p.length) {
    const m = wall.mesh(wallMaterial());
    for (const f of wallPieces) {
      f.tile = rec;
      if (f.gone && f.v1 > f.v0) collapseWall(m.geometry, f);
    }
    m.castShadow = true; m.receiveShadow = true; group.add(m); rec.wall = m;
  }

  if (panels.length) {
    if (sliceOver()) yield;
    const m = panelMesh(panels.length); rec.panels = m;
    m.receiveShadow = true;
    // Bound the sheared cards in this pass, avoiding a second matrix scan.
    const bounds = new THREE.Box3();
    for (let i = 0; i < panels.length; i++) {
      if (i && !(i & 255) && sliceOver()) yield;
      const f = panels[i];
      // A collision can land while a busy tile is still being streamed.
      if (f.gone) { m.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; }
      const c = Math.cos(f.yaw), s = Math.sin(f.yaw), scale = f.len / PANEL;
      const dx = Math.abs(c) * f.len / 2 + .09, dz = Math.abs(s) * f.len / 2 + .09;
      const dy = Math.abs(f.rise) / 2;
      bounds.expandByPoint(_p.set(f.x - dx, f.y - dy, f.z - dz));
      bounds.expandByPoint(_p.set(f.x + dx, f.y + dy + f.h * 1.04, f.z + dz));
      _m.set(c*scale, 0, s, f.x, 0, f.h, 0, f.y, -s*scale, 0, c, f.z, 0, 0, 0, 1);
      // Shear along the span so both ends meet the next piece exactly
      // on inclines while the posts stay vertical (Monreale approaches).
      _m.elements[1] = f.rise / PANEL;
      m.setMatrixAt(i, _m); f.tile = rec;
      setFinish(m, i, f);
    }
    m.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere()); group.add(m);
  }
  if (signs) {
    group.add(signs.group);
    if(signs.exits.length)exitBoards.set(key, signs.exits);
    for(const q of signs.segs) wallGrid.addSeg(tk,q,q[0],q[1],q[2],q[3]);
  }
  group.userData.tris = (wall.indices.length / 3) + panels.length * 6 + (signs ? signs.group.userData.tris : 0);
  group.userData.panels = nPanels + nRail;
  totals.breakM += nBreak; totals.solidM += nSolid;
  return group;
}
const totals = { breakM: 0, solidM: 0 };

const exitBoards = new Map();
export function dropFences(key) {
  if (wallGrid) wallGrid.removeTile('f' + key);
  const exits=exitBoards.get(key);
  if(exits) { for(const f of exits)detach(f); exitBoards.delete(key); }
}
export const fenceStats = () => ({ broken: broken.size, flying: flyers.length, breakableMetres: Math.round(totals.breakM), solidMetres: Math.round(totals.solidM) });
