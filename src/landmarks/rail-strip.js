// Shared railway drawing for the landmark lanes (centro-nord: the Palermo-Trapani line; sud: the Brancaccio and Guadagna yards). The tiles carry no railway, so tracks (OSM polylines, flat [x, z, ...]
// in game metres) are laid on the ground as a ballast strip with sleepers and two rails painted on it, 3.4 m wide, one strip per track, so a double track reads as four rails. Pieces are at most
// 15 m long and are grouped in 250 m cells, one landmark per cell. Three more things come with it:
//   * trees, bushes and weeds keep off a corridor along every track (circles in TREE_CLEAR and WEED_CLEAR, src/props/tree-clear.js);
//   * contact-line masts (a pole and a cantilever arm, 19 triangles) every 50 m on the open side of the longer tracks, only where the caller says the line is electrified (`masts`);
//   * `cuts` [x, z, r]: where a road or path runs in a cutting under the track the strip stops, r metres each side of the point.
// Ballast colour: grey-brown, darker than fresh concrete (Mapillary 2832122597002482, the San Lorenzo Colli crossing; Esri aerial of La Malfa and of the Brancaccio yard).
import * as THREE from 'three';
import { defMat, part, groundY, initShared, begin, end, RNG } from './lmc-kit.js';
import { TREE_CLEAR, WEED_CLEAR } from '../props/tree-clear.js';

const STEP = 15, CELL = 250, W = 3.4, CLEAR_R = 6.5, CLEAR_GRID = 8;
let READY = false, post, arm;
function mats() {
  if (READY) return; READY = true; initShared();
  defMat('railStrip', 128, 96, [W, 3], (g, w, h) => {   // 37.6 px per metre across, 32 along; canvas y runs along the track
    const r = RNG(9811);
    // Broken stone. Give each chip a sunlit top and an occluded lower
    // face in one upload rather than thousands of individual canvas calls.
    const image = g.createImageData(w, h), pixels = image.data;
    for (let y = 0; y < h; y += 2) {
      const edge = 6 + Math.round(r()*4), end = w - 6 - Math.round(r()*4);
      for (let x = edge; x < end;) {
        const size = 1 + Math.floor(r()*3), tone = 73 + Math.floor(r()*76);
        const warm = Math.floor(r()*16), i = 4*(x + y*w);
        const flip = r() < .3;
        for (let j = 0; j < size; j++) {
          const lit = tone + (j ? 5 : 19), shadow = tone - (j === size-1 ? 22 : 6);
          const a = i + j*4 + (flip ? w*4 : 0), b = i + j*4 + (flip ? 0 : w*4);
          pixels[a] = lit+warm; pixels[a+1] = lit+3; pixels[a+2] = lit-6; pixels[a+3] = 255;
          pixels[b] = shadow+warm; pixels[b+1] = shadow+3; pixels[b+2] = shadow-6; pixels[b+3] = 255;
        }
        x += size;
      }
    }
    g.putImageData(image, 0, 0);
    const box = (x, y, dx, dy, c) => { g.fillStyle = c; g.fillRect(x, y, dx, dy); };
    for (const x of [37, 91]) {
      const rust = g.createLinearGradient(x - 14, 0, x + 14, 0);
      rust.addColorStop(0, '#7b432600'); rust.addColorStop(.5, '#63311d88'); rust.addColorStop(1, '#7b432600');
      box(x - 14, 0, 28, h, rust);
    }
    for (let k = 0; k < 5; k++) {
      const y = Math.round(k*h/5) + 4;
      const concrete = k % 2 ? '#988d7b' : '#a99b87';
      // Worn waists and raised pads beneath each fastening.
      box(15, y, 100, 11, '#2d231ca6'); box(15, y, 98, 8, concrete);
      box(15, y, 98, 1, '#d5c9b6'); box(15, y+7, 98, 1, '#74614e');
      box(48, y+1, 32, 6, '#59493c5c'); box(48, y+1, 32, 1, '#726257');
      box(48, y+6, 32, 1, '#c3b59f');
      for (let i = 0; i < 16; i++) box(15 + r()*96, y+1+r()*5, 2, 1, '#3d342b44');
      for (const x of [37, 91]) {
        box(x-8, y, 16, 9, '#403128'); box(x-7, y+1, 14, 6, '#685141');
        for (const dx of [-6, 3]) {
          box(x+dx, y+1, 3, 5, '#a35934'); box(x+dx, y+2, 3, 1, '#d5a579');
          box(x+dx+1, y+3, 1, 2, '#3b2e25');
        }
      }
    }
    for (const x of [37, 91]) { // 1.435 m gauge, oxidised foot and polished railhead
      box(x - 3, 0, 6, h, '#543525'); box(x - 2, 0, 4, h, '#362b25');
      box(x - 1, 0, 2, h, '#a4a299'); box(x - 1, 0, 1, h, '#dfdbcb');
    }
  }, { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, noShadow: true, side: THREE.DoubleSide });
  defMat('railMast', 32, 128, [1, 1], (g, w, h) => {
    g.fillStyle = '#64635d'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3b4042'; g.fillRect(4, 0, 24, h);
    g.fillStyle = '#909398'; g.fillRect(0, 0, 3, h); g.fillRect(29, 0, 3, h);
    for (let y = 0; y < h; y += 12) {
      g.fillStyle = '#737875'; g.fillRect(0, y, w, 2);
      g.fillStyle = '#a5a49e'; g.fillRect(0, y, w, 1);
    }
    g.fillStyle = '#817161'; g.fillRect(0, 114, w, 14);
    g.fillStyle = '#b8a793'; g.fillRect(0, 114, w, 1);
  });
  // The two templates are read by the landmark merger; never instantiate
  // two BoxGeometries for each individual mast. Omit the buried post base.
  post = new THREE.BoxGeometry(.28, 6.2, .28);
  const idx = [...post.index.array], bottom = post.groups.find(group => group.materialIndex === 3);
  idx.splice(bottom.start, bottom.count); post.setIndex(idx); post.clearGroups();
  // Three-sided steel profile has one closed outer end. The other end
  // penetrates the mast, so keep only the cap facing away from the post.
  arm = new THREE.CylinderGeometry(.115, .115, 2.7, 3).rotateZ(Math.PI / 2);
  const sides = arm.groups[0], tip = arm.groups[2];
  arm.setIndex([...arm.index.array.slice(0, sides.count), ...arm.index.array.slice(tip.start, tip.start + tip.count)]);
  arm.clearGroups();
}

// pl: polylines; opts { name, masts: bool, cuts: [[x, z, r]], mastEvery: 50, mastMin: 120 (a track shorter than this gets no masts) }. Returns landmark entries.
export function railLandmarks(pl, o = {}) {
  const cells = new Map(), masts = new Map(), cuts = o.cuts || [], every = o.mastEvery || 50;
  const cell = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
  const cut = (x, z) => cuts.some(c => Math.hypot(x - c[0], z - c[1]) < c[2]);
  const near = cuts.length ? (x, z) => cuts.some(c => Math.hypot(x - c[0], z - c[1]) < c[2] + 20) : () => false;
  const clearSeen = new Set();
  const dist = (x, z, skip) => { let best = 1e9; pl.forEach((q, qi) => { if (qi === skip) return; for (let i = 0; i + 3 < q.length; i += 2) { const dx = q[i + 2] - q[i], dz = q[i + 3] - q[i + 1], t = Math.max(0, Math.min(1, ((x - q[i]) * dx + (z - q[i + 1]) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(x - q[i] - dx * t, z - q[i + 1] - dz * t)); } }); return best; };
  pl.forEach((p, wi) => {
    let along = 0, total = 0, nextMast = 20 + (wi % 5) * 7;
    for (let i = 0; i + 3 < p.length; i += 2) total += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / (L || 1), uz = (bz - az) / (L || 1);
      const n = Math.max(1, Math.ceil(L / (near(ax, az) || near(bx, bz) ? 3 : STEP)));
      for (let k = 0; k < n; k++) {
        const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n;
        if (!cut((x0 + x1) / 2, (z0 + z1) / 2)) { const key = cell((x0 + x1) / 2, (z0 + z1) / 2); let a = cells.get(key); if (!a) cells.set(key, a = []); a.push([x0, z0, x1, z1, wi, (along + L * k / n) / 3]); }
      }
      for (let t = 0; t < L; t += 4) {   // keep the trees off a corridor, one circle per 8 m cell
        const x = ax + ux * t, z = az + uz * t, key = Math.round(x / CLEAR_GRID) + ',' + Math.round(z / CLEAR_GRID);
        if (!clearSeen.has(key)) { clearSeen.add(key); TREE_CLEAR.push([x, z, CLEAR_R]); WEED_CLEAR.push([x, z, CLEAR_R]); }
      }
      if (o.masts && total >= (o.mastMin || 120)) {
        while (nextMast < along + L) {
          const t = nextMast - along, x = ax + ux * t, z = az + uz * t, nx = -uz, nz = ux;
          // the open side: the one with no other track within 5.5 m of the mast foot (so on a double track the masts stand outside, in a yard only at its edge)
          let side = 0;
          for (const s of [1, -1]) if (dist(x + nx * 2.7 * s, z + nz * 2.7 * s, wi) > 5.5 && !cut(x, z)) { side = s; break; }
          if (side) { const key = cell(x, z); let a = masts.get(key); if (!a) masts.set(key, a = []); a.push([x + nx * 2.7 * side, z + nz * 2.7 * side, -side, nx, nz]); }
          nextMast += every;
        }
      }
      along += L;
    }
  });
  const build = key => {
    mats();
    const pcs = cells.get(key) || [], ms = masts.get(key) || [], pos = [], uv = [], nor = [];
    const all = [...pcs.map(q => groundY(q[0], q[1])), ...ms.map(m => groundY(m[0], m[1]))];
    begin(Math.min(...all) - 1);
    for (const [x0, z0, x1, z1, wi, v0] of pcs) {
      const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, nx = -uz * W / 2, nz = ux * W / 2, e = 0.25;   // a quarter metre of overlap hides the gap at a bend
      const ax = x0 - ux * e, az = z0 - uz * e, bx = x1 + ux * e, bz = z1 + uz * e, eps = 0.07 + (wi % 7) * 0.004, v1 = v0 + (L + 2 * e) / 3;
      const c = [[ax + nx, az + nz, 0, v0 - e / 3], [ax - nx, az - nz, 1, v0 - e / 3], [bx - nx, bz - nz, 1, v1 - e / 3], [bx + nx, bz + nz, 0, v1 - e / 3]];
      for (const i of [0, 2, 1, 0, 3, 2]) { const q = c[i]; pos.push(q[0], groundY(q[0], q[1]) + eps, q[1]); uv.push(q[2], q[3]); nor.push(0, 1, 0); }   // wound upwards, so the double-sided lighting takes the up normal
    }
    if (pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      part('railStrip', g, { uv: 'keep', noao: true });
    }
    for (const [x, z, s, nx, nz] of ms) {   // a pole 6 m high and a 2.6 m arm reaching over the track
      const y = groundY(x, z), ry = Math.atan2(-nz, nx) ;
      part('railMast', post, { p: [x, y + 3.1, z], ry, uv: 'keep', noao: true });
      part('railMast', arm, { uv: 'keep', p: [x + nx * s * 1.31, y + 5.9, z + nz * s * 1.31], ry: ry + (s < 0 ? Math.PI : 0), noao: true });
    }
    return end((o.name || 'Binari') + ' ' + key);
  };
  const keys = new Set([...cells.keys(), ...masts.keys()]);
  return [...keys].map(key => { const [i, j] = key.split(',').map(Number); return { name: (o.name || 'Binari') + ', riquadro ' + key, x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, radius: 180, skipIds: [], build: () => build(key) }; });
}
