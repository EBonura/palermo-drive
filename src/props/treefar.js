// The far level of the trees: a tile gets its trees as soft green blobs as soon as its low detail is built (src/city/world.js buildLow), from the tile data alone, so the road ahead is
// not bare until the tile is full and its props job (src/props/props.js) has planted the real ones, a few seconds after the buildings. One instanced mesh of eight-triangle crowns a tile,
// coloured by species and darker underneath. The blobs are dithered away (a 4 x 4 Bayer threshold, as src/props/tree-detail.js does for the leaves at the lens: no transparency, so nothing to sort)
// once the tile's own trees stand, over about a second, and come back the same way if the tile drops to low detail again. Within 40 m they are dithered out whatever happens.
// What it plants follows the same rules as the props job in outline (the mapped trees of the tile data at their own size, the tree rows, the parks and woods, the street rows by road class, the
// planes of Via Liberta and the other avenues, the palms of the seafronts) but only roughly: a blob stands for a tree or two and the real ones are not at the same spots. Every draw is a hash of
// the spot, so a tile built again plants the same blobs.
import * as THREE from 'three';
import { pairs, inPoly, groundY } from '../core/core.js';
import { sliceOver } from '../core/slice.js';
import { carriageway, TRUNK_CLEAR } from './tree-road.js';

const T = 500, CAP = 260, NEAR_OUT = 40, NEAR_IN = 70;
const hash = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const GREENS = { plane: [0.26, 0.38, 0.16], ficus: [0.13, 0.27, 0.13], carob: [0.17, 0.30, 0.14], stone: [0.15, 0.28, 0.14], holm: [0.12, 0.24, 0.12], aleppo: [0.30, 0.38, 0.19], olive: [0.34, 0.40, 0.26], citrus: [0.16, 0.32, 0.12], palm: [0.27, 0.38, 0.17], wood: [0.16, 0.29, 0.14], park: [0.22, 0.35, 0.15] };
const MIX = {
  main: [['plane', 36], ['ficus', 22], ['carob', 16], ['stone', 8], ['holm', 6], ['palm', 12]], town: [['ficus', 24], ['carob', 22], ['citrus', 22], ['plane', 14], ['olive', 8], ['palm', 10]],
  edge: [['plane', 14], ['carob', 22], ['stone', 16], ['aleppo', 14], ['olive', 14], ['ficus', 10], ['holm', 10]], open: [['stone', 24], ['aleppo', 24], ['olive', 22], ['carob', 16], ['holm', 14]], fast: [['stone', 70], ['aleppo', 12], ['holm', 8], ['carob', 10]],
};
const pickMix = (mix, u) => { let s = 0; for (const m of mix) s += m[1]; u *= s; for (const m of mix) { if ((u -= m[1]) < 0) return m[0]; } return mix[0][0]; };
const STREET = { primary: [11, 0.75], secondary: [11, 0.75], tertiary: [11, 0.7], unclassified: [12, 0.5], residential: [12, 0.5], living_street: [14, 0.3], service: [18, 0.12] };   // [spacing, chance], as the props job
const OLD_ZONES = new Set(['corso', 'roma', 'old', 'alberg', 'kalsa', 'centro', 'politeama', 'viaLib', 'sacco', 'avenue', 'calat', 'fiera', 'resut', 'stazione', 'porto']);
const CANOPY = [[/Ruggero Settimo|^Viale Lazio$|Imperatore Federico/, 'plane', 1.55], [/^Viale Michelangelo$/, 'plane', 1.55], [/Ernesto Basile/, 'plane', 1.15], [/Filippo Paruta/, 'plane', 1.55], [/Domenico Costantino/, 'ficus', 1.1], [/Regione Siciliana/, 'stone', 1.15]];
const AVENUE = /^(Via|Viale) della Libertà$/, FRONT = /Regina Elena|Lungomare|Foro Italico|Piano di Gallo|Viale Marina|Lido/;

let MAT = null;
function crownGeo() {   // an octahedron stretched into a crown: eight triangles, darker on the underside
  const g = new THREE.OctahedronGeometry(1.25, 0), p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y < -0.1 ? 0.48 : y > 0.1 ? 1.0 : 0.78; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.translate(0, 0.0, 0);
  return g;
}
function material() {
  if (MAT) return MAT;
  return MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
}
// each tile's mesh has a material of its own (the fade is one uniform of it); every one of them is the same program
function tileMaterial(fade) {
  const m = material().clone();
  m.onBeforeCompile = sh => {
    sh.uniforms.uFade = fade;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFarP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvFarP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvFarP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFarP; uniform float uFade;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float keep = uFade * smoothstep(${NEAR_OUT.toFixed(1)}, ${NEAR_IN.toFixed(1)}, distance(vFarP, cameraPosition));
        if (keep < 0.999) {
          vec2 q1 = floor(gl_FragCoord.xy), q2 = floor(q1 * 0.5);
          float b = fract(dot(q2, vec2(0.5, q2.y * 0.75))) * 0.25 + fract(dot(q1, vec2(0.5, q1.y * 0.75))) + 0.03125;   // a 4 x 4 Bayer threshold
          if (keep < b) discard;
        }
      }`);
  };
  m.customProgramCacheKey = () => 'treefar-dither';
  return m;
}

// a generator (stepped by the tile's build slices): returns a Group holding one instanced mesh, or null when the tile plants nothing
export function* buildFarTrees(t, zoneAt, tileData = null) {
  const d = t.data; if (!d) return null;
  const x0 = t.i * T, z0 = t.j * T, x1 = x0 + T, z1 = z0 + T, inT = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
  const out = [];   // x, z, crown radius, crown height, species
  // the houses: a blob does not stand in one
  const BC = 30, bg = new Map();
  for (const b of d.buildings || []) {
    const pts = pairs(b.p); let a0 = 1e9, c0 = 1e9, a1 = -1e9, c1 = -1e9;
    for (const p of pts) { if (p[0] < a0) a0 = p[0]; if (p[0] > a1) a1 = p[0]; if (p[1] < c0) c0 = p[1]; if (p[1] > c1) c1 = p[1]; }
    const e = { pts, x0: a0, z0: c0, x1: a1, z1: c1 };
    for (let cx = Math.floor(a0 / BC); cx <= Math.floor(a1 / BC); cx++) for (let cz = Math.floor(c0 / BC); cz <= Math.floor(c1 / BC); cz++) { const k = cx * 100003 + cz; let l = bg.get(k); if (!l) bg.set(k, l = []); l.push(e); }
    if (sliceOver()) yield;
  }
  const inBld = (x, z) => { const l = bg.get(Math.floor(x / BC) * 100003 + Math.floor(z / BC)); if (!l) return false; for (const e of l) if (x >= e.x0 && x <= e.x1 && z >= e.z0 && z <= e.z1 && inPoly(e.pts, x, z)) return true; return false; };
  // a crown stands over its trunk, and a trunk keeps off the drawn carriageway (src/props/tree-road.js: the tile's asphalt and its neighbours'); a blob that would stand on the road is moved to the kerb side
  // when it is a street row, else left out. The trunk of a blob is taken as 0.5 m, the crown may lean over.
  const nbAsph = []; if (tileData) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (di || dj) { const o = tileData(t.i + di, t.j + dj); if (o && o.streets && o.streets.asphalt) nbAsph.push(o.streets.asphalt); }
  const cw = carriageway(d.streets && d.streets.asphalt, nbAsph, [x0, z0, x1, z1]), TR = 0.5 + TRUNK_CLEAR, tag = [];
  const add = (x, z, r, h, sp, src = 'mapped', row = false) => {
    if (!inT(x, z)) return;
    const tr = TR + Math.min(1.5, 0.3 * r);   // (the bigger the crown, the further its centre stays from the asphalt: a 5 m blob right at the kerb is a tree in the road from above)
    if (cw.count && cw.near(x, z, tr)) {
      if (!row) return;
      const [ax, az] = cw.away(x, z, 12); if (!ax && !az) return;
      let k = 0; while (k < 8 && cw.near(x, z, tr)) { x += ax * 0.6; z += az * 0.6; k++; }
      if (k >= 8 || !inT(x, z)) return;
    }
    if (inBld(x, z)) return;
    out.push(x, z, r, h, sp); tag.push(src);
  };
  // 1. the mapped trees, at their own size
  for (const it of (d.props && d.props.items) || []) if (it.k === 'tree') add(it.x, it.z, Math.max(2.5, it.r || 5), Math.max(5, it.h || 9), it.kd === 'tall' ? 'stone' : pickMix(MIX.main, hash(it.x, it.z, 1)), 'mapped');
  // 2. parks and woods: a clump every so many metres inside the polygon
  for (const a of d.areas || []) {
    if (a.k !== 'green' && a.k !== 'forest' && a.k !== 'orchard' && a.k !== 'olive') continue;
    const pts = pairs(a.p); if (pts.length < 3) continue;
    let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9; for (const p of pts) { if (p[0] < bx0) bx0 = p[0]; if (p[0] > bx1) bx1 = p[0]; if (p[1] < bz0) bz0 = p[1]; if (p[1] > bz1) bz1 = p[1]; }
    const sp = a.k === 'forest' ? 22 : a.k === 'green' ? 19 : 12, kind = a.k === 'forest' ? 'wood' : a.k === 'green' ? 'park' : a.k === 'olive' ? 'olive' : 'citrus';
    for (let gz = Math.max(z0, Math.floor(bz0 / sp) * sp); gz < Math.min(z1, bz1); gz += sp) for (let gx = Math.max(x0, Math.floor(bx0 / sp) * sp); gx < Math.min(x1, bx1); gx += sp) {
      const x = gx + hash(gx, gz, 2) * sp, z = gz + hash(gz, gx, 3) * sp;
      if (hash(x, z, 4) > (a.k === 'forest' ? 0.72 : 0.5) || !inPoly(pts, x, z)) continue;
      add(x, z, 4.6 + hash(x, z, 5) * 2.4, 8 + hash(z, x, 6) * 5, kind, 'area-' + a.k);
    }
    if (sliceOver()) yield;
  }
  // 3. the rows of the tile data
  for (const a of (d.props && d.props.areas) || []) {
    if (a.k !== 'tree_row') continue;
    const p = pairs(a.p);
    for (let i = 0; i < p.length - 1; i++) { const L = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); for (let s = 2; s < L; s += 11) add(p[i][0] + (p[i + 1][0] - p[i][0]) * s / L, p[i][1] + (p[i + 1][1] - p[i][1]) * s / L, 5, 9, 'plane', 'tree_row', true); }
  }
  // 4. along the streets
  const street = [];
  for (const r of d.roads || []) {
    if (r.br || r.tn || r.j === 'roundabout' || !r.p || r.p.length < 4) continue;
    const nm = r.n || '', lib = AVENUE.test(nm), front = FRONT.test(nm) && (r.k === 'primary' || r.k === 'secondary' || r.k === 'tertiary'), can = !lib && !front ? CANOPY.find(c => c[0].test(nm)) : null, cl = STREET[r.k];
    if (!lib && !front && !can && !cl) continue;
    const p = pairs(r.p), mid = p[p.length >> 1], zn = zoneAt ? zoneAt(mid[0], mid[1], '', 1e9) : '';
    const old = Math.hypot(mid[0], mid[1]) < 2000 || OLD_ZONES.has(zn);
    if (!lib && !front && !can && old) continue;   // the centre and its belts have the trees of their own rules
    const fast = (r.ms || 0) >= 60;
    const mix = fast ? MIX.fast : zn && !OLD_ZONES.has(zn) && Math.hypot(mid[0], mid[1]) < 6000 ? (r.k === 'residential' || r.k === 'unclassified' || r.k === 'living_street' || r.k === 'service' ? MIX.town : MIX.main) : MIX.open;
    const step = lib ? 21 : front ? 26 : can ? 22 : cl[0] * 1.8, chance = lib || front || can ? 1 : cl[1] * (fast ? 0.7 : 1), half = (r.w || 6) / 2;
    const scale = lib ? 1.45 : can ? can[2] : front ? 0.8 : 1.05;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 3) continue;
      const nx = -dz / L, nz = dx / L;
      for (let s = step * (0.3 + 0.7 * hash(a[0], a[1], 7)); s < L; s += step) {
        const cx = a[0] + dx * s / L, cz = a[1] + dz * s / L;
        for (const sg of [1, -1]) {
          if (hash(cx, cz, sg + 11) > chance) continue;
          const off = half + (fast ? 3.5 : 2.2), x = cx + nx * sg * off, z = cz + nz * sg * off;
          const sp = lib || can ? can ? can[1] : 'plane' : front ? 'palm' : pickMix(mix, hash(x, z, 5));
          street.push(x, z, 4.6 * scale * (sp === 'palm' ? 0.6 : 1) * (0.9 + hash(x, z, 9) * 0.25), (sp === 'palm' ? 8 : 9) * scale, sp);
        }
      }
    }
    if (sliceOver()) yield;
  }
  // thin the street rows evenly when they would fill more than the cap
  const room = Math.max(0, CAP - out.length / 5), n5 = street.length / 5, keep = n5 > room ? room / n5 : 1;
  for (let i = 0; i < street.length; i += 5) { if (keep < 1 && hash(street[i], street[i + 1], 13) > keep) continue; add(street[i], street[i + 1], street[i + 2], street[i + 3], street[i + 4], 'street-row', true); }
  let n = out.length / 5; if (!n) return null;
  if (n > CAP + 120) { const sk = (CAP + 120) / n; const o2 = [], t2 = []; for (let i = 0; i < out.length; i += 5) if (hash(out[i], out[i + 1], 17) < sk) { o2.push(out[i], out[i + 1], out[i + 2], out[i + 3], out[i + 4]); t2.push(tag[i / 5]); } out.length = 0; out.push(...o2); tag.length = 0; tag.push(...t2); n = out.length / 5; }
  if (globalThis.__treeAudit) for (let i = 0; i < n; i++) globalThis.__treeAudit.push([t.k, 'far_' + out[i * 5 + 4], out[i * 5], out[i * 5 + 1], 1, 'far:' + tag[i]]);   // (measuring hook of tools)
  yield;
  const fade = { value: 1 }, mesh = new THREE.InstancedMesh(crownGeo(), tileMaterial(fade), n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const x = out[i * 5], z = out[i * 5 + 1], r = out[i * 5 + 2], h = out[i * 5 + 3], g = GREENS[out[i * 5 + 4]] || GREENS.park, v = 0.88 + hash(x, z, 21) * 0.24;
    const umb = out[i * 5 + 4] === 'stone', hh = umb ? Math.max(r * 0.38, h * 0.2) : Math.max(r * 0.85, h * 0.42), y = groundY(x, z) + h - hh;   // (a stone pine is a flat umbrella on a tall bare trunk)   // the crown sits on top of its tree's height
    q.setFromAxisAngle(up, hash(x, z, 23) * 6.28); sc.set(r / 1.25 * (umb ? 1.12 : 1), hh / 1.25 * 0.95, r / 1.25 * (umb ? 1.12 : 1)); pos.set(x, y, z); m4.compose(pos, q, sc); mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, col.setRGB(g[0] * v, g[1] * (0.94 + hash(z, x, 25) * 0.12) * v, g[2] * v));
    if (sliceOver()) yield;
  }
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; mesh.name = 'trees_far'; mesh.castShadow = false; mesh.receiveShadow = false; mesh.computeBoundingSphere();
  const gr = new THREE.Group(); gr.name = 'treefar'; gr.add(mesh); gr.userData.tris = n * 8; gr.userData.fade = fade;
  return gr;
}
