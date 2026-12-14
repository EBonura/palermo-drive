// The Curva Nord of the Stadio Renzo Barbera: the ultras' end (the north end of the bowl, towards Mondello). Built by src/landmarks/lmc-a.js with the stadium and driven by src/stadium/stadium.js.
// Everything is painted in code, nothing is a photo: the club's colours, the eagle, and lines written for the game in Sicilian (Cademia Siciliana spelling; "Palermo" and
// "rosanero" stay as the names they are). No real group's logo, no real people, nothing against other clubs.
//   - the coreografia, always up: a card mosaic held up over both tiers. Each card is a cell of a design painted on a small canvas, so it reads as cartoncini; the cards go up row by row from the
//     front of the lower tier to the top of the upper one (curvaState.show 0..1, a shader discard, no per-frame JS) with a striscione hung on the front of the upper tier. Three designs.
//   - always up: the CURVA NORD banner on the top of the lower tier and 56 flags in Palermo's colours only (poles, big flags, stendardi, hand flags; one draw call, waving in the
//     vertex shader, harder when the stands are worked up).
//   - pink smoke from a few spots of the upper tier (curvaState.smoke 0..1): camera-facing puffs rising and spreading, one draw call.
// buildCurva({ ST, D, N, U }) -> THREE.Group (or null with ?curva=off). ST: the bowl's rows per sample (src/landmarks/lmc-a.js PROF), D: sample directions, U: the pitch's long axis.
// curvaState.seats: points in the curva for the chant balloons (src/stadium/stadium.js); curvaState.dense(x, z): true inside the curva, where src/stadium/stadium-crowd.js seats more fans.
import * as THREE from 'three';
import { sliceOver } from '../core/slice.js';

const Q = new URLSearchParams(location.search).get('curva');   // off: no curva; coreo: the mosaic stays up (for screenshots); 0, 1, 2: that design
export const curvaState = { show: 0, smoke: 0, wave: 0, design: 0, seats: [], dense: () => false, built: false, force: Q === 'coreo' || /^[0-2]$/.test(Q || '') };
const PINK = '#f19ac0', BLACK = '#141414', WHITE = '#f3efe6';
const LIFT = 1.5;                       // the cards are held up this far over the seat surface (over the fans' heads)
const CARD_U = 240, CARD_V = 36;        // cards across the curva and up both tiers; 4 px each in the texture
// the designs: the mosaic (upper tier: the top 50% of the canvas, lower tier: the bottom 42%) and the striscione under it; words go only on the upper tier, the lower one is half hidden from the pitch
const DESIGNS = [
  { strip: 'PALERMU È A ME VITA', paint(g, w, h) {
    for (let x = 0; x < w; x += 6) { g.fillStyle = (x / 6) % 2 ? PINK : BLACK; g.fillRect(x, 0, 6, h); }   // rosanero bands over both tiers
    g.fillStyle = BLACK; g.fillRect(w * 0.12, h * 0.03, w * 0.76, h * 0.44); g.fillStyle = PINK; g.fillRect(w * 0.12, h * 0.03, w * 0.76, 1); g.fillRect(w * 0.12, h * 0.46, w * 0.76, 1);
    word(g, 'PALERMO', w / 2, h * 0.255, h * 0.36, w * 0.7, PINK);
  } },
  { strip: 'ROSA E NIVURU: U NOSTRU CULURI', paint(g, w, h) {
    g.fillStyle = PINK; g.fillRect(0, 0, w, h * 0.5);
    for (let x = 0; x < w; x += 12) { g.fillStyle = BLACK; g.fillRect(x, 0, 2, h * 0.5); }
    eagle(g, w / 2, h * 0.27, h * 0.5, BLACK);
    for (let y = 0; y < 3; y++) { g.fillStyle = y % 2 ? PINK : BLACK; g.fillRect(0, h * 0.58 + y * h * 0.14, w, h * 0.14 + 1); }   // the lower tier: no words, it is half hidden from the pitch
  } },
  { strip: 'UNNI VAI TU, NUÀUTRI CU TIA', paint(g, w, h) {
    g.fillStyle = BLACK; g.fillRect(0, 0, w, h * 0.5); for (let x = 0; x < w; x += 8) { g.fillStyle = (x / 8) % 2 ? PINK : WHITE; g.fillRect(x, 0, 8, 2); g.fillRect(x, h * 0.5 - 2, 8, 2); }
    word(g, 'ROSANERO', w / 2, h * 0.26, h * 0.36, w * 0.82, PINK);
    for (let y = 0; y < 3; y++) for (let x = 0; x < w / 8; x++) { g.fillStyle = (x + y) % 2 ? PINK : BLACK; g.fillRect(x * 8, h * 0.58 + y * h * 0.14, 8, h * 0.14 + 1); }
  } },
];
function word(g, s, x, y, size, maxW, col) { g.fillStyle = col; g.font = `900 ${Math.round(size)}px Arial Black, Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, maxW); }
function eagle(g, x, y, s, col) {   // the club's bird as a plain silhouette: wings spread, head turned, tail
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.fillStyle = col; g.beginPath();
  g.moveTo(-95, -10); g.lineTo(-60, -40); g.lineTo(-20, -22); g.lineTo(-8, -38); g.lineTo(6, -44); g.lineTo(16, -36); g.lineTo(8, -30); g.lineTo(20, -22); g.lineTo(60, -40); g.lineTo(95, -10);
  g.lineTo(55, -14); g.lineTo(30, 0); g.lineTo(14, 4); g.lineTo(22, 40); g.lineTo(0, 30); g.lineTo(-22, 40); g.lineTo(-14, 4); g.lineTo(-30, 0); g.lineTo(-55, -14); g.closePath(); g.fill(); g.restore();
}
const hash = (n) => { n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const lerp3 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

// the mosaic's texture for a design: the design painted at one pixel a card, then every card drawn 4 px with a dark gap and a little jitter in its shade and place
const small = document.createElement('canvas');
small.width = CARD_U; small.height = CARD_V;
function* paintCards(i, cardCanvas, sliced) {
  const s = small.getContext('2d', { willReadFrequently: true }); s.clearRect(0, 0, CARD_U, CARD_V); DESIGNS[i].paint(s, CARD_U, CARD_V);
  const px = s.getImageData(0, 0, CARD_U, CARD_V).data, g = cardCanvas.getContext('2d');
  g.fillStyle = '#1a1418'; g.fillRect(0, 0, cardCanvas.width, cardCanvas.height);
  for (let y = 0; y < CARD_V; y++) {
    if (sliced && sliceOver()) yield;
    for (let x = 0; x < CARD_U; x++) {
      const o = (y * CARD_U + x) * 4, n = y * CARD_U + x, k = 0.86 + hash(n * 3 + i) * 0.2, j = hash(n * 7 + 1) < 0.5 ? 0 : 1;
      g.fillStyle = `rgb(${Math.min(255, px[o] * k) | 0},${Math.min(255, px[o + 1] * k) | 0},${Math.min(255, px[o + 2] * k) | 0})`; g.fillRect(x * 4 + j * 0.5, y * 4, 3.5, 3.5);
    }
  }
}
const stripCanvas = document.createElement('canvas'); stripCanvas.width = 1600; stripCanvas.height = 48;
function paintStrip(i) {   // black letters on a white cloth, spread along the whole banner like the painted ones
  const g = stripCanvas.getContext('2d'), w = stripCanvas.width, h = stripCanvas.height, s = DESIGNS[i].strip, step = w / (s.length + 1);
  g.fillStyle = WHITE; g.fillRect(0, 0, w, h); g.strokeStyle = BLACK; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
  g.fillStyle = BLACK; g.font = `900 ${Math.round(h * 0.74)}px Arial Black, Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k < s.length; k++) g.fillText(s[k], step * (k + 1), h * 0.55);
}
// the flags' cloths, painted side by side in one strip: only Palermo's colours, the eagle and words, ten looks
const FLAGS = 10, flagCanvas = document.createElement('canvas'); flagCanvas.width = 128 * FLAGS; flagCanvas.height = 86;
{
  const g = flagCanvas.getContext('2d'), w = 128, h = 86;
  const at = (i, f) => { g.save(); g.translate(i * w, 0); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(); g.restore(); };
  const fill = (c, x, y, ww, hh) => { g.fillStyle = c; g.fillRect(x, y, ww, hh); };
  at(0, () => { fill(PINK, 0, 0, w / 2, h); fill(BLACK, w / 2, 0, w / 2, h); });                                   // halves, upright
  at(1, () => { fill(PINK, 0, 0, w, h / 2); fill(BLACK, 0, h / 2, w, h / 2); });                                   // halves, across
  at(2, () => { fill(BLACK, 0, 0, w, h); g.fillStyle = PINK; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(0, h); g.closePath(); g.fill(); });   // split on the diagonal
  at(3, () => { fill(PINK, 0, 0, w, h); eagle(g, w / 2, h * 0.52, 58, BLACK); });
  at(4, () => { fill(BLACK, 0, 0, w, h); eagle(g, w / 2, h * 0.52, 58, PINK); });
  at(5, () => { fill(BLACK, 0, 0, w, h); fill(PINK, 0, h * 0.08, w, 5); fill(PINK, 0, h * 0.86, w, 5); word(g, 'PALERMO', w / 2, h * 0.5, 30, w * 0.9, PINK); });
  at(6, () => { fill(PINK, 0, 0, w, h); word(g, 'ROSANERO', w / 2, h * 0.5, 26, w * 0.9, BLACK); });
  at(7, () => { for (let i = 0; i < 6; i++) fill(i % 2 ? BLACK : PINK, 0, i * h / 6, w, h / 6 + 1); });
  at(8, () => { fill(PINK, 0, 0, w / 2, h / 2); fill(BLACK, w / 2, 0, w / 2, h / 2); fill(BLACK, 0, h / 2, w / 2, h / 2); fill(PINK, w / 2, h / 2, w / 2, h / 2); });
  at(9, () => { fill(BLACK, 0, 0, w, h); g.strokeStyle = PINK; g.lineWidth = 7; g.strokeRect(6, 6, w - 12, h - 12); eagle(g, w / 2, h * 0.36, 34, PINK); word(g, '1900', w / 2, h * 0.72, 22, w * 0.6, PINK); });
}
const smokeCanvas = document.createElement('canvas'); smokeCanvas.width = smokeCanvas.height = 64;
{ const g = smokeCanvas.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,176,208,0.9)'); gr.addColorStop(0.55, 'rgba(246,150,190,0.45)'); gr.addColorStop(1, 'rgba(240,140,180,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }

const U_ = { uTime: { value: 0 }, uShow: { value: 0 }, uSmoke: { value: 0 }, uWave: { value: 0 } };
const tick = () => { U_.uTime.value = performance.now() / 1000; U_.uShow.value = curvaState.show; U_.uSmoke.value = curvaState.smoke; U_.uWave.value = curvaState.wave; };

export function* planCurva({ ST, D, N, U }, sliced = true) {
  if (Q === 'off') return null;
  // the north end: the samples whose direction from the centre is within about 38 degrees of the long axis pointing north (-z)
  const s = U[1] > 0 ? -1 : 1, ax = U[0] * s, az = U[1] * s, ks = [];
  for (let k = 0; k < N; k++) if (D[k][0] * ax + D[k][1] * az > 0.79) ks.push(k);
  if (ks.length < 4) return null;
  // in order round the bowl (the set may wrap past sample 0)
  let start = 0; for (let i = 0; i < ks.length; i++) { const p = ks[(i + ks.length - 1) % ks.length]; if (p !== (ks[i] + N - 1) % N) { start = i; break; } }
  const K = ks.slice(start).concat(ks.slice(0, start));
  // a point counts as in the curva when its direction from the centre is in the same cone
  const c0 = ST[0].reduce((a, p) => [a[0] + p[0] / N, a[1] + p[2] / N], [0, 0]);
  const dense = (x, z) => { const dx = x - c0[0], dz = z - c0[1], l = Math.hypot(dx, dz) || 1; return (dx * ax + dz * az) / l > 0.79; };

  // Keep partial artwork local. Cancelling a tile must not overwrite
  // the cards of the stadium that is currently visible.
  const di = /^[0-2]$/.test(Q || '') ? +Q : 0;
  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = CARD_U * 4; cardCanvas.height = CARD_V * 4;
  yield* paintCards(di, cardCanvas, sliced);
  return { K, dense, di, cardCanvas };
}

// Publish state only once all the seats are ready, since a tile can be
// cancelled while its crowd is being constructed.
export function buildCurva({ ST, D, N, U }, plan = planCurva({ ST, D, N, U }, false).next().value) {
  if (!plan) return null;
  const { K, dense, di, cardCanvas } = plan, n = K.length, grp = new THREE.Group();
  grp.name = 'curva-nord';
  curvaState.dense = dense;
  // ---- the mosaic: both tiers, 4 rows of quads each, uv u along the curva (left to right seen from the pitch), v from the bottom of the lower tier to the top of the upper one
  const TI = [[1, 2, 0.1, 0.95, 0, 0.42], [5, 6, 0.04, 0.96, 0.5, 1]], ROWS = 4, pos = [], uv = [], idx = [];
  for (const [ia, ib, f0, f1, v0, v1] of TI) {
    const base = pos.length / 3;
    for (let r = 0; r <= ROWS; r++) {
      const f = f0 + (f1 - f0) * r / ROWS;
      for (let j = 0; j < n; j++) { const p = lerp3(ST[ia][K[j]], ST[ib][K[j]], f); pos.push(p[0], p[1] + LIFT, p[2]); uv.push(j / (n - 1), v0 + (v1 - v0) * r / ROWS); }
    }
    for (let r = 0; r < ROWS; r++) for (let j = 0; j < n - 1; j++) { const a = base + r * n + j, b = a + n; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); mg.setIndex(idx); mg.computeVertexNormals();
  curvaState.design = di; paintStrip(di);
  const cardTex = tex(cardCanvas); cardTex.magFilter = THREE.NearestFilter;
  const mm = new THREE.MeshLambertMaterial({ map: cardTex, side: THREE.DoubleSide });
  mm.onBeforeCompile = sh => {   // a card shows once the wave rising from the front row has passed it; each card a moment early or late
    sh.uniforms.uShow = U_.uShow;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uShow;')
      .replace('#include <map_fragment>', `vec2 cell = floor(vMapUv * vec2(${CARD_U}.0, ${CARD_V}.0));
        float hc = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        if (vMapUv.y + hc * 0.06 > uShow * 1.08) discard;
        #include <map_fragment>`);
  };
  mm.customProgramCacheKey = () => 'curva-mosaic';
  const mosaic = new THREE.Mesh(mg, mm); mosaic.name = 'curva-mosaic'; mosaic.castShadow = false; mosaic.receiveShadow = false; mosaic.visible = false;
  mosaic.onBeforeRender = tick; grp.add(mosaic);

  // ---- hanging cloths along a row of the bowl: from j0 to j1 of the curva, top and bottom in metres over the row, out: metres towards the pitch
  const cloth = (row, f, j0, j1, top, bot, out, map) => {
    const a = Math.round(j0 * (n - 1)), b = Math.round(j1 * (n - 1)), P = [], V = [], X = [];
    for (let j = a; j <= b; j++) { const k = K[j], p = row(k, f); const x = p[0] - D[k][0] * out, z = p[2] - D[k][1] * out, u = (j - a) / (b - a); P.push(x, p[1] + bot, z, x, p[1] + top, z); V.push(u, 0, u, 1); }
    for (let j = 0; j < b - a; j++) { const q = j * 2; X.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); g.setIndex(X); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide })); m.castShadow = false; return m;
  };
  const rowAt = (ia, ib) => (k, f) => lerp3(ST[ia][k], ST[ib][k], f);
  // the striscione: on the front rail of the upper tier, while the mosaic is up
  const strip = cloth(rowAt(4, 5), 1, 0.1, 0.9, 1.9, 0, 0.4, tex(stripCanvas)); strip.name = 'curva-striscione'; strip.visible = false; grp.add(strip);
  // the CURVA NORD banner: on the top rows of the lower tier, always (behind the mosaic while it is up)
  const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 96;
  { const g = bc.getContext('2d'), w = bc.width, h = bc.height; g.fillStyle = BLACK; g.fillRect(0, 0, w, h); g.strokeStyle = PINK; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    word(g, 'CURVA', w * 0.27, h * 0.55, h * 0.72, w * 0.4, PINK); word(g, 'NORD', w * 0.75, h * 0.55, h * 0.72, w * 0.38, PINK); eagle(g, w * 0.51, h * 0.5, h * 0.75, PINK); }
  const banner = cloth(rowAt(1, 2), 0.95, 0.3, 0.7, 1.4, -1.0, 0.3, tex(bc)); banner.name = 'curva-banner'; grp.add(banner);

  // ---- flags: a pole and a cloth each, all in two meshes. Four kinds: flags on poles, big flags on tall poles waved slowly, long stendardi hanging from a crossbar, and small hand flags.
  //      The cloth waves about the pole in the vertex shader (aF: x = along the cloth 0..1, y = phase, z = down the cloth 0..1; aK: how loose it is), its normal in aN.
  const R = (() => { let a = 20261207; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  const fp = [], fu = [], ff = [], fk = [], fnn = [], fi = [], pp = [], pi = [];
  const pole = (x, y, z, H, r) => { const b0 = pp.length / 3; for (const [dx, dz] of [[r, 0], [0, r]]) pp.push(x - dx, y, z - dz, x + dx, y, z + dz, x - dx, y + H, z - dz, x + dx, y + H, z + dz); for (const o of [0, 4]) pi.push(b0 + o, b0 + o + 1, b0 + o + 2, b0 + o + 1, b0 + o + 3, b0 + o + 2); };
  for (let q = 0; q < 56; q++) {
    const kind = R(), up = R() < 0.7, j = Math.floor((0.05 + R() * 0.9) * (n - 1)), k = K[j], f = up ? 0.12 + R() * 0.8 : 0.3 + R() * 0.65;
    const p = up ? rowAt(5, 6)(k, f) : rowAt(1, 2)(k, f), look = (R() * FLAGS) | 0, ph = R() * 6.283;
    const yaw = Math.atan2(-D[k][0], -D[k][1]) + (R() - 0.5) * 2.4, cx = Math.sin(yaw), cz = Math.cos(yaw), nx = cz, nz = -cx;   // the cloth runs along (cx, cz) from the pole
    let H, W, Ht, loose, hang = false;
    if (kind < 0.45) { H = 3.2 + R() * 1.4; W = 1.9 + R() * 0.8; Ht = W * 0.66; loose = 1; }                  // on a pole
    else if (kind < 0.6) { H = 5.5 + R() * 1.5; W = 3.6 + R() * 1; Ht = W * 0.64; loose = 0.7; }             // a big one
    else if (kind < 0.75) { H = 3.6 + R(); W = 1.1; Ht = 2.6 + R() * 0.6; loose = 0.35; hang = true; }      // a stendardo
    else { H = 1.7 + R() * 0.3; W = 0.9 + R() * 0.3; Ht = W * 0.66; loose = 1.3; }                          // a hand flag
    pole(p[0], p[1] + 0.5, p[2], H, kind > 0.75 ? 0.025 : kind < 0.6 && kind >= 0.45 ? 0.07 : 0.045);
    const f0 = fp.length / 3, SEG = 8, top = p[1] + 0.5 + H;
    if (hang) {   // hangs from a crossbar along (cx, cz): x across the cloth, z down it
      pole(p[0] - cx * W / 2, top - 0.03, p[2] - cz * W / 2, 0.06, 0.03);
      for (let i = 0; i <= SEG; i++) { const t = i / SEG; for (const v of [0, 1]) { const x = (v - 0.5) * W; fp.push(p[0] + cx * x, top - t * Ht, p[2] + cz * x); fu.push((look + v) / FLAGS, 1 - t); ff.push(t, ph, v); fk.push(loose); fnn.push(nx, 0, nz); } }
    } else {
      for (let i = 0; i <= SEG; i++) { const t = i / SEG; for (const v of [0, 1]) { fp.push(p[0] + cx * W * t, top - v * Ht - t * Ht * 0.12, p[2] + cz * W * t); fu.push((look + t) / FLAGS, 1 - v); ff.push(t, ph, v); fk.push(loose); fnn.push(nx, 0, nz); } }
    }
    for (let i = 0; i < SEG; i++) { const a = f0 + i * 2; fi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setIndex(pi); pg.computeVertexNormals();
  const poles = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ color: '#cfd0d2', side: THREE.DoubleSide })); poles.name = 'curva-poles'; poles.castShadow = false; grp.add(poles);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
  fg.setAttribute('aF', new THREE.Float32BufferAttribute(ff, 3)); fg.setAttribute('aK', new THREE.Float32BufferAttribute(fk, 1)); fg.setAttribute('aN', new THREE.Float32BufferAttribute(fnn, 3)); fg.setIndex(fi); fg.computeVertexNormals();
  const fm = new THREE.MeshLambertMaterial({ map: tex(flagCanvas), side: THREE.DoubleSide });
  fm.onBeforeCompile = sh => {
    sh.uniforms.uTime = U_.uTime; sh.uniforms.uWave = U_.uWave;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aF; attribute float aK; attribute vec3 aN; uniform float uTime; uniform float uWave;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float sp = (2.6 + 3.2 * uWave) * (0.6 + 0.4 * aK), amp = (0.16 + 0.34 * uWave) * aF.x * aK;
        float w1 = sin(uTime * sp + aF.y - aF.x * 5.0), w2 = sin(uTime * sp * 1.7 + aF.y * 2.3 - aF.x * 7.0 + aF.z * 2.0);
        transformed += aN * (w1 * amp + w2 * amp * 0.35);
        transformed.y += (sin(uTime * sp * 0.5 + aF.y) * 0.1 - 0.06) * aF.x * aK * (0.5 + uWave);`);
  };
  fm.customProgramCacheKey = () => 'curva-flags';
  const flags = new THREE.Mesh(fg, fm); flags.name = 'curva-flags'; flags.castShadow = false; flags.onBeforeRender = tick; grp.add(flags);

  // ---- pink smoke: 5 spots in the upper tier, 10 puffs each on a 7 s cycle (aS: x = spot phase, y = puff offset), drawn facing the camera
  const SP = 5, PUFF = 10, spots = [];
  for (let i = 0; i < SP; i++) { const k = K[Math.round((0.15 + 0.7 * i / (SP - 1)) * (n - 1))]; spots.push(rowAt(5, 6)(k, 0.2 + R() * 0.4)); }
  const sq = new THREE.PlaneGeometry(1, 1), sg = new THREE.InstancedBufferGeometry(); sg.index = sq.index; sg.setAttribute('position', sq.getAttribute('position')); sg.setAttribute('uv', sq.getAttribute('uv'));
  const cen = [], seed = []; for (const p of spots) for (let j = 0; j < PUFF; j++) { cen.push(p[0], p[1], p[2]); seed.push(R(), j / PUFF); }
  sg.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(cen), 3)); sg.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(seed), 2)); sg.instanceCount = SP * PUFF;
  const sm = new THREE.MeshBasicMaterial({ map: tex(smokeCanvas), transparent: true, depthWrite: false, opacity: 0.85 });
  sm.onBeforeCompile = sh => {
    sh.uniforms.uTime = U_.uTime; sh.uniforms.uSmoke = U_.uSmoke;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aC; attribute vec2 aS; uniform float uTime; uniform float uSmoke; varying float vA;')
      .replace('#include <project_vertex>', `float age = fract(uTime / 7.0 + aS.y + aS.x * 0.13);
        float size = (2.0 + 9.0 * age) * step(0.01, uSmoke);
        vec3 c = aC + vec3(sin(aS.x * 40.0 + age * 2.0) * 1.5 * age + 4.0 * age, 1.0 + 13.0 * age, cos(aS.x * 31.0) * 1.5 * age);
        vec4 mvPosition = viewMatrix * vec4(c, 1.0); mvPosition.xy += position.xy * size;
        gl_Position = projectionMatrix * mvPosition; vA = uSmoke * smoothstep(0.0, 0.08, age) * (1.0 - age);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vA;');
  };
  sm.customProgramCacheKey = () => 'curva-smoke';
  // The shader moves each centre up to 5.5 m east, 14 m up and 1.5 m
  // sideways. An 11 m billboard can reach 7.78 m along any world axis.
  sg.boundingBox = new THREE.Box3().setFromBufferAttribute(sg.attributes.aC);
  sg.boundingBox.min.sub(new THREE.Vector3(8, 7, 10));
  sg.boundingBox.max.add(new THREE.Vector3(14, 22, 10));
  sg.boundingSphere = sg.boundingBox.getBoundingSphere(new THREE.Sphere());
  const smoke = new THREE.Mesh(sg, sm); smoke.name = 'curva-smoke'; smoke.renderOrder = 2; smoke.visible = false; smoke.onBeforeRender = tick; grp.add(smoke);

  // the chant balloons: points over the curva's seats, the upper tier mostly
  curvaState.seats = []; for (let j = 2; j < n - 2; j += 3) for (const f of [0.3, 0.7]) { const p = rowAt(5, 6)(K[j], f); curvaState.seats.push([p[0], p[1] + 2.2, p[2]]); }
  curvaState.built = true;
  curvaState.setDesign = (i) => { i = ((i % DESIGNS.length) + DESIGNS.length) % DESIGNS.length; if (i === curvaState.design) return; curvaState.design = i; paintCards(i, cardCanvas, false).next(); paintStrip(i); cardTex.needsUpdate = true; strip.material.map.needsUpdate = true; };
  curvaState.sync = () => {   // what is drawn follows the state (src/stadium/stadium.js calls it every frame while the stadium is near)
    const on = curvaState.show > 0.001; mosaic.visible = on; strip.visible = curvaState.show > 0.5; banner.visible = curvaState.show < 0.3; smoke.visible = curvaState.smoke > 0.01;
  };
  curvaState.show = 1; curvaState.smoke = 1; curvaState.sync();   // always up (src/stadium/stadium.js lowers and raises the cards again when the lapa comes back)
  return grp;
}
export const CURVA_DESIGNS = DESIGNS.length;
