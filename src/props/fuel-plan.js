// Planner for the petrol stations (12 Dec 2026, outskirts nord lane). Not used while playing: with ?fuelplan the props pass of every tile runs it and logs one FUELPLAN line per station it can place (and FUELFAIL for
// the others); tools/fuel-sites.mjs turns those lines into src/props/fuel-sites.js, the table the game builds from (so a station is built once, by the tile of its fuel point, and its walls and skipped buildings are static).
// The rule, per fuel point (points within 40 m are one station): the canopy is turned to the nearest road that is not a service lane (its direction over 28 m; for a corner site the crossing road is tried too) and
// set so every pump row stands 5.8 m or more clear of any road's edge; the kit's size first, then smaller canopies and shifts along the road where a building or a wall is in the way. A second, relaxed pass for
// the stations still unplaced treats low small mapped buildings near the point (under 8 m, under 1500 m2, the map's drawing of the canopy or the shop) as the station itself (they are listed in the site's skip ids)
// and the walls across the forecourt as removable (clipped out of the tile's fences).
import { OVERRIDE } from './fuel-overrides.js';

const hh = Math.hypot;
const hash = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
// The operator's name tag only picks one of the plain schemes where the photos show the colour of that canopy (Eni yellow, Q8 and IP blue, Esso red and white); every other operator, and the unnamed, take a hashed one.
const BRAND_SCHEME = n => /^(eni|agip)\b/i.test(n) ? 0 : /^q8/i.test(n) || /^ip\b/i.test(n) ? 1 : /^esso/i.test(n) ? 2 : null;
const r1 = v => Math.round(v * 10) / 10;

export function* planStations(env, items, over) {
  const all = items.filter(i => i.am === 'fuel'), cl = [], out = [], fails = [];
  for (const it of all) { const c = cl.find(q => hh(q.x - it.x, q.z - it.z) < 40); if (!c) cl.push({ x: it.x, z: it.z, n: it.n || '', key: Math.round(it.x) + ',' + Math.round(it.z) }); else if (!c.n && it.n) c.n = it.n; }
  const S = env.S, bl = env.bl;
  const fseg = []; for (const f of S.fences || []) { if (f.k !== 'w' && f.k !== 'f' && f.k !== 'r') continue; const q = f.p; if (!q) continue; for (let i = 0; i + 3 < q.length; i += 2) fseg.push(q[i], q[i + 1], q[i + 2], q[i + 3]); }
  const nearFence = (x, z, d) => { for (let i = 0; i < fseg.length; i += 4) { const ax = fseg[i], az = fseg[i + 1], dx = fseg[i + 2] - ax, dz = fseg[i + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); if (hh(x - ax - dx * t, z - az - dz * t) < d) return true; } return false; };
  const main = r => r.k !== 'service' && !r.br && !r.tn && r.k !== 'motorway' && r.k !== 'motorway_link' && r.k !== 'trunk';
  const edgeOf = (x, z) => { const nr = env.nearRoad(x, z, 30, main); return nr ? nr.d - (nr.road.w || 6) / 2 : 99; };
  const area = p => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.abs(a) / 2; };
  const distSeg = (x, z, ring, d) => { for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)); if (hh(x - a[0] - dx * t, z - a[1] - dz * t) < d) return true; } return false; };

  function attempt(c, relax) {
    const seed = c.x * 0.113 + c.z * 0.071, ov = OVERRIDE[c.key] || {};
    const ref0 = env.nearRoad(c.x, c.z, 70, main) || env.nearRoad(c.x, c.z, 70);
    if (!ref0) return null;
    // low small mapped buildings near the point: the map's drawing of the canopy or shop
    const ign = new Set();
    if (relax) for (let i = 0; i < bl.length; i++) { const b = S.bdata[i]; if (!b || !b.p || (b.h || 0) > 8 || area(b.p) > 1500) continue; for (let q = 0; q < b.p.length; q += 2) if (hh(b.p[q] - c.x, b.p[q + 1] - c.z) < 30) { ign.add(bl[i]); break; } }
    const inBx = (x, z) => { const o = env.bAt(x, z); return !!o && !ign.has(o); };
    const nearWx = (x, z, d) => { if (!ign.size) return env.nearWall(x, z, d); for (const o of bl) { if (ign.has(o) || x < o.x0 - d || x > o.x1 + d || z < o.z0 - d || z > o.z1 + d) continue; if (distSeg(x, z, o.outer, d)) return true; } return false; };
    const refs = [ref0], ref2 = main(ref0.road) && env.nearRoad(c.x, c.z, 40, r => main(r) && r !== ref0.road);
    if (ref2 && Math.abs(ref2.tx * ref0.tx + ref2.tz * ref0.tz) < 0.8) refs.push(ref2);
    const I0 = ov.I || (hash(seed, 1.3) < 0.5 ? 2 : hash(seed, 1.7) < 0.7 ? 3 : 4), L0 = ov.L || 15 + Math.floor(hash(seed, 2.1) * 13), H = r1(4.9 + hash(seed, 3.1) * 0.5);
    const k = BRAND_SCHEME(c.n) ?? Math.floor(hash(seed, 4.1) * 5);
    for (const ref of refs) {
      const hw = (ref.road.w || 6) / 2, isMain = main(ref.road);
      let tx = ref.tx, tz = ref.tz; const pa = env.nearRoad(ref.px + tx * 14, ref.pz + tz * 14, 6, r => r === ref.road), pb = env.nearRoad(ref.px - tx * 14, ref.pz - tz * 14, 6, r => r === ref.road);
      if (pa && pb) { const dx = pa.px - pb.px, dz = pa.pz - pb.pz, dl = hh(dx, dz); if (dl > 10) { tx = dx / dl; tz = dz / dl; } }
      let nx = -tz, nz = tx; if (nx * (c.x - ref.px) + nz * (c.z - ref.pz) < 0) { nx = -nx; nz = -nz; }
      const e0 = isMain ? Math.max(0, ref.d - hw) : 0, sN = nx, cN = nz;   // local (lx, lz) -> world: x = cx + lx cN + lz sN, z = cz - lx sN + lz cN (+lz is away from the road, +lx along it)
      for (const [fl, fi] of ov.L ? [[1, I0]] : [[1, I0], [0.8, I0], [0.65, Math.min(I0, 2)], [0.5, 2], [0.4, 1]]) {
        const I = fi, L = Math.max(fi === 1 ? 9 : 11, Math.round(L0 * fl)), D = ov.D || r1(Math.max(I * 4.1 + 0.8, 7)), qmin = 6.3 + D / 2;
        for (const dq of [0, 3, 6, 9, 13]) for (const dt of [0, 7, -7, 14, -14, 21, -21, 28, -28]) {
          let q = Math.max(e0, qmin) + dq; if (!isMain) q = dq * 0.5;
          const cxw = (isMain ? ref.px + nx * (hw + q) : c.x) + dt * cN, czw = (isMain ? ref.pz + nz * (hw + q) : c.z) - dt * sN;
          const W = (lx, lz) => [cxw + lx * cN + lz * sN, czw - lx * sN + lz * cN];
          let good = true, g0 = 1e9, g1 = -1e9;
          for (const lx of [-L / 2 - 1, -L / 4, 0, L / 4, L / 2 + 1]) { for (const lz of [-D / 2 - 3, -D / 2, 0, D / 2 + 1]) {
            const [wx, wz] = W(lx, lz);
            if (inBx(wx, wz) || nearWx(wx, wz, 1.2) || (!relax && nearFence(wx, wz, 1.0)) || (lz > -D / 2 - 1 && env.occHit(wx, wz, 1.5)) || edgeOf(wx, wz) < (lz > D / 2 || lz < -D / 2 - 1 ? 1.5 : relax ? 4.6 : 5.8)) { good = false; break; }
            const g = env.gy(wx, wz); g0 = Math.min(g0, g); g1 = Math.max(g1, g);
          } if (!good) break; }
          if (!good || g1 - g0 > 0.9 || g0 < 0.4) continue;
          const kw = 6 + Math.floor(hash(seed, 5.1) * 4), kd = 4 + Math.floor(hash(seed, 5.7) * 2), kx = r1((hash(seed, 6.1) - 0.5) * (L - kw - 2)), kz = r1(D / 2 + 2.6 + kd / 2);
          let kiosk = true;
          for (const [lx, lz] of [[kx - kw / 2, kz - kd / 2], [kx + kw / 2, kz - kd / 2], [kx - kw / 2, kz + kd / 2], [kx + kw / 2, kz + kd / 2], [kx, kz]]) { const [wx, wz] = W(lx, lz); if (inBx(wx, wz) || nearWx(wx, wz, 1.2) || env.occHit(wx, wz, 1.0) || edgeOf(wx, wz) < 2) kiosk = false; }
          for (const lz of [D / 2 + 4, D / 2 + 8, D / 2 + 12]) for (const lx of [-L / 3, 0, L / 3]) { const [wx, wz] = W(lx, lz); if (inBx(wx, wz)) kiosk = false; }
          // the tarmac apron from the kerb to behind the canopy where it is clear and level
          const back = r1(D / 2 + 3.5), clear = (lz0, hx) => { let gm = -1e9, gn = 1e9; for (const lx of [-hx, 0, hx]) for (const lz of [lz0, (lz0 + back) / 2, back]) { const [wx, wz] = W(lx, lz); if (inBx(wx, wz)) return false; const g = env.gy(wx, wz); gm = Math.max(gm, g); gn = Math.min(gn, g); } return gm - gn < 1.0; };
          let ap = null; for (const [lz0, hx] of isMain ? [[r1(-q + 2.4), r1(L / 2 + 5)], [r1(-q + 2.4), r1(L / 2 + 1)], [r1(-D / 2 - 2.5), r1(L / 2 + 3)], [r1(-D / 2 - 2.5), r1(L / 2 + 1)]] : [[r1(-D / 2 - 2.5), r1(L / 2 + 3)], [r1(-D / 2 - 2.5), r1(L / 2 + 1)]]) if (clear(lz0, hx)) { ap = [lz0, hx]; break; }
          // the totem at the kerb beside the canopy's end, where it stands clear
          const ttx = r1((hash(seed, 8.1) < 0.5 ? -1 : 1) * (L / 2 + 1.5)), ttz = r1(Math.max(isMain ? -q + 3.4 : -D / 2 - 4, -D / 2 - 7)), tw = W(ttx, ttz);
          const to = !inBx(tw[0], tw[1]) && !nearWx(tw[0], tw[1], 0.8) && edgeOf(tw[0], tw[1]) > 2.4 && !env.occHit(tw[0], tw[1], 0.6) ? [ttx, ttz] : null;
          // buildings the footprint (canopy, apron, kiosk) lies on, to skip; and whether a fence runs through it, to clip
          const hx = ap ? ap[1] + 0.5 : L / 2 + 3, z0 = ap ? ap[0] - 0.5 : -D / 2 - 3, z1 = Math.max(back, kiosk ? kz + kd / 2 : 0) + 0.5, skip = new Set(); let fence = false;
          for (let lx = -hx; lx <= hx; lx += 1.5) for (let lz = z0; lz <= z1; lz += 1.5) { const [wx, wz] = W(lx, lz), o = env.bAt(wx, wz); if (o && ign.has(o)) skip.add(S.bdata[bl.indexOf(o)].id); if (!fence && nearFence(wx, wz, 0.4)) fence = true; }
          return { key: c.key, x: r1(cxw), z: r1(czw), s: Math.round(sN * 1e4) / 1e4, c: Math.round(cN * 1e4) / 1e4, L, D, I, k, H, ki: kiosk ? [kx, kz, kw, kd, Math.floor(hash(seed, 7.1) * 4)] : 0, to, ap, cr: fence || skip.size ? [r1(hx), r1(z0), r1(z1)] : 0, sk: [...skip], relax: relax ? 1 : 0 };
        }
      }
    }
    return null;
  }
  for (const c of cl) {
    if (over()) yield;
    if (hh(c.x - 4067, c.z - 3141) < 40 || !env.inBounds(c.x, c.z)) continue;
    const s = attempt(c, false) || attempt(c, true);
    if (s) out.push(s); else fails.push({ key: c.key, n: c.n });
  }
  return { out, fails };
}
