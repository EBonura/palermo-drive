// The list of things to traverse: node tools/traverse/items.mjs world > items.json
// One item per path: a bridge's deck (drive both ways, walk), each road under a trench bridge, each tunnel with its approaches, each footbridge (walk).
import fs from 'fs';
const world = process.argv[2] || 'world', S = new Map();
for (const f of fs.readdirSync(world + '/tiles')) { const raw = fs.readFileSync(world + '/tiles/' + f, 'utf8'); if (!raw.includes('"structs"')) continue; for (const r of JSON.parse(raw).structs || []) if (!S.has(r.id)) S.set(r.id, r); }
const hyp = Math.hypot;
// every road of the map, for the way onto and off a structure: the test follows the real street for a few metres, not a straight line (a road that bends at the end of a bridge)
const BB = JSON.parse(fs.readFileSync(world + '/manifest.json', 'utf8')).bbox, FOOT = /footway|path|steps|cycleway|pedestrian|track|corridor|platform/;
const RG = new Map(), RC = 40, rk = (x, z) => Math.floor(x / RC) + '_' + Math.floor(z / RC);
const BG = new Map();
for (const f of fs.readdirSync(world + '/tiles')) { const d = JSON.parse(fs.readFileSync(world + '/tiles/' + f, 'utf8'));
  for (const b of d.buildings || []) { if (b.t === 'roof' || !b.p || b.p.length < 6) continue; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < b.p.length; i += 2) { x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]); z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]); }
    for (let x = Math.floor(x0 / RC); x <= Math.floor(x1 / RC); x++) for (let z = Math.floor(z0 / RC); z <= Math.floor(z1 / RC); z++) { const k = x + '_' + z; (BG.get(k) || BG.set(k, []).get(k)).push(b.p); } }
  for (const r of d.roads || []) { const p = r.p, foot = FOOT.test(r.k || '');
  for (let i = 0; i + 3 < p.length; i += 2) { const sg = { p, i, foot }, k0 = rk(Math.min(p[i], p[i + 2]) - 2, Math.min(p[i + 1], p[i + 3]) - 2), k1 = rk(Math.max(p[i], p[i + 2]) + 2, Math.max(p[i + 1], p[i + 3]) + 2);
    const [x0, z0] = k0.split('_').map(Number), [x1, z1] = k1.split('_').map(Number); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x + '_' + z; (RG.get(k) || RG.set(k, []).get(k)).push(sg); } } } }
// from (x, z) heading (ux, uz): d metres along the roads, the straightest way at each joint; a straight line where no road goes on
let LAX = false;   // only off the end of a road bridge's deck
function follow(x, z, ux, uz, d, foot) {
  const out = [], u0x = ux, u0z = uz; let left = d, guard = 0;
  while (left > 0.3 && guard++ < 40) {
    let best = null;
    for (const lax of LAX ? [0, 1] : [0]) { if (best) break;   // (lax: no road goes straight on, the road turns at a corner: two decks that meet at a right angle, Via Chiaravelli)
    for (const sg of RG.get(rk(x, z)) || []) { if (sg.foot && !foot) continue; const p = sg.p, i = sg.i, dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = hyp(dx, dz); if (l < 0.05) continue;
      const t = Math.max(0, Math.min(l, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / l)), off = hyp(x - p[i] - dx / l * t, z - p[i + 1] - dz / l * t); if (off > 0.9) continue;
      for (const dir of [1, -1]) { const room = dir > 0 ? l - t : t; if (room < 0.25) continue; const al = (dx * ux + dz * uz) / l * dir; if (lax ? al < -0.25 : al < 0.5 || (dx * u0x + dz * u0z) / l * dir < 0.2) continue; const sc = al - off * 0.2; if (!best || sc > best.sc) best = { sc, dir, room, dx: dx / l * dir, dz: dz / l * dir }; } } }
    if (!best) break;
    const go = Math.min(best.room, left); x += best.dx * go; z += best.dz * go; ux = best.dx; uz = best.dz; left -= go; out.push(x, z);
  }
  if (left > 0.3) out.push(x + ux * left, z + uz * left);
  return out;
}
const inBuilding = (x, z) => { for (const p of BG.get(rk(x, z)) || []) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; if (c) return true; } return false; };
// a footbridge that ends at a door (the pier of the Charleston, the bridge of the Castello a Mare, the station's): the walk stops 0.8 m short of the building
const clipB = (A, x, z) => { const o = []; let px = x, pz = z; for (let i = 0; i < A.length; i += 2) { const l = hyp(A[i] - px, A[i + 1] - pz), n = Math.max(1, Math.ceil(l / 0.4)); for (let k = 1; k <= n; k++) { const qx = px + (A[i] - px) * k / n, qz = pz + (A[i + 1] - pz) * k / n;
  if (inBuilding(qx, qz)) { const t = Math.max(0, (k - 2) / n); if (t > 0) o.push(px + (A[i] - px) * t, pz + (A[i + 1] - pz) * t); return o; } } o.push(A[i], A[i + 1]); px = A[i]; pz = A[i + 1]; } return o; };
const extR = (p, d, foot) => { const n = p.length, la = hyp(p[2] - p[0], p[3] - p[1]) || 1, lb = hyp(p[n - 2] - p[n - 4], p[n - 1] - p[n - 3]) || 1;
  const A = follow(p[0], p[1], (p[0] - p[2]) / la, (p[1] - p[3]) / la, d, foot), B = follow(p[n - 2], p[n - 1], (p[n - 2] - p[n - 4]) / lb, (p[n - 1] - p[n - 3]) / lb, d, foot);
  let A2 = foot ? clipB(A, p[0], p[1]) : A, B2 = foot ? clipB(B, p[n - 2], p[n - 1]) : B;
  if (foot && A2.length < A.length && len([p[0], p[1], ...A2]) < 2) A2 = [];   // the deck starts at the door: the walk starts on the deck (a stub of 1.4 m beside it started the walker off the deck, over the trench)
  if (foot && B2.length < B.length && len([p[n - 2], p[n - 1], ...B2]) < 2) B2 = [];
  const o = []; for (let i = A2.length - 2; i >= 0; i -= 2) o.push(A2[i], A2[i + 1]); const out = [...o, ...p, ...B2]; out.e0 = len([...o, p[0], p[1]]); out.e1 = len([p[n - 2], p[n - 1], ...B2]); return out; };
const inMap = p => { for (let i = 0; i < p.length; i += 2) if (p[i] < BB[0] + 12 || p[i] > BB[2] - 12 || p[i + 1] < BB[1] + 12 || p[i + 1] > BB[3] - 12) return false; return true; };
const ext = (p, d) => { const n = p.length, a = [p[0], p[1], p[2], p[3]], b = [p[n - 4], p[n - 3], p[n - 2], p[n - 1]]; const la = hyp(a[2] - a[0], a[3] - a[1]) || 1, lb = hyp(b[2] - b[0], b[3] - b[1]) || 1;
  return [a[0] - (a[2] - a[0]) / la * d, a[1] - (a[3] - a[1]) / la * d, ...p, b[2] + (b[2] - b[0]) / lb * d, b[3] + (b[3] - b[1]) / lb * d]; };
const rev = p => { const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
const len = p => { let l = 0; for (let i = 2; i < p.length; i += 2) l += hyp(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; };
const cut = (p, s0, s1) => { const o = []; let s = 0; for (let i = 0; i + 3 < p.length; i += 2) { const l = hyp(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1e-6, a = Math.max(0, (s0 - s) / l), b = Math.min(1, (s1 - s) / l);
  if (a < 1 && b > 0) { if (!o.length) o.push(p[i] + (p[i + 2] - p[i]) * a, p[i + 1] + (p[i + 3] - p[i + 1]) * a); o.push(p[i] + (p[i + 2] - p[i]) * b, p[i + 1] + (p[i + 3] - p[i + 1]) * b); } s += l; } return o; };
const items = [], CH = 260;
const add = (id, part, name, lvl, modes, p, w, h, core, rise, fl, hp) => { const e0 = p.e0 || 0, e1 = p.e1 || 0; const L = len(p), n = Math.max(1, Math.ceil(L / CH));
  for (let k = 0; k < n; k++) { const s0 = n === 1 ? 0 : Math.max(0, k * L / n - 12), s1 = n === 1 ? L : Math.min(L, (k + 1) * L / n + 12), q = n === 1 ? p : cut(p, s0, s1); if (q.length < 4) continue;
    const fy = fl ? [s0, s1].map(sv => +(fl[0] + (fl[1] - fl[0]) * Math.max(0, Math.min(1, (sv - fl[2]) / ((L - fl[2] - fl[3]) || 1)))).toFixed(1)) : undefined;
    items.push({ id, part: part + (n > 1 ? '.' + k : ''), name, lvl, modes, p: q.map(v => +v.toFixed(2)), w, h: n === 1 ? h : undefined, fy, hk: h ? Math.min(...h.filter(v => v !== undefined)) : undefined, rise, hp: n === 1 ? hp : undefined, e0: n === 1 ? +e0.toFixed(1) : 0, e1: n === 1 ? +e1.toFixed(1) : 0, skip: inMap(q) ? undefined : 'edge', mx: q[2 * (q.length >> 2)], mz: q[2 * (q.length >> 2) + 1] }); } };
// the deck's own height every 6 m of its length (rec.pr, as src/roads/bridges.js prAt reads it): [metres along the deck, height]
const prof = r => { const L = len(r.p), pr = r.pr; if (!pr || !pr.length) return [[0, r.y0], [L, r.y1]]; return pr.map((v, k) => { const sv = Math.min(k * 6, L); return [+sv.toFixed(1), +(r.y0 + (r.y1 - r.y0) * sv / (L || 1) + v).toFixed(2)]; }); };
for (const r of S.values()) {
  if (r.y0 === undefined) continue;
  const name = r.n || r.hw || '';
  if (r.id === 'b699377602') continue;   // Ponte dell'Ammiraglio: a landmark, no deck of its own
  if (r.k === 'b' && r.f) add(r.id, 'foot', name, 'top', ['walk'], extR(r.p, 5, true), r.w, [r.y0, r.y1], r.p, r.pr ? Math.max(...r.pr) : 0, undefined, prof(r));
  else if (r.k === 'b') {
    LAX = true; const dp = extR(r.p, 14, false); LAX = false;
    add(r.id, 'deck', name, 'top', ['fwd', 'back', 'walk'], dp, r.w, [r.y0, r.y1], r.p, r.pr ? Math.max(...r.pr) : 0, undefined, prof(r));
    (r.ud || []).forEach((u, i) => { if (u.d && Math.max(...u.d) > 0.3) { const m = Math.min(...u.f.map((v, k) => v - u.d[k])); add(r.id, 'under' + i, name, 'low', ['fwd', 'back'], u.p, u.w, undefined, undefined, 0, [m, m, 0, 0]); } });
  } else if (r.k === 't' && !r.f) {
    const p = r.ap && r.ap.length === 2 ? [...rev(r.ap[0]), ...r.p.slice(2), ...r.ap[1].slice(2)] : extR(r.p, 14, false);
    const two = r.ap && r.ap.length === 2;
    add(r.id, 'tunnel', name, 'low', ['fwd', 'back'], p, r.w, undefined, undefined, 0, [r.y0, r.y1, two ? len(r.ap[0]) : 14, two ? len(r.ap[1]) : 14]);
  }
}
console.log(JSON.stringify(items));
console.error(items.length, 'items,', new Set(items.map(i => i.id)).size, 'structures');
