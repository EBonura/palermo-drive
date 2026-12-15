// SUCA and 800A: the spray-painted tags every Palermitano knows, as a collectible. Owned by the core.
// Exactly SUCA_TOTAL (800) tags in the whole city, both words together, the same for everyone: tools/suca-bake.mjs picks them from the
// building footprints and roads of every world tile (walls facing a drivable street, away from the landmarks, spread by district
// popularity: centro, Borgo Vecchio, ZEN first) and writes src/progress/suca-tags.js. Run `node tools/suca-bake.mjs` again after a tile rebake;
// `--check` says whether the baked tags still sit on their walls. Here each tile that reaches full detail (world.onTile) puts up its own
// tags from that file (height from the ground along the wall, as the ground is only known then) and drops them when it unloads.
// 800A uses the same eight spray styles as SUCA. Driving within 7 m of one collects it: the paint burns away (a noise dissolve with a
// glowing pink and amber edge, driven per tag by the `dis` vertex attribute) and leaves the greyed ghost with a check mark underneath,
// flecks of paint burst off the wall, a chime plays and the toast bounces ("SUCA 7/800"). Collected ids persist in localStorage; saved ids
// that are not tags any more are moved (SUCA_MOVED) or dropped on load, so found never exceeds the total.
// One atlas texture, one mesh for every live tag (rebuilt when a tile comes or goes). progress() is { found, total }, total always SUCA_TOTAL.
import * as THREE from 'three';
import { zone } from '../ui/hud.js';
import { groundY, pairs, rng, freeCanvas } from '../core/core.js';
import { SUCA_TAGS, SUCA_TOTAL, SUCA_MOVED } from './suca-tags.js';

const KEY = 'palermoDrive.suca', R_COLLECT = 7, OFF = 0.04, CAP = 1024, WORDS = ['SUCA', '800A', 'CULU I PUAMPA'];
// the collect effect, seconds since the tag was collected: a punch (0 to PUNCH), the dissolve (D0 to D0 + DD), then the ghost settles (until DUR)
const DUR = 1.4, D0 = .12, DD = 1.15, PUNCH = .22, EDGE = .22, NFLECK = 48, NDRIP = 6, NP = 360;

// ---------- the atlas: 20 spray-paint variants across three words, then the same 20 greyed out with a check ----------
// The third word is the rare one (see isRare): one of the 800 tags says CULU I PUAMPA instead, on two lines, in one of four colours (one row of the atlas, no underline or crown).
const CW = 512, CH = 256, COLS = 4, WROWS = [2, 2, 1], WBASE = [0, 2, 4], FRESH = 5, ROWS = 2 * FRESH;   // the greyed copies sit FRESH rows below the fresh ones
const LINES = [['SUCA'], ['800A'], ['CULU I', 'PUAMPA']], LAYOUT = [[84, 24, [112]], [84, 24, [112]], [52, 14, [64, 172]]];   // per word: letter size, gap, the height of each line
const VARIANTS = [
  { fill: '#16161a', edge: '#d9d3c0' },
  { fill: '#16161a', edge: '#e9e4d2', ul: true },
  { fill: '#c9202d', edge: '#16161a' },
  { fill: '#c9202d', edge: null, crown: true },
  { fill: '#2459c6', edge: '#f2f0e6', ul: true },
  { fill: '#2459c6', edge: null },
  { fill: '#e8559a', edge: '#16161a', crown: true },
  { fill: '#e8559a', edge: null, ul: true },
];
const bz = (a, b, c, d, n = 10) => {
  const o = [];
  for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]); }
  return o;
};
// letters in a 1 x 1.4 box, y down; each glyph is a list of strokes (polylines)
const GLYPH = {
  S: () => [[[.92, .22], ...bz([.92, .22], [.75, -.08], [.1, -.05], [.1, .33]), ...bz([.1, .33], [.1, .65], [.9, .75], [.9, 1.08]), ...bz([.9, 1.08], [.9, 1.48], [.2, 1.45], [.05, 1.1])]],
  U: () => [[[.1, 0], [.12, .95], ...bz([.12, .95], [.15, 1.5], [.85, 1.5], [.88, .95]), [.9, 0]]],
  C: () => [[[.92, .25], ...bz([.92, .25], [.7, -.1], [.08, -.05], [.08, .7]), ...bz([.08, .7], [.08, 1.45], [.75, 1.5], [.95, 1.1])]],
  A: () => [[[.05, 1.4], [.5, 0], [.95, 1.4]], [[.22, .95], [.78, .92]]],
  L: () => [[[.2, 0], [.16, 1.4], [.88, 1.38]]],
  I: () => [[[.5, 0], [.5, 1.4]]],
  P: () => [[[.14, 1.45], [.12, 0], ...bz([.12, 0], [.98, -.05], [.98, .78], [.12, .74])]],
  M: () => [[[.04, 1.4], [.1, 0], [.5, .92], [.9, 0], [.96, 1.4]]],
  0: () => [Array.from({ length: 28 }, (_, i) => { const a = -2.1 + i / 27 * 6.65; return [.5 + .41 * Math.cos(a), .7 + .69 * Math.sin(a)]; })],
  8: () => [Array.from({ length: 44 }, (_, i) => { const t = .12 + i / 43 * 6.2; return [.5 + Math.sin(2 * t) * (.35 + .07 * (1 - Math.cos(t)) / 2), .7 - .69 * Math.cos(t)]; })],
};
const polyPt = (ps, r) => { const s = ps[(r() * ps.length) | 0], i = Math.min(s.length - 2, (r() * (s.length - 1)) | 0), t = r(); return [s[i][0] + (s[i + 1][0] - s[i][0]) * t, s[i][1] + (s[i + 1][1] - s[i][1]) * t]; };

function paintTag(g, V, r, word) {
  const wi = WORDS.indexOf(word), [S, gap, ys] = LAYOUT[wi], lines = LINES[wi], slant = (r() - .5) * .1, W = 21 * S / 84, ps = [];
  const total = 4 * S + 3 * gap, x0 = (CW - total) / 2;   // (the underline and the crown of the two short words go by this width)
  lines.forEach((line, li) => {
    const lx0 = (CW - (line.length * S + (line.length - 1) * gap)) / 2;
    [...line].forEach((ch, i) => {
      if (ch === ' ') return;
      const rot = (r() - .5) * .22 + slant, sc = .9 + r() * .2, cx = lx0 + i * (S + gap) + S / 2, cy = ys[li] + (r() - .5) * 14, cs = Math.cos(rot), sn = Math.sin(rot);
      for (const st of GLYPH[ch]()) ps.push(st.map(([x, y]) => {
        const lx = (x - .5 + (r() - .5) * .05) * S * sc, ly = (y - .7 + (r() - .5) * .05) * S * sc;
        return [cx + lx * cs - ly * sn, cy + lx * sn + ly * cs];
      }));
    });
  });
  const stroke = (w, col, blur, a = 1, list = ps) => {
    g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = w; g.globalAlpha = a;
    g.shadowColor = col; g.shadowBlur = blur;
    for (const s of list) { g.beginPath(); s.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); }
    g.restore();
  };
  if (V.edge) stroke(W + 13, V.edge, 3);
  stroke(W, V.fill, 9, .85);
  stroke(W - 6, V.fill, 2);
  // overspray: a mist of dots around the strokes
  g.save(); g.fillStyle = V.fill;
  for (let i = 0; i < 260; i++) {
    const [x, y] = polyPt(ps, r), a = r() * 6.283, d = Math.abs(r() + r() + r() - 1.5) * 26, rad = .6 + r() * 1.1;
    g.globalAlpha = .12 + r() * .35; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rad, 0, 6.283); g.fill();
  }
  g.restore();
  // drips from the lower half of the letters
  const low = ps.flat().filter(p => p[1] > 118);
  for (let i = 0, n = 3 + ((r() * 3) | 0); i < n && low.length; i++) {
    const [x, y] = low[(r() * low.length) | 0], len = 14 + r() * 46, w = 3.2 + r() * 2.6;
    g.save(); g.strokeStyle = g.fillStyle = V.fill; g.lineCap = 'round'; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 2, y + len); g.stroke();
    g.beginPath(); g.arc(x, y + len, w * .8, 0, 6.283); g.fill(); g.restore();
  }
  if (V.ul) { // a quick underline swoosh
    const y = 196 + r() * 8, sw = [bz([x0 - 14, y + 6], [x0 + 120, y - 10], [x0 + 260, y + 10], [x0 + total + 18, y - 4], 24)];
    if (V.edge) stroke(14, V.edge, 3, 1, sw);
    stroke(8.5, V.fill, 4, 1, sw);
  }
  if (V.crown) { // a crown over the first letters
    const b = 52 + r() * 4, cx = x0 + S * 1.1 + gap / 2, sw = [[[cx - 28, b], [cx - 33, b - 30], [cx - 15, b - 14], [cx, b - 36], [cx + 15, b - 14], [cx + 33, b - 30], [cx + 28, b], [cx - 28, b]]];
    if (V.edge) stroke(13, V.edge, 3, 1, sw);
    stroke(7.5, V.fill, 3, 1, sw);
  }
}

function makeAtlas() {
  const k = .625, cv = document.createElement('canvas'), cw = CW * k, ch = CH * k;
  cv.width = cw * COLS; cv.height = ch * ROWS;
  const g = cv.getContext('2d', { willReadFrequently: true }), paint = () => {
    // Paint one full row before reading it. Retain the original order
    // and clip for every word and cap temporary storage at one row.
    for (let w=0; w<WORDS.length; w++) for (let row=0; row<WROWS[w]; row++) {
      const cy = (WBASE[w]+row)*ch, dy = cy + FRESH*ch;
      for (let col=0; col<COLS; col++) {
        const v = row*COLS+col, cx = col*cw;
        g.save(); g.beginPath(); g.rect(cx, cy, cw, ch); g.clip(); g.translate(cx, cy); g.scale(k, k);
        paintTag(g, w < 2 ? VARIANTS[v] : { fill: VARIANTS[v * 2].fill, edge: VARIANTS[v * 2].edge }, rng(7001 + v * 131 + w * 977), WORDS[w]);   // (the rare word: the first, third, fifth and seventh style, without underline or crown)
        g.restore();
      }
      const im = g.getImageData(0,cy,cw*COLS,ch), d = im.data;
      for (let i=0; i<d.length; i+=4) {
        if (!d[i+3]) continue;
        const l = (d[i]*.3 + d[i+1]*.59 + d[i+2]*.11)*.75 + 50;
        d[i] = d[i+1] = d[i+2] = l;
        d[i+3] *= .5;
      }
      g.putImageData(im,0,dy);
      for (let col=0; col<COLS; col++) {
        const cx = col*cw;
        g.save(); g.beginPath(); g.rect(cx, dy, cw, ch); g.clip(); g.translate(cx + 452 * k, dy + 52 * k); g.scale(k, k);
        g.lineCap = g.lineJoin = 'round';
        for (const [lw, c] of [[13, 'rgba(16,16,20,.7)'], [7, '#6fd68a']]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(-17, 1); g.lineTo(-5, 14); g.lineTo(18, -15); g.stroke(); }
        g.restore();
      }
    }
  };
  paint();
  const tex = freeCanvas(new THREE.CanvasTexture(cv), paint);
  tex.colorSpace = THREE.SRGBColorSpace; tex.premultiplyAlpha = true; tex.anisotropy = 4;
  return tex;
}

// ---------- the collect shader: the tag material with a per-quad dissolve ----------
// vDis is the time since the collect over DUR (0 = untouched). A noise field m (0 to 1, leaning left to right) is eaten by a front: where it has
// passed the paint is gone and the greyed cell of the atlas (four rows below) shows instead; just behind the front the paint glows pink, amber
// and white-hot (added after the lighting, so it also burns at night). The first moments light up the whole tag.
const f3 = n => n.toFixed(3);
const DISSOLVE = `
vec3 pdGlow = vec3(0.);
if (vDis > 0.) {
  float dp = clamp((vDis * ${f3(DUR)} - ${f3(D0)}) / ${f3(DD)}, 0., 1.);
  vec2 cell = vMapUv * vec2(${COLS}., ${ROWS}.), cu = fract(cell), q = cu * vec2(9., 4.5) + floor(cell) * 13.7;
  float n = .55 * pdNoise(q) + .3 * pdNoise(q * 2.1 + 7.) + .15 * pdNoise(q * 4.3 + 3.);
  float m = clamp((n * .7 + cu.x * .3 - .1) / .78, 0., 1.);
  float x = (dp * ${f3(1 + EDGE)} - m) / ${f3(EDGE)};
  float eat = smoothstep(.9, 1., x), heat = smoothstep(0., .45, x) * (1. - smoothstep(.88, 1., x));
  vec3 hot = mix(mix(vec3(.81, .09, .32), vec3(1., .42, .05), smoothstep(.1, .6, x)), vec3(1., .72, .3), smoothstep(.85, .98, x));
  float lit = 1. - smoothstep(0., .12, vDis);
  vec4 ghost = texture2D(map, vMapUv + vec2(0., -${f3(FRESH / ROWS)}));
  pdGlow = (hot * heat * 1.3 + vec3(1., .55, .15) * lit * .9) * diffuseColor.a * (1. - eat);
  diffuseColor = mix(diffuseColor, ghost, eat);
}
#include <alphamap_fragment>`;
const NOISE = `
varying float vDis;
float pdHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float pdNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(pdHash(i), pdHash(i + vec2(1., 0.)), f.x), mix(pdHash(i + vec2(0., 1.)), pdHash(i + vec2(1., 1.)), f.x), f.y);
}
#include <common>`;
function dissolve(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', 'attribute float dis;\nvarying float vDis;\n#include <common>').replace('#include <begin_vertex>', 'vDis = dis;\n#include <begin_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', NOISE).replace('#include <alphamap_fragment>', DISSOLVE).replace('#include <opaque_fragment>', 'outgoingLight += pdGlow;\n#include <opaque_fragment>');
  };
}

// ---------- the paint flecks: one Points mesh, a ring of NP particles flown entirely in the vertex shader ----------
// Each particle carries where it starts (position), its launch velocity (aV), when it starts and how long it lives, its size in metres and
// whether it is a drip (aT) and its colour (aC). The shader works out where it is from uTime, so a collect only writes a few array slots.
const FLECK_VS = `
attribute vec3 aV; attribute vec4 aT; attribute vec3 aC;
uniform float uTime, uPx;
varying vec3 vC; varying float vA, vK;
void main() {
  float age = uTime - aT.x;
  if (age < 0. || age > aT.y) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
  float drip = step(.5, aT.w), k = mix(2.6, .0001, drip), g = mix(9., 1.6, drip), u = age / aT.y;
  vec3 p = position + aV * ((1. - exp(-k * age)) / k);
  p.y -= .5 * g * age * age;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aT.z * (1. - .45 * u) * projectionMatrix[1][1] * uPx / max(-mv.z, .5), 2., 46.);
  vC = aC; vK = drip; vA = 1. - smoothstep(.6, 1., u);
}`;
const FLECK_FS = `
varying vec3 vC; varying float vA, vK;
void main() {
  vec2 e = (gl_PointCoord - .5) * 2.; e.x *= 1. + 1.4 * vK;
  float a = (1. - smoothstep(.62, 1., length(e))) * vA;
  if (a < .02) discard;
  gl_FragColor = vec4(vC, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- the rare one ----------
// Exactly one of the 800 tags says CULU I PUAMPA instead of SUCA or 800A (the owner: "exactly once amongst the writings"). It is fixed by its id, so it is
// the same wall for everyone, and it still counts as one of the 800. If a rebake of src/progress/suca-tags.js drops this id, pick another one here.
const RARE_ID = 'w279885052:4';
export function isRare(id) { return id === RARE_ID; }

// ---------- placement: the baked tags of one world tile ----------
const ALL = new Set(Object.values(SUCA_TAGS).flatMap(l => l.map(r => r[0])));
// a baked tag still on the edge of its building it was baked on? (false after a tile rebake that moved the wall: rerun tools/suca-bake.mjs)
function onWall(d, id, x, z) {
  const k = id.lastIndexOf(':'), bid = id.slice(0, k), i = +id.slice(k + 1), b = d.buildings && d.buildings.find(q => q.id === bid);
  if (!b) return false;
  const pts = pairs(b.p), a = pts[i], c = pts[(i + 1) % pts.length];
  if (!a) return false;
  const dx = c[0] - a[0], dz = c[1] - a[1], l2 = dx * dx + dz * dz, u = l2 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l2 : 0;
  return u >= -.01 && u <= 1.01 && Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z) < .1;
}

// ---------- the collectible ----------
export function createSuca({ scene, mapMarkers, world = null, getVolume = () => .8 }) {
  const L = [], done = new Set(); // L: live tags of the tiles at full detail
  let dirtyFrom = CAP;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch (e) { /* private mode */ } };
  // saved ids: a tag that is still one stays found, a tag that is gone counts for the new one within a few metres (SUCA_MOVED), anything else
  // is dropped (older saves, tags of a previous bake). The cleaned list is written back, and the old per-tile totals key goes.
  try {
    const a = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(a)) {
      for (const id of a) { const m = ALL.has(id) ? id : SUCA_MOVED[id]; if (m && ALL.has(m)) done.add(m); }
      if (done.size !== a.length) save();
    }
    localStorage.removeItem(KEY + '.seen');
  } catch (e) { /* private mode */ }

  const pos = new Float32Array(CAP * 12), nor = new Float32Array(CAP * 12), uv = new Float32Array(CAP * 8), col = new Float32Array(CAP * 12).fill(1), idx = new Uint16Array(CAP * 6);
  const dis = new Float32Array(CAP * 4); // per vertex: seconds since collected over DUR, 0 for a tag at rest (read by the dissolve shader)
  for (let i = 0; i < CAP; i++) idx.set([0, 1, 2, 0, 2, 3].map(j => j + i * 4), i * 6);
  const QS = [-1, -1, 1, -1, 1, 1, -1, 1];
  function quad(i, s = 1) {
    const t = L[i], w = t.hw * s, h = w / 2, cx = t.x + t.nx * OFF, cz = t.z + t.nz * OFF, tx = t.nz, tz = -t.nx;
    for (let k = 0; k < 4; k++) { const a = QS[k * 2], b = QS[k * 2 + 1], o = i * 12 + k * 3; pos[o] = cx + tx * a * w; pos[o + 1] = t.y + b * h; pos[o + 2] = cz + tz * a * w; }
  }
  // the collect animation of tag i at `a` seconds after the collect (a < 0: at rest): the punch scales the quad, the dissolve runs in the shader
  function fx(i, a) {
    quad(i, a < 0 ? 1 : 1 + .09 * Math.sin(Math.PI * Math.min(1, a / PUNCH)));
    const d = a < 0 ? 0 : Math.max(a / DUR, 1e-4);
    dis[i * 4] = dis[i * 4 + 1] = dis[i * 4 + 2] = dis[i * 4 + 3] = d;
  }
  function cell(i) {
    const t = L[i], c = t.v % COLS, r = WBASE[t.w] + (t.w < 2 ? Math.floor(t.v / COLS) : 0) + (done.has(t.id) && t.pop === undefined ? FRESH : 0);
    uv.set([c / COLS, 1 - (r + 1) / ROWS, (c + 1) / COLS, 1 - (r + 1) / ROWS, (c + 1) / COLS, 1 - r / ROWS, c / COLS, 1 - r / ROWS], i * 8);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('dis', new THREE.BufferAttribute(dis, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.setDrawRange(0, 0);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1e5); // vertices move: never cull the one mesh
  const mat = new THREE.MeshLambertMaterial({ map: makeAtlas(), vertexColors: true, transparent: true, premultipliedAlpha: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  dissolve(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'suca'; mesh.renderOrder = 2; mesh.frustumCulled = false;
  scene.add(mesh);

  // The renderer coalesces adjacent ranges and clears them after upload.
  // An append touches only the new tags. A removal shifts the suffix.
  function changed(name, i, count = 1) {
    const a = geo.attributes[name], stride = a.itemSize * 4;
    a.addUpdateRange(i * stride, count * stride);
    a.needsUpdate = true;
  }
  function rebuild() {
    const first = dirtyFrom;
    dirtyFrom = CAP;
    if (L.length > CAP) L.length = CAP;
    for (let i = first; i < L.length; i++) {
      const t = L[i]; fx(i, t.pop === undefined ? -1 : t.pop); cell(i);
      for (let j = i * 12; j < i * 12 + 12; j += 3) {
        nor[j] = t.nx; nor[j+2] = t.nz;
      }
    }
    geo.setDrawRange(0, L.length * 6);
    if (first < L.length) {
      for (const name of ['position', 'normal', 'uv', 'dis']) changed(name, first, L.length - first);
    }
  }

  // the flecks: spawn writes a few slots of the ring, the vertex shader does the flying (see FLECK_VS)
  const fP = new Float32Array(NP * 3), fV = new Float32Array(NP * 3), fT = new Float32Array(NP * 4).fill(-1e6), fC = new Float32Array(NP * 3);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(fP, 3).setUsage(THREE.DynamicDrawUsage));
  pg.setAttribute('aV', new THREE.BufferAttribute(fV, 3).setUsage(THREE.DynamicDrawUsage));
  pg.setAttribute('aT', new THREE.BufferAttribute(fT, 4).setUsage(THREE.DynamicDrawUsage));
  pg.setAttribute('aC', new THREE.BufferAttribute(fC, 3).setUsage(THREE.DynamicDrawUsage));
  pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1e5);
  const fu = { uTime: { value: 0 }, uPx: { value: 400 } };
  const flecks = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: fu, vertexShader: FLECK_VS, fragmentShader: FLECK_FS, transparent: true, depthWrite: false, fog: false }));
  flecks.name = 'suca-flecks'; flecks.renderOrder = 3; flecks.frustumCulled = false; flecks.visible = false;
  const px = new THREE.Vector2();
  flecks.onBeforeRender = r => { r.getDrawingBufferSize(px); fu.uPx.value = px.y * .5; }; // point size in pixels from the world size
  scene.add(flecks);
  const PAL = VARIANTS.map(v => [new THREE.Color(v.fill), new THREE.Color(v.edge || v.fill)]);
  const SPARK = ['#ffb347', '#e8559a', '#fff1c2'].map(c => new THREE.Color(c));
  let clock = 0, head = 0, fxEnd = 0;
  function emit(t) {
    const start = head;
    const tx = t.nz, tz = -t.nx, pal = PAL[t.w === 2 ? t.v * 2 : t.v];
    for (let k = 0; k < NFLECK + NDRIP; k++, head = (head + 1) % NP) {
      const drip = k >= NFLECK, ux = .12 + .76 * Math.random(), s = (ux - .5) * 2 * t.hw, o = head * 3, o4 = head * 4;
      // the flecks leave where the dissolve front passes that part of the tag (about when the paint there is eaten)
      const m = (.25 + .3 * ux) / .78, delay = Math.max(0, D0 + (m + EDGE * .5) / (1 + EDGE) * DD + (Math.random() - .5) * .18 + (drip ? .12 : 0));
      const r = Math.random(), c = r < .46 ? pal[0] : r < .64 ? pal[1] : SPARK[(Math.random() * 3) | 0];
      fP[o] = t.x + t.nx * .12 + tx * s; fP[o + 1] = t.y + (drip ? -.2 * t.hw : (Math.random() - .4) * t.hw * .5); fP[o + 2] = t.z + t.nz * .12 + tz * s;
      const out = drip ? .04 : 1.1 + Math.random() * 3.6, side = drip ? 0 : (Math.random() - .5) * 3.4;
      fV[o] = t.nx * out + tx * side; fV[o + 1] = drip ? -.05 : -.3 + Math.random() * 3; fV[o + 2] = t.nz * out + tz * side;
      fT[o4] = clock + delay; fT[o4 + 1] = drip ? 1 + Math.random() * .5 : .55 + Math.random() * .55;
      fT[o4 + 2] = drip ? .11 : r < .64 ? .09 + Math.random() * .14 : .07 + Math.random() * .08; fT[o4 + 3] = drip ? 1 : 0;
      fC[o] = c.r; fC[o + 1] = c.g; fC[o + 2] = c.b;
    }
    for (const name of ['position', 'aV', 'aT', 'aC']) {
      const a = pg.attributes[name], stride = a.itemSize;
      a.addUpdateRange(start * stride, Math.min(NP - start, NFLECK + NDRIP) * stride);
      if (head < start && head) a.addUpdateRange(0, head * stride);
      a.needsUpdate = true;
    }
    fxEnd = clock + 3; flecks.visible = true;
  }

  // a short reward sound: a spray hiss and two rising notes (own AudioContext, made on the first collect, so after a key press)
  let au = null, noise = null;
  async function chime() {
    try {
      if (!au) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        au = new AC(); noise = au.createBuffer(1, au.sampleRate * .4, au.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      // A resolved resume can still leave audio suspended. Never requeue
      // the chime in a microtask loop that keeps the next frame from running.
      if (au.state === 'suspended' && getVolume() > 0) await au.resume();
      if (au.state !== 'running') return;
      const v = getVolume(); if (!(v > 0)) return;
      const t = au.currentTime, out = au.createGain(); out.gain.value = .2 * v; out.connect(au.destination);
      const hiss = au.createBufferSource(), band = au.createBiquadFilter(), env = au.createGain();
      hiss.buffer = noise; band.type = 'bandpass'; band.Q.value = .8; band.frequency.setValueAtTime(2600, t); band.frequency.exponentialRampToValueAtTime(7500, t + .38);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(.55, t + .03); env.gain.exponentialRampToValueAtTime(.001, t + .4);
      hiss.connect(band); band.connect(env); env.connect(out); hiss.start(t);
      [[784, 0], [1175, .09]].forEach(([f, dt]) => {
        const o = au.createOscillator(), e = au.createGain(); o.type = 'triangle'; o.frequency.value = f;
        e.gain.setValueAtTime(0, t + dt); e.gain.linearRampToValueAtTime(.7, t + dt + .012); e.gain.exponentialRampToValueAtTime(.001, t + dt + .45);
        o.connect(e); e.connect(out); o.start(t + dt); o.stop(t + dt + .5);
      });
    } catch (e) { /* no audio */ }
  }
  // a tile's picks become live tags: height from the ground along the wall, a hand above the pavement
  function addTile(t, picks) {
    if (L.some(o => o.tile === t)) return; // already up (a second 'full' without a 'drop' in between)
    dirtyFrom = Math.min(dirtyFrom, L.length);
    for (const [id, x, z, deg, hw, w0, v0] of picks) {
      const w = isRare(id) ? 2 : w0, v = w === 2 ? v0 % COLS : v0;   // (the rare word has four styles in its one row)
      const nx = Math.cos(deg * Math.PI / 180), nz = Math.sin(deg * Math.PI / 180), tx = nz, tz = -nx;
      const g = Math.max(groundY(x, z), groundY(x + tx * hw, z + tz * hw), groundY(x - tx * hw, z - tz * hw), groundY(x + nx * 1.5, z + nz * 1.5));
      L.push({ id, x, z, nx, nz, hw, w, v, word: WORDS[w], y: g + .4 + hw / 2, tile: t });
    }
  }
  const checked = new Set();
  function tileEvent(kind, t) {
    const picks = SUCA_TAGS[t.id];
    if (!picks) return;
    if (kind === 'full') {
      if (!checked.has(t.id) && t.data) {
        checked.add(t.id);
        const off = picks.filter(p => !onWall(t.data, p[0], p[1], p[2])).map(p => p[0]);
        if (off.length) { console.warn(`[suca] tile ${t.id}: ${off.join(' ')} no longer on their walls (tiles rebaked? run node tools/suca-bake.mjs)`); }
      }
      addTile(t, picks);
    } else {
      let w = 0;
      for (let i = 0; i < L.length; i++) {
        if (L[i].tile !== t) L[w++] = L[i];
        else dirtyFrom = Math.min(dirtyFrom, w);
      }
      L.length = w;
    }
  }
  world?.onTile(tileEvent);

  // toast, the same dark capsule as the mission line; it has its own line under the mission card (src/ui/hud.js), a new tag replaces the old one
  const style = document.createElement('style');
  style.textContent = `
.pd-suca-toast { display: none; opacity: 0; width: max-content; max-width: var(--wide); box-sizing: border-box; padding: 4px 16px 5px; border-radius: 16px; pointer-events: none; text-align: center;
  background: var(--capsule, rgba(13,7,10,.8)); box-shadow: 0 2px 10px rgba(0,0,0,.3); color: #fff;
  font: 600 13px/1.25 system-ui, -apple-system, sans-serif; text-shadow: none; transition: opacity .3s, display .3s allow-discrete; }
.pd-suca-toast.on { display: block; opacity: 1; @starting-style { opacity: 0; } }
.pd-suca-toast.bump { animation: pd-suca-bump .55s cubic-bezier(.2, 1.5, .4, 1); }
.pd-suca-toast.bump b { animation: pd-suca-num .55s ease-out; transform-origin: 0 50%; }
@keyframes pd-suca-bump { 0% { transform: scale(.9); } 28% { transform: scale(1.16); box-shadow: 0 0 22px rgba(232,85,154,.85); } 100% { transform: scale(1); box-shadow: 0 0 0 rgba(232,85,154,0); } }
@keyframes pd-suca-num { 0% { transform: scale(1); } 25% { transform: scale(1.4); color: #ffb347; } 100% { transform: scale(1); } }
@media (prefers-reduced-motion: reduce) { .pd-suca-toast.bump, .pd-suca-toast.bump b { animation: none; } }
.pd-suca-toast small { display: block; font: 800 9.5px/1 system-ui, -apple-system, sans-serif; letter-spacing: .16em; text-transform: uppercase; color: #e8559a; margin-bottom: 3px; }
.pd-suca-toast b { display: block; font-weight: 800; font-size: 15px; letter-spacing: .04em; }
@media (max-height: 460px) { .pd-suca-toast { font-size: 11px; padding: 4px 10px 5px 9px; } .pd-suca-toast b { font-size: 13px; } }
`;
  document.head.appendChild(style);
  const toast = document.createElement('div');
  toast.className = 'pd-suca-toast'; toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
  zone('pick').appendChild(toast);
  let toastTimer = 0;
  const progress = () => ({ found: done.size, total: SUCA_TOTAL });
  function showToast(word) {
    const p = progress();
    toast.innerHTML = `<small>Graffiti</small><b>${word} ${p.found}/${p.total}</b>`;
    toast.classList.remove('bump'); void toast.offsetWidth; // restart the bounce when a second tag follows closely
    toast.classList.add('on', 'bump');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('on', 'bump'), 2600);
  }

  // minimap: only the uncollected tags the map can show (~100 m), so the rim isn't a string of dots
  const markers = new Map();
  function syncMarkers(car) {
    for (const [t, m] of markers) if (done.has(t.id) || !L.includes(t) || (t.x - car.x) ** 2 + (t.z - car.z) ** 2 > 110 * 110) { const j = mapMarkers.indexOf(m); if (j >= 0) mapMarkers.splice(j, 1); markers.delete(t); }
    for (const t of L) {
      if (markers.has(t) || done.has(t.id) || (t.x - car.x) ** 2 + (t.z - car.z) ** 2 > 100 * 100) continue;
      const m = { x: t.x, z: t.z, color: '#ff4fd8', size: 3.5, shape: 'cross' }; markers.set(t, m); mapMarkers.push(m);
    }
  }

  function collect(i) {
    const t = L[i];
    done.add(t.id); save();
    t.pop = 0;
    showToast(t.word); emit(t); chime();
  }

  let slow = 0;
  function update(dt, car) {
    if (dirtyFrom < CAP || L.length > CAP) rebuild();
    if ((slow -= dt) <= 0) { slow = .5; syncMarkers(car); }
    clock += dt; fu.uTime.value = clock;
    if (flecks.visible && clock > fxEnd) flecks.visible = false;
    for (let i = 0; i < L.length; i++) {
      const t = L[i];
      if (t.pop !== undefined) {
        const a = t.pop + dt;
        if (a >= DUR) { t.pop = undefined; fx(i, -1); cell(i); changed('uv', i); } else { t.pop = a; fx(i, a); }
        changed('position', i);
        changed('dis', i);
        continue;
      }
      if (done.has(t.id)) continue;
      const dx = car.x - t.x, dz = car.z - t.z;
      if (dx * dx + dz * dz < R_COLLECT * R_COLLECT && dx * t.nx + dz * t.nz > 0) collect(i);
    }
  }

  return { update, tags: L, progress, get count() { return done.size; }, get total() { return progress().total; }, has: id => done.has(id), mesh };
}
