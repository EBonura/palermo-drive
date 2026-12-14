// Walls and fences of the world tiles (tile.fences from tools/fences.py: OSM barrier ways and the Regione Siciliana CTR walls).
//
//   * walls (kinds w wall, d dry-stone, r retaining, c city wall, j concrete barrier, h hedge): one merged mesh per tile with one shared material (src/walls/wall-tex.js: a texture array,
//     a layer per kind, uvs in real metres). Their pieces go into the wall grid, so cars, traffic and pedestrians all stop at them. Retaining walls read their height off the ground
//     on both sides. Walls break in 4 m pieces, like fences, above a speed that grows with the mass (see `breakSpeed`): hedges, dry-stone and garden walls easily, a concrete barrier
//     only when hit hard, a retaining wall only when it holds up almost no ground (under 0.8 m of difference between its two sides). Walls that hold up ground, city walls and the
//     walls of buildings and landmarks stay solid. The speed counts the glancing part too (`effective`), so a scrape along a wall at speed breaks it. A broken piece's quads are
//     collapsed in the tile mesh and flying chunks (the same texture, the same colour) or a puff of leaves and clumps take its place; the gap stays for the session.
//   * fences (f, g guard rail): 2.5 m panels in at most three instanced meshes per tile (railing, wooden, mesh: alpha-tested textures), also in the
//     wall grid, tagged with their panel (seg.fn). A car that meets one at breakSpeed or more (the sphere and classic collide() ask
//     hooks.breakFence before pushing back) smashes it: the panel flies off as a spinning piece, the gap stays for the rest of the session (the
//     `broken` set survives a tile being unloaded and loaded again). Slower, a fence is a wall.
//   * street walls (kinds x worn plaster, n lime wash, s rough stone, q block, p hoarding, o and m old rubble and render grown over, and w or n with a `rail` on top): the fences within 8 m of a carriageway are re-read by src/walls/fence-walls.js (and the mapped walls beside a street or a fast road finished by their surroundings) and arrive
//     here as walls carrying `fence`; they sit on the same 2.5 m pieces on the same line, break at the speed the fence did and push the car back as it did. A rail on a low wall is a panel of
//     the railing or mesh instanced mesh that goes with its piece. ?nostreetwalls draws the fences as mapped.
//   * named stretches (src/walls/wall-looks.js): a few lines whose real look is known from photos (balustrades, low walls with railings, open fences). Only what is drawn differs: the
//     pieces collide and break as the map's own. The extra stone and planting go into the wall mesh and the panels into the tile's instanced panel meshes (one more draw call only
//     in a tile that had no panel of that style yet).
// Everything is baked at full detail only (like the building walls); the draw cost is four calls per tile at most.
import * as THREE from 'three';
import { compactIds } from '../render/compact.js';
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

const BREAK_SPEED = 2.6, PANEL = 2.5, MAX_PANELS = 1400, MAX_RAILS = 2400, POOL = 10;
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

// ---------- panel textures and geometry ----------
const STYLE = [
  { name: 'railing', draw: (g, W, H) => { g.fillStyle = '#2d2f2e'; for (let x = 6; x < W; x += 9) g.fillRect(x, 6, 3, H - 8); g.fillRect(0, 4, W, 5); g.fillRect(0, H * 0.55, W, 3); } },
  { name: 'wooden', draw: (g, W, H) => { for (let x = 6; x < W; x += 15) { g.fillStyle = (x / 15 | 0) % 2 ? '#7d5c3b' : '#6e5033'; g.fillRect(x, 2, 11, H - 2); } g.fillStyle = '#5a4128'; g.fillRect(0, H * 0.25, W, 4); g.fillRect(0, H * 0.7, W, 4); } },
  { name: 'mesh', draw: (g, W, H) => { g.strokeStyle = '#7d8286'; g.lineWidth = 1.6; for (let k = -H; k < W + H; k += 10) { g.beginPath(); g.moveTo(k, H); g.lineTo(k + H, 0); g.stroke(); g.beginPath(); g.moveTo(k, 0); g.lineTo(k + H, H); g.stroke(); } g.fillStyle = '#5b6064'; g.fillRect(0, 0, W, 4); g.fillRect(0, H - 3, W, 3); } },
  // steel guard rails (kind g): a W-beam, single (slip roads, mapped rails) or double (the main carriageway and the median of the fast roads, src/roads/expressway.js)
  { name: 'wbeam', rail: 1, draw: (g, W, H) => wbeam(g, W, H, 1) },
  { name: 'wbeam2', rail: 1, draw: (g, W, H) => wbeam(g, W, H, 2) },
  // the black arched railing of the median of Viale Regione Siciliana west (Mapillary 786615065613726, 2668635000108554 and others: posts, a top rail and a low rail, arcs between the posts)
  { name: 'arc', draw: (g, W, H) => { g.strokeStyle = g.fillStyle = '#26282a'; g.lineWidth = 2.5; for (let x = 0; x < W; x += 32) { g.fillRect(x, 3, 4, H - 3); g.beginPath(); g.moveTo(x + 2, H - 4); g.quadraticCurveTo(x + 18, -H * 0.35, x + 34, H - 4); g.stroke(); g.beginPath(); g.moveTo(x + 2, H * 0.3); g.quadraticCurveTo(x + 18, H * 1.25, x + 34, H * 0.3); g.stroke(); } g.fillRect(0, 3, W, 4); g.fillRect(0, H - 6, W, 4); } },
  // precast concrete slat fence on posts (Tommaso Natale, Mapillary 506405817340938, 540024630735806): short horizontal slabs between square posts, gaps between the slabs
  { name: 'slats', draw: (g, W, H) => { g.fillStyle = '#d6d1c2'; for (let k = 0; k < 4; k++) g.fillRect(0, 3 + k * (H - 6) / 4, W, (H - 6) / 4 - 5); g.fillStyle = '#c4bfb0'; g.fillRect(0, 0, 7, H); g.fillRect(W - 7, 0, 7, H); g.fillStyle = 'rgba(60,54,44,0.25)'; for (let k = 0; k < 4; k++) g.fillRect(0, 3 + k * (H - 6) / 4 + (H - 6) / 4 - 8, W, 3); } },
];
const STYLES = STYLE.length;
// one galvanised beam: a lit top edge, two dark grooves of the corrugation, a pale lower edge; weathered by rust at the bottom and dust
function wbeam(g, W, H, beams) {
  const beam = (y0, y1) => {
    const h = y1 - y0; g.fillStyle = '#c4c6c0'; g.fillRect(0, y0, W, h);
    g.fillStyle = '#e6e7e1'; g.fillRect(0, y0, W, h * 0.14);                      // the lit top edge
    g.fillStyle = '#9a9c97'; g.fillRect(0, y0 + h * 0.3, W, h * 0.16); g.fillRect(0, y0 + h * 0.66, W, h * 0.14);   // grooves
    g.fillStyle = '#d4d5cf'; g.fillRect(0, y0 + h * 0.48, W, h * 0.16); g.fillRect(0, y1 - h * 0.1, W, h * 0.1);
    g.fillStyle = 'rgba(120,84,52,0.28)'; for (let x = 0; x < W; x += 11 + ((x * 7) % 9)) g.fillRect(x, y0 + h * 0.5, 2 + (x % 3), h * 0.5);   // rust runs
  };
  if (beams === 1) beam(H * 0.1, H * 0.46); else { beam(H * 0.05, H * 0.42); beam(H * 0.5, H * 0.87); }
}
let GEO = null, GEO_RAIL = null, MAT = null;
const geoOf = st => STYLE[st].rail ? GEO_RAIL : GEO;
function panelAssets() {
  if (GEO) return;
  MAT = STYLE.map(s => {
    const W = 128, H = 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.clearRect(0, 0, W, H); s.draw(g, W, H);
    g.fillStyle = '#4a4d4c'; g.fillRect(0, 0, 3, H);                       // an opaque column: the posts sample it
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, userData: { keepOrder: true } });   // keepOrder: drawn just before the walls, as three orders them, not with the other cut-outs (src/render/engine-lean.js): a rail's panel is sunk 4 cm into the cap of its wall, and on the line where they cross the later draw wins the odd pixel
  });
  const p = [], uv = [], idx = [];
  const quad = (a, b, c, d, u) => { const o = p.length / 3; p.push(...a, ...b, ...c, ...d); uv.push(...u); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const h = PANEL / 2;
  quad([-h, 0, 0], [h, 0, 0], [h, 1, 0], [-h, 1, 0], [0.04, 0, 1, 0, 1, 1, 0.04, 1]);
  for (const x of [-h + 0.04, h - 0.04]) {   // posts: two thin crossed slabs each
    quad([x - 0.04, 0, 0], [x + 0.04, 0, 0], [x + 0.04, 1.04, 0], [x - 0.04, 1.04, 0], [0.01, 0.5, 0.01, 0.5, 0.01, 0.5, 0.01, 0.5]);
    quad([x, 0, -0.04], [x, 0, 0.04], [x, 1.04, 0.04], [x, 1.04, -0.04], [0.01, 0.5, 0.01, 0.5, 0.01, 0.5, 0.01, 0.5]);
  }
  GEO = new THREE.BufferGeometry();
  GEO.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  GEO.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  GEO.setIndex(idx); GEO.computeVertexNormals();
  { // a guard rail panel: the beam over its whole length and one post at its start (the next panel's beam covers the far end): 6 triangles
    const p = [], uv = [], idx = [];
    const quad = (a, b, c, d, u) => { const o = p.length / 3; p.push(...a, ...b, ...c, ...d); uv.push(...u); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    quad([-h, 0, 0], [h, 0, 0], [h, 1, 0], [-h, 1, 0], [0.04, 0, 1, 0, 1, 1, 0.04, 1]);
    const x = -h + 0.06;
    quad([x - 0.05, 0, 0.02], [x + 0.05, 0, 0.02], [x + 0.05, 0.92, 0.02], [x - 0.05, 0.92, 0.02], [0.01, 0.5, 0.01, 0.5, 0.01, 0.5, 0.01, 0.5]);
    quad([x, 0, -0.05], [x, 0, 0.09], [x, 0.92, 0.09], [x, 0.92, -0.05], [0.01, 0.5, 0.01, 0.5, 0.01, 0.5, 0.01, 0.5]);
    GEO_RAIL = new THREE.BufferGeometry();
    GEO_RAIL.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); GEO_RAIL.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    GEO_RAIL.setIndex(idx); GEO_RAIL.computeVertexNormals();
  }
}

// ---------- smashed panels in flight ----------
const flyers = [];                 // { st, x, y, z, vx, vy, vz, yaw, wy, tilt, wt, len, h, age }
let pools = null;
function flyPool() {
  if (pools) return pools;
  panelAssets();
  pools = STYLE.map((s, i) => { const m = new THREE.InstancedMesh(geoOf(i), MAT[i], POOL); m.count = 0; m.frustumCulled = false; m.name = 'fence_debris_' + s.name; root.add(m); return m; });
  return pools;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function writeFlyers() {
  const P = flyPool(), n = new Array(STYLES).fill(0);
  for (const f of flyers) {
    const m = P[f.st]; if (n[f.st] >= POOL) continue;
    _e.set(f.tilt, f.yaw, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(f.x, f.y, f.z); _s.set(f.len / PANEL, f.h, 1);
    m.setMatrixAt(n[f.st]++, _m.compose(_p, _q, _s));
  }
  for (let i = 0; i < STYLES; i++) {
    P[i].count = n[i];
    if (!n[i]) continue;
    // Every visible flyer was rewritten, including any previously culled instances.
    const a = P[i].instanceMatrix;
    a.clearUpdateRanges();
    a.addUpdateRange(0, n[i] * a.itemSize);
    a.needsUpdate = true;
  }
}
// chunks of a broken wall and leaves of a broken hedge: two small instanced pools shared by the whole world
const CH = 150, LF = 240;
let chunkIM = null, leafIM = null;
const chunks = [], leafs = []; let chunkN = 0, leafN = 0, poolsDirty = false;
let chunkLayer = null;
function debrisPools() {
  if (chunkIM) return;
  const g = new THREE.BoxGeometry(1, 1, 1), n = g.attributes.position.count, uv = g.attributes.uv, au = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { au[i * 2] = uv.getX(i) * 0.16; au[i * 2 + 1] = uv.getY(i) * 0.16; }   // a chunk shows a hand-sized piece of the layer
  g.setAttribute('aUv', new THREE.BufferAttribute(au, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  chunkLayer = new THREE.InstancedBufferAttribute(new Float32Array(CH), 1); g.setAttribute('aLayer', chunkLayer);
  g.deleteAttribute('uv');
  chunkIM = new THREE.InstancedMesh(g, wallMaterial(), CH); chunkIM.count = CH; chunkIM.frustumCulled = false; chunkIM.name = 'wall_debris'; chunkIM.castShadow = false;
  leafIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), LF); leafIM.count = LF; leafIM.frustumCulled = false; leafIM.name = 'hedge_debris';
  _m.makeScale(0, 0, 0);
  for (let i = 0; i < CH; i++) { chunkIM.setMatrixAt(i, _m); chunkIM.setColorAt(i, _c.set('#ffffff')); }
  for (let i = 0; i < LF; i++) { leafIM.setMatrixAt(i, _m); leafIM.setColorAt(i, _c.set('#ffffff')); }
  root.add(chunkIM); root.add(leafIM);
}
const _c = new THREE.Color();
function spawnChunk(x, y, z, vx, vy, vz, sx, sy, sz, col, life, layer) {
  const i = chunkN++ % CH; chunks[i] = { i, x, y, z, vx, vy, vz, rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 12, wy: (Math.random() - 0.5) * 12, sx, sy, sz, age: 0, life, on: true };
  chunkIM.setColorAt(i, col); chunkIM.instanceColor.needsUpdate = true; chunkLayer.setX(i, layer); chunkLayer.needsUpdate = true; poolsDirty = true;
}
function spawnLeaf(x, y, z, vx, vy, vz, s, col, life) {
  const i = leafN++ % LF; leafs[i] = { i, x, y, z, vx, vy, vz, rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 14, wy: (Math.random() - 0.5) * 14, s, age: 0, life, on: true };
  leafIM.setColorAt(i, col); leafIM.instanceColor.needsUpdate = true; poolsDirty = true;
}
function stepDebris(dt) {
  if (!chunkIM) return;
  let any = false;
  for (const f of chunks) {
    if (!f || !f.on) continue; any = true;
    f.age += dt; f.vy -= 9.8 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt; f.rx += f.wx * dt; f.ry += f.wy * dt;
    const g = groundY(f.x, f.z) + f.sy * 0.5;
    if (f.y < g) { f.y = g; f.vy *= -0.3; f.vx *= 0.65; f.vz *= 0.65; f.wx *= 0.5; f.wy *= 0.5; }
    if (f.age > f.life) { f.on = false; _m.makeScale(0, 0, 0); } else { _e.set(f.rx, f.ry, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(f.x, f.y, f.z); const k = Math.min(1, (f.life - f.age) * 2); _s.set(f.sx * k, f.sy * k, f.sz * k); _m.compose(_p, _q, _s); }
    chunkIM.setMatrixAt(f.i, _m);
  }
  for (const f of leafs) {
    if (!f || !f.on) continue; any = true;
    f.age += dt; f.vy -= 4.5 * dt; f.vx *= 1 - 0.8 * dt; f.vz *= 1 - 0.8 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt; f.rx += f.wx * dt; f.ry += f.wy * dt;
    const g = groundY(f.x, f.z) + 0.03;
    if (f.y < g) { f.y = g; f.vy = 0; f.vx *= 0.6; f.vz *= 0.6; f.wx *= 0.4; f.wy *= 0.4; }
    if (f.age > f.life) { f.on = false; _m.makeScale(0, 0, 0); } else { _e.set(f.rx, f.ry, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(f.x, f.y, f.z); const k = Math.min(1, (f.life - f.age) * 2); _s.set(f.s * k, f.s * k, f.s * k); _m.compose(_p, _q, _s); }
    leafIM.setMatrixAt(f.i, _m);
  }
  if (any || poolsDirty) { chunkIM.instanceMatrix.needsUpdate = true; leafIM.instanceMatrix.needsUpdate = true; poolsDirty = false; }
}
export function tickFences(dt) {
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
function breakWall(f, vs, nx, nz, car, vsIn) {
  f.gone = true; broken.add(f.id);
  const m = f.tile && f.tile.wall;
  if (m && f.v1 > f.v0) {
    const pos = m.geometry.attributes.position;
    for (let i = f.v0; i < f.v1; i++) pos.setXYZ(i, f.x, f.y, f.z);
    // Keep prior breaks pending until the renderer actually draws the tile.
    pos.addUpdateRange(f.v0 * pos.itemSize, (f.v1 - f.v0) * pos.itemSize);
    pos.needsUpdate = true;
  }
  if (f.rails) for (const q of f.rails) {
    const rail = f.tile && f.tile.mesh[q.st];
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
  const vsIn = vs; vs = Math.max(vs, eff * 0.8);   // the debris flies as if hit at about the effective speed
  if (f.wk) { seg[0] = seg[1] = seg[2] = seg[3] = 1e7; breakWall(f, vs, nx, nz, car, vsIn); return true; }   // a garden wall or a hedge piece (below)
  f.gone = true; broken.add(f.id);
  seg[0] = seg[1] = seg[2] = seg[3] = 1e7;                       // out of every query: the gap stays open
  if (f.tile) collapsePanel(f.tile.mesh[f.st], f.i);
  const sp = Math.hypot(car.vx, car.vz);
  flyers.push({ st: f.st, x: f.x, y: f.y, z: f.z, vx: -nx * (2.5 + vs * 0.5) + car.vx * 0.35, vz: -nz * (2.5 + vs * 0.5) + car.vz * 0.35, vy: 3 + Math.min(5, vs * 0.45),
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
    g.setAttribute('position', new THREE.BufferAttribute(this.p.done(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n.done(), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.done(), 3)); g.setAttribute('aUv', new THREE.BufferAttribute(this.uv.done(), 2)); g.setAttribute('aLayer', new THREE.BufferAttribute(compactIds(this.ly.done()), 1));
    const Index = this.ly.length < 65536 ? Uint16Array : Uint32Array;
    g.setIndex(new THREE.BufferAttribute(new Index(this.indices.a.subarray(0, this.indices.length)), 1));
    return new THREE.Mesh(g, mat);
  }
}
// Fontana Pretoria: OSM maps the fountain's precinct as two walls, and the bake gives a wall a plausible 2.5 m, which hid the whole fountain from a piazza eye. The real precinct is low, with the iron railing inside it
// that src/landmarks/landmarks.js builds. So these two are drawn 0.45 m high (vh); they stay 2.5 m for how they break and collide, and for the pieces that fly off.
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
// what stands on and round one piece a-b of a stretch with the look L: a coping, a balustrade, pillars, a bush
function dressing(B, L, a, b, i, last, col) {
  const dx = b.x - a.x, dz = b.z - a.z, len = hh(dx, dz); if (len < 0.3) return;
  const ux = dx / len, uz = dz / len, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, top = (a.y1 + b.y1) / 2;
  const along = t => [a.x + dx * t, a.z + dz * t, a.y1 + (b.y1 - a.y1) * t];
  if (L.coping) block(B, LAYER.cap, mx, mz, ux, uz, len / 2, L.th / 2 + 0.07, top - 0.02, top + 0.13, new THREE.Color(L.coping));
  if (L.balus) {   // balusters under a coping
    const n = Math.max(2, Math.round(len / 0.44)), h = L.balus.h - 0.16;
    for (let k = 0; k < n; k++) { const [x, z, y] = along((k + 0.5) / n); block(B, LAYER.cap, x, z, ux, uz, 0.08, 0.1, y - 0.02, y + h, col, false); }
    block(B, LAYER.cap, mx, mz, ux, uz, len / 2, L.th / 2 + 0.04, top + h, top + L.balus.h, col);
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
const FLY_MARGIN = 1.5;   // m, added to the real top of a piece for seg.top: the flying lapa clears a segment when its height is above top - 1.2 (src/player/vehicle.js, src/player/vehicle-sphere.js), so this is about 0.3 m clear of the highest thing on the wall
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
  panelAssets();
  yield* wallTextureSteps();   // the wall textures, a layer per step, the first time only
  const group = new THREE.Group(); group.name = 'fences';
  const wall = new WBuf(), panels = STYLE.map(() => []), wallPieces = [];
  let nPanels = 0, nRail = 0, n = 0, nBreak = 0, nSolid = 0;
  const tk = 'f' + key;
  const addSeg = (ax, az, bx, bz, fn, h, top) => { const s = [ax, az, bx, bz]; if (fn) s.fn = fn; if (h) s.h = h; if (top !== undefined && top === top) s.top = top + FLY_MARGIN; wallGrid.addSeg(tk, s, ax, az, bx, bz); };   // h: the top of a free-standing wall over the ground, so a walker's jump that clears it goes over (src/main.js)
  for (let li = 0; li < list.length; li++) {
    const r = list[li], pts = resample(r.p, stepOf(r));
    if (sliceOver()) yield;
    if (r.k === 'f' || r.k === 'g') {
      const st = r.k === 'g' ? (r.s >= 3 ? r.s : 3) : !r.s && r.h === 1.1 && r.p[0] > -2900 && r.p[0] < -2650 && r.p[1] > -1700 && r.p[1] < 1000 ? 5 : r.s || 0, rail = r.k === 'g';   // (5: the black arched railing of the Viale Regione Siciliana median, west)   // a guard rail is a W-beam, single unless it says double
      for (let i = 0; i + 1 < pts.length && (rail ? nRail < MAX_RAILS : nPanels < MAX_PANELS); i++) {
        const a = pts[i], b = pts[i + 1], len = hh(b[0] - a[0], b[1] - a[1]); if (len < 0.6) continue;
        const id = key + ':' + li + ':' + i; if (broken.has(id)) continue;
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
        const f = { id, st, x: mx, z: mz, y: groundY(mx, mz) - 0.04, yaw, len, h: r.h, i: panels[st].length, tile: null, gone: false };
        if (rail) { f.thr = r.ex ? EX_BREAK : GUARD_BREAK; nRail++; } else nPanels++;
        panels[st].push(f);
        addSeg(a[0], a[1], b[0], b[1], f, 0, Math.max(groundY(a[0], a[1]), groundY(b[0], b[1])) + (r.h || 1.2));   // seg.top: a flying vehicle above the panel goes over it
      }
      continue;
    }
    // solid and breakable walls
    const L0 = r.look;   // a named stretch: drawn as its look says, collided as the record says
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
    for (let i = 0; i + 1 < V.length; i++) {
      if ((i & 31) === 31 && sliceOver()) yield;
      const a = V[i], b = V[i + 1], wid = key + ':w' + li + ':' + i, hgt = r.k === 'r' ? Math.max(a.y1 - a.y0, b.y1 - b.y0) : r.h;
      const thr = r.fence ? BREAK_SPEED : breakSpeed(r.bk || r.k, hgt, Math.max(a.drop, b.drop)), breakable = thr > 0;   // see breakSpeed: a wall that holds up ground, a city wall stay solid
      if (breakable && broken.has(wid)) continue;   // smashed earlier in the session: the gap stays
      const vStart = wall.p.length / 3, E = [a, b];
      const L = [[a.x + a.nx * hw, a.z + a.nz * hw], [b.x + b.nx * hw, b.z + b.nz * hw]], R = [[a.x - a.nx * hw, a.z - a.nz * hw], [b.x - b.nx * hw, b.z - b.nz * hw]];
      // one vertex: end e (0 a, 1 b) of the face P at height y; u over the layer's width along the wall, v over its height below the wall top (so a stone course follows the wall)
      const vt = (P, e, y, nx, nz, k) => wall.v(P[e][0], y, P[e][1], nx, 0, nz, base, E[e].s / LY.pw, (E[e].y1 - y) / LY.ph, k);
      if (!L0?.bare) {
      wall.layer = LY.i;
      vt(L, 0, a.y0, a.nx, a.nz, foot); vt(L, 1, b.y0, a.nx, a.nz, foot);
      vt(L, 1, b.y1, a.nx, a.nz, 1); vt(L, 0, a.y1, a.nx, a.nz, 1);
      wall.quad();
      vt(R, 1, b.y0, -a.nx, -a.nz, foot); vt(R, 0, a.y0, -a.nx, -a.nz, foot);
      vt(R, 0, a.y1, -a.nx, -a.nz, 1); vt(R, 1, b.y1, -a.nx, -a.nz, 1);
      wall.quad();
      // the two ends: inside the wall until a neighbouring piece is smashed, then they are what you see of it (a wall is solid, not a hollow shell)
      { const dx = b.x - a.x, dz = b.z - a.z, dl = hh(dx, dz) || 1;
        for (const [e, sg] of [[0, -1], [1, 1]]) {
          const ev = (P, top, u, k) => { const y = top ? E[e].y1 : E[e].y0; wall.v(P[e][0], y, P[e][1], dx / dl * sg * 0.8, 0.6, dz / dl * sg * 0.8, base, E[e].s / LY.pw + u, (E[e].y1 - y) / LY.ph, k); }, uR = sg * 2 * hw / LY.pw;   // the texture runs on round the corner from the left face, away from the wall
          // shaded as tilted up a little (0.6 of the normal): a flat end facing away from the sun was a black slot, which read as a hollow wall; wound so the face looks out of the wall at both ends (the near end used to be wound inwards: seen from the gap it was lit as a back face, nearly black)
          if (sg > 0) { ev(L, 0, 0, foot); ev(R, 0, uR, foot); ev(R, 1, uR, 1); ev(L, 1, 0, 1); }
          else { ev(R, 0, uR, foot); ev(L, 0, 0, foot); ev(L, 1, 0, 1); ev(R, 1, uR, 1); }
          wall.quad();
        } }
      wall.layer = CAP.i;   // the cap
      for (const [P, e] of [[L, 0], [L, 1], [R, 1], [R, 0]]) wall.v(P[e][0], E[e].y1, P[e][1], 0, 1, 0, top, P[e][0] / CAP.pw, P[e][1] / CAP.ph, 1);
      wall.quad();
      }
      if (L0) dressing(wall, L0, a, b, i, V.length - 2, base);
      const len = hh(b.x - a.x, b.z - a.z);
      if (len > 0.3) {
        let fn = null, rails = null;
        const onTop = L0 ? L0.rail : r.rail;
        if (onTop && nPanels < MAX_PANELS) {   // a rail on the wall: a panel on top of this piece, gone with it
          const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, st = onTop.s, rp = { id: wid + 'r', st, x: mx, z: mz, y: (a.y1 + b.y1) / 2 - 0.04 + (L0?.coping ? 0.13 : 0), yaw: Math.atan2(-(b.z - a.z), b.x - a.x), len, h: onTop.h, i: panels[st].length, tile: null, gone: false };
          panels[st].push(rp); nPanels++; rails = [rp];
        }
        if (breakable) {
          const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, y0 = Math.min(a.y0, b.y0);
          fn = { id: wid, wk: true, kind: r.k === 'h' ? 'hedge' : r.k === 'j' ? 'barrier' : (r.k === 'd' || r.k === 'r' || hgt < 1.9) ? 'low' : 'wall', fence: !!r.fence, rails, thr, layer: LY.i, v0: vStart, v1: wall.p.length / 3, x: mx, z: mz, y: y0 + 0.45, h: hgt, len, dx: (b.x - a.x) / len, dz: (b.z - a.z) / len, col: base, tile: null, gone: false };
          wallPieces.push(fn); nBreak += len;
        } else nSolid += len;
        addSeg(a.x, a.z, b.x, b.z, fn, r.k === 'r' || L0 ? 0 : hgt + (onTop ? onTop.h : 0),
          Math.max(a.y1, b.y1) + (onTop ? onTop.h : 0) + (L0 ? (L0.coping ? 0.13 : 0) + (L0.balus ? L0.balus.h : 0) : 0) + (L0?.pier ? Math.max(0, Math.max(groundY(a.x, a.z), groundY(b.x, b.z)) + L0.pier.h + 0.3 - Math.max(a.y1, b.y1)) : 0));   // the top of the piece with all that stands on it (coping, balusters, rail, piers), for a flying vehicle   // (a retaining wall holds ground up, and a named stretch's look may stand taller: never jumped)
      }
    }
  }
  if (sliceOver()) yield;
  const rec = { mesh: STYLE.map(() => null), wall: null };
  for (const f of wallPieces) f.tile = rec;
  if (wall.p.length) {
    const m = wall.mesh(wallMaterial());
    m.castShadow = true; m.receiveShadow = true; group.add(m); rec.wall = m;
  }

  for (let s = 0; s < STYLES; s++) {
    const L = panels[s]; if (!L.length) continue;
    if (sliceOver()) yield;
    const m = new THREE.InstancedMesh(geoOf(s), MAT[s], L.length); m.receiveShadow = true; m.frustumCulled = true;
    L.forEach((f, i) => {
      _e.set(0, f.yaw, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(f.x, f.y, f.z); _s.set(f.len / PANEL, f.h, 1);
      m.setMatrixAt(i, _m.compose(_p, _q, _s)); f.tile = rec;
    });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); rec.mesh[s] = m; group.add(m);
  }
  if (signs) { group.add(signs.group); for (const q of signs.segs) addSeg(q[0], q[1], q[2], q[3], null); }
  group.userData.tris = (wall.indices.length / 3) + nPanels * 10 + nRail * 6 + (signs ? signs.group.userData.tris : 0);
  group.userData.panels = nPanels + nRail;
  totals.breakM += nBreak; totals.solidM += nSolid;
  return group;
}
const totals = { breakM: 0, solidM: 0 };

export function dropFences(key) { if (wallGrid) wallGrid.removeTile('f' + key); }
export const fenceStats = () => ({ broken: broken.size, flying: flyers.length, breakableMetres: Math.round(totals.breakM), solidMetres: Math.round(totals.solidM) });
