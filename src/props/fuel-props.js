// Petrol stations (12 Dec 2026, outskirts nord lane). Called from generate() and instantiate() in src/props/props.js, one hook each; nothing here runs per frame.
//
// The baked tiles carry about 140 amenity=fuel points (props.items, am 'fuel') along every main road of the outskirts, and none of them drew anything. Mapillary street photos (looked at, not stored; outskirts/nord/fuel/photos,
// sheets sheet-fuel-*.jpg) and the Esri aerial (aer116, aer119, aer136, 0.24 m/px) show the same station everywhere: a thin flat canopy on square pillars, parallel to the road, about 5 m up, with a coloured fascia band
// and a pale underside, 10 to 27 m long and 7 to 14 m deep; pump islands under it with two pumps each; a one-storey kiosk or shop behind; a price totem on a pole at the kerb; tarmac forecourt open to the road.
// Colours read from the photos: Eni yellow (Via Oreto side road 517,3078; Viale Regione Siciliana 18), Q8 and IP blue, Esso red and white.
// Built here: one station per entry of FUEL_SITES (src/props/fuel-sites.js, made by the planner src/props/fuel-plan.js with ?fuelplan and tools/fuel-sites.mjs): the canopy turned to the nearest road that is not a service
// lane, pump rows 5.8 m or more clear of any road's edge, 1 to 4 islands, a kiosk unless a building is mapped behind, a totem at the kerb, a tarmac apron. The fascia is one of five plain two-colour schemes (the
// operator's name tag picks the colour the photos show for Eni, Q8, IP and Esso; no name or logo is drawn; every other station is hashed). Each tile builds the sites whose centre lies in it, ONE merged vertex-coloured
// mesh (one draw call) drawn within FUEL_FAR; other props are kept off by occAdd and generic trees by TREE_CLEAR circles. Pillars, pumps and kiosk are solid (siteWalls, registered by src/landmarks/lmc-out-fuel.js).
// Not placed: see the list in the round-2 report; within 40 m of the Roccella station landmark.
// Not verified: the canopy size of stations other than the ones measured on the aerial (fuel-overrides.js); the OSM point is taken as the middle of the forecourt.
import * as THREE from 'three';
import { TREE_CLEAR } from './tree-clear.js';
import { weldModel } from '../core/core.js';
import { panels, stationMaterial } from './forecourt.js';
import { MB } from './yard-props.js';
import { FUEL_SITES } from './fuel-sites.js';
import { planStations } from './fuel-plan.js';

const hh = Math.hypot;
export const FUEL_FAR = 340;   // m: drawn within this (cull loop of props.js)
const NOFUEL = typeof location !== 'undefined' && location.search.includes('nofuel');   // ?nofuel: no stations (for before / now pictures)
// generic trees keep off every forecourt (the circles are added once, before any tile is built; the canopy's half diagonal is about 14 m)
if (!NOFUEL) for (const t of FUEL_SITES) TREE_CLEAR.push([t.x, t.z, 13]);

const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const K = h => rgb(h).map(v => Math.pow(v, 2.2));

const TARMAC = K('#47484b'), UNDER = K('#bdbfbd'), ROOF = K('#d8d8d4'), PILLAR = K('#dcdcd6'), ISLAND = K('#9b9c98'), WHITE = [1,1,1], POLE = K('#8a8c8f');
const PANEL = K('#e6e6e0');
const KIOSK = ['#d9d4c6', '#c9c4b6', '#e6e2d6', '#b9b4a6'].map(K);
// five plain two-colour fascia schemes: band, stripe (the colours of the Eni, Q8, Esso, Agip, IP canopies of the photos, without a name or a mark)
const SCHEMES = [['#e2b91c', '#f1efe6'], ['#2a5da8', '#f1efe6'], ['#c4302b', '#f1efe6'], ['#2f7d4a', '#f1efe6'], ['#f1efe6', '#e0742a']].map(([a, b]) => [K(a), K(b)]);
// quads facing +z / -z (QZ); d is the way they face
const QZ = (m, col, z, x0, x1, y0, y1, d) => d > 0 ? m.quad(col, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], 1) : m.quad(col, [x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], 1);
// Map selected faces before the tile rotation. MB emits two triangles
// per face. Their winding gives the horizontal reading direction.
function finish(m, name, faces=1, axis=2) {
  const [x,y,w,h]=panels[name];
  for(let i=m.p.length-18*faces;i<m.p.length;i+=18){
    const p=m.p, u=(axis+1)%3, v=(axis+2)%3;
    const cross=(p[i+3+u]-p[i+u])*(p[i+6+v]-p[i+v])-(p[i+3+v]-p[i+v])*(p[i+6+u]-p[i+u]);
    if(!cross)continue;
    const a=axis===0?2:0, b=axis===1?2:1;
    const flip=axis===0?cross>0:cross<0;
    for(let j=i;j<i+18;j+=3){
      const left=(p[j+a]===Math.min(p[i+a],p[i+6+a]))!==flip;
      const top=p[j+b]===Math.max(p[i+b],p[i+6+b]);
      m.sheet[j/3*2]=(x+(left?0:w))/512;
      m.sheet[j/3*2+1]=1-(y+(top?0:h))/256;
    }
  }
}

// One station around the origin: local +x along the road, +z away from it, y up.
// the islands (z of each), the pumps and the pillars of a canopy, shared by the drawing and the collision walls
export function layout(L, D, I) {
  const iz = []; for (let i = 0; i < I; i++) iz.push(-D / 2 + (i + 0.5) * D / I);
  const pumps = [], pillars = [], ncol = L > 21 ? 6 : 4;
  // On short islands the old pair at ±20% of length intersected the
  // supports. Keep the pumps on the island with 20 cm to the pillar.
  const offset=Math.min(L*.2,L*.5-3.9);
  for (const z of iz) for (const px of I > 3 ? [0] : offset<.5 ? [-L*.5+1.9,L*.5-1.9] : [-offset,offset]) pumps.push([px, z]);
  const cz = iz.length > 1 ? [iz[0], iz[iz.length - 1]] : iz, cx = ncol >= 6 && I < 3 ? [-L / 2 + 3, 0, L / 2 - 3] : [-L / 2 + 3, L / 2 - 3];
  for (const z of cz) for (const x of cx) pillars.push([x, z]);
  return { iz, pumps, pillars };
}
// Four outward-facing sides. No top hidden inside another panel or
// between a support and the soffit, and no overlapping stripe at distance.
function cladding(m, col, x0, x1, z0, z1, low, high, shade) {
  m.quad(col, [x0,low,z1], [x1,low,z1], [x1,high,z1], [x0,high,z1], shade);
  m.quad(col, [x1,low,z0], [x0,low,z0], [x0,high,z0], [x1,high,z0], shade);
  m.quad(col, [x0,low,z0], [x0,low,z1], [x0,high,z1], [x0,high,z0], shade);
  m.quad(col, [x1,low,z1], [x1,low,z0], [x1,high,z0], [x1,high,z1], shade);
}
function station(m, o) {
  const { L, D, I, H, k, kiosk, ks } = o;
  const [band, stripe] = SCHEMES[k];
  const x0 = -L / 2, x1 = L / 2, z0 = -D / 2, z1 = D / 2;
  // Viale Regione Siciliana: pale casing around the yellow ribbon.
  // https://assets.gds.it/2018/06/distributore-rapinato-800x800.jpg
  const soffit = H-.42, top = H+.27;
  const shell = k === 0 ? stripe : band, ribbon = k === 0 ? band : stripe;
  cladding(m, shell, x0, x1, z0, z1, soffit, H-.12, .83);
  cladding(m, ribbon, x0, x1, z0, z1, H-.12, H+.04, 1);
  cladding(m, shell, x0, x1, z0, z1, H+.04, top, 1);
  m.quad(ROOF, [x0,top,z1], [x1,top,z1], [x1,top,z0], [x0,top,z0]);
  finish(m,"roof",1,1);
  m.quad(UNDER, [x0,soffit,z0], [x1,soffit,z0], [x1,soffit,z1], [x0,soffit,z1]);
  finish(m,"ceiling",1,1);
  // Thin recessed fixtures, facing down, in two rows above the lanes.
  for (const x of [-L*.28,L*.28]) for (const z of [-D*.25,D*.25]){
    const y=H-.44;
    m.quad(WHITE,[x-.85,y,z-.14],[x+.85,y,z-.14],[x+.85,y,z+.14],[x-.85,y,z+.14]);
    finish(m,"light",1,1);
  }
  // islands (along the road), a pair of pumps on each
  const { iz, pumps, pillars } = layout(L, D, I), il = L / 2 - 1.5;
  for (const z of iz) m.frust(0, [-il, z - 0.55, il, z + 0.55], 0.17, [-il, z - 0.55, il, z + 0.55], ISLAND, 0.8, 1);
  for (const [px, z] of pumps) {   // both long faces show the controls and hoses
    m.box(px - 0.3, 0.17, z - 0.22, px + 0.3, 1.75, z + 0.22, WHITE, 0.85, 1);
    finish(m,"pump",5);
  }
  for (const [x, z] of pillars) {
    cladding(m, PILLAR, x-.4, x+.4, z-.55, z+.55, .17, soffit, .91);
    finish(m,"pillar",4,0); finish(m,"pillar",4);
  }
  // the kiosk behind the canopy
  if (kiosk) {
    const { x, z, w, d } = ks, kh = 3.1, r = [x - w / 2, z - d / 2, x + w / 2, z + d / 2], zf = z - d / 2 - 0.01;
    m.frust(0, r, kh, r, ks.col, 0.8, 1);
    const ro = [r[0] - 0.25, r[1] - 0.25, r[2] + 0.25, r[3] + 0.25]; m.frust(kh, ro, kh + 0.3, ro, band, 0.85, 1);
    QZ(m, WHITE, zf, x - w / 2 + 0.6, x + w / 2 - 1.8, 0.9, 2.4, -1);   // the glazed front toward the canopy, a door beside it
    finish(m,"window");
    QZ(m, WHITE, zf, x + w / 2 - 1.6, x + w / 2 - 0.7, 0, 2.2, -1);
    finish(m,"door");
  }
}

// the price totem: a pole, a self-service panel with a stripe, and a pale panel with two price rows (illustrative prices); both faces look along the road (+x and -x)
function totem(m, x, z, band) {
  m.box(x - 0.12, 0, z - 0.12, x + 0.12, 3.0, z + 0.12, POLE, 0.8, 1);
  m.box(x - 0.1, 4.4, z - 0.8, x + 0.1, 5.6, z + 0.8, WHITE, 0.85, 1);
  finish(m,"self",5,0);
  m.box(x - 0.11, 4.4, z - 0.8, x + 0.11, 4.5, z + 0.8, band, 0.85, 1);
  m.box(x - 0.1, 3.0, z - 0.8, x + 0.1, 4.4, z + 0.8, PANEL, 0.85, 1);
  finish(m,"rates",5,0);
}

// The solid parts of a site as wall segments [x0, z0, x1, z1] in world coordinates: a cross for each pillar, a segment along each pump, the kiosk's four sides (src/landmarks/lmc-out-fuel.js registers them).
export function siteWalls(t) {
  const W = (lx, lz) => [t.x + lx * t.c + lz * t.s, t.z - lx * t.s + lz * t.c], seg = (a, b) => [...W(...a), ...W(...b)], out = [], { pumps, pillars } = layout(t.L, t.D, t.I);
  for (const [x, z] of pillars) out.push(seg([x - 0.45, z - 0.6], [x + 0.45, z + 0.6]), seg([x - 0.45, z + 0.6], [x + 0.45, z - 0.6]));
  for (const [x, z] of pumps) out.push(seg([x - 0.3, z], [x + 0.3, z]));
  if (t.ki) { const [x, z, w, d] = t.ki, r = [x - w / 2, z - d / 2, x + w / 2, z + d / 2]; out.push(seg([r[0], r[1]], [r[2], r[1]]), seg([r[2], r[1]], [r[2], r[3]]), seg([r[2], r[3]], [r[0], r[3]]), seg([r[0], r[3]], [r[0], r[1]])); }
  const foot = [t.x,t.z,t.x,t.z];
  const posts = pillars.length * 2;
  for (let i=0;i<out.length;i++) {
    out[i].railFoot = foot;
    out[i].railHeight = i < posts ? t.H + .27 : i < posts + pumps.length ? 1.75 : 3.4;
  }
  return out;
}
// The fences of a tile with the pieces that run through a site's forecourt cut out (a landmark's clearFences hook): every segment is clipped against the site's rectangle and the parts outside are kept.
export function clipFences(fences, t) {
  if (!t.cr) return fences;
  const [hx, z0, z1] = t.cr, out = [], loc = (x, z) => { const dx = x - t.x, dz = z - t.z; return [dx * t.c - dz * t.s, dx * t.s + dz * t.c]; };   // world -> local
  for (const f of fences) {
    const p = f.p; if (!p || p.length < 4) { out.push(f); continue; }
    let run = null, hit = false; const runs = [];
    const flush = () => { if (run && run.length >= 4) runs.push(run); run = null; };
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [ax, az] = loc(p[i], p[i + 1]), [bx, bz] = loc(p[i + 2], p[i + 3]);
      let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;   // the part of the segment inside the rectangle: [t0, t1]
      for (const [pp, qq] of [[-dx, ax + hx], [dx, hx - ax], [-dz, az - z0], [dz, z1 - az]]) { if (pp === 0) { if (qq < 0) { t0 = 2; } } else { const r = qq / pp; if (pp < 0) { if (r > t0) t0 = r; } else if (r < t1) t1 = r; } }
      if (t0 >= t1) { if (!run) run = [p[i], p[i + 1]]; run.push(p[i + 2], p[i + 3]); continue; }
      hit = true;
      const X = u => [p[i] + (p[i + 2] - p[i]) * u, p[i + 1] + (p[i + 3] - p[i + 1]) * u];
      if (t0 > 0) { if (!run) run = [p[i], p[i + 1]]; run.push(...X(t0)); }
      flush();
      if (t1 < 1) run = [...X(t1), p[i + 2], p[i + 3]];
    }
    flush();
    if (!hit) out.push(f); else for (const r of runs) out.push({ ...f, p: r });
  }
  return out;
}

const PLAN = typeof location !== 'undefined' && location.search.includes('fuelplan');
export function* fuelSet(env, items, over) {
  if (NOFUEL) return null;
  if (PLAN) {   // planning run (see fuel-plan.js): log what the rule would place, build nothing
    const r = yield* planStations(env, items, over);
    if (r) { for (const t of r.out) console.log('FUELPLAN ' + JSON.stringify(t)); for (const f of r.fails) console.log('FUELFAIL ' + JSON.stringify(f)); }
    return null;
  }
  const { S } = env, mine = FUEL_SITES.filter(t => t.x >= S.x0 && t.x < S.x1 && t.z >= S.z0 && t.z < S.z1);   // (a station belongs to the tile of its centre; its geometry may cross the border)
  if (!mine.length) return null;
  const out = new MB(), uv=[];
  for (const t of mine) {
    const sc = SCHEMES[t.k], base = env.gy(t.x, t.z), sub = new MB(), W = (lx, lz) => [t.x + lx * t.c + lz * t.s, t.z - lx * t.s + lz * t.c];
    sub.sheet=[];
    station(sub, { L: t.L, D: t.D, I: t.I, H: t.H, k: t.k, kiosk: !!t.ki, ks: t.ki && { x: t.ki[0], z: t.ki[1], w: t.ki[2], d: t.ki[3], col: KIOSK[t.ki[4]] } });
    if (t.to) totem(sub, t.to[0], t.to[1], sc[0]);
    for (let i = 0; i < sub.p.length; i += 3) { const lx = sub.p[i], lz = sub.p[i + 2]; out.p.push(t.x + lx * t.c + lz * t.s, base + sub.p[i + 1], t.z - lx * t.s + lz * t.c); }
    out.c.push(...sub.c);
    for(let i=0;i<sub.p.length/3*2;i++)uv.push(sub.sheet[i]??-1);
    if (t.ap) { const back = t.D / 2 + 3.5, q4 = [[-t.ap[1], t.ap[0]], [t.ap[1], t.ap[0]], [t.ap[1], back], [-t.ap[1], back]].map(([lx, lz]) => { const w = W(lx, lz); return [w[0], env.gy(w[0], w[1]) + 0.05, w[1]]; });  out.quad(TARMAC, q4[0], q4[3], q4[2], q4[1], 1); for(let i=0;i<12;i++)uv.push(-1); }
    for (let lx = -t.L / 2; lx <= t.L / 2 + 0.1; lx += 4.5) for (const lz of [-t.D / 2, 0, t.D / 2]) { const w = W(lx, lz); env.occAdd(w[0], w[1], 3); }
    if (t.ki) { const w = W(t.ki[0], t.ki[1]); env.occAdd(w[0], w[1], t.ki[2] / 2 + 1); }
  }
  const geo=out.geo();
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return { geo:weldModel(geo), n:mine.length };
}

export function fuelMeshes(set, parent, win) {
  const g = set.geo; g.computeBoundingSphere();
  const m = new THREE.Mesh(g, stationMaterial(win)); m.name = 'prop_fuel'; m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.boundingSphere = g.boundingSphere;
  m.userData.kind = 'fuel'; m.userData.maxd = FUEL_FAR; m.userData.shadowd = 60; parent.add(m);
  return { meshes: [m], geos: [g], tris: (g.index||g.attributes.position).count / 3 };
}
