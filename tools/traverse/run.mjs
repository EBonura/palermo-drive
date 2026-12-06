// The traversal test: every bridge, flyover, underpass and tunnel driven (and every deck walked) through the game's own physics, without the frame loop.
//   node tools/traverse/run.mjs items.json out.json [shard/of] [port]
// Needs the game served with ?debug (window.game) and playwright + chrome; muted, WebSockets blocked. Results: one line per item and mode, ok or the reason and the place.
import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire('/opt/node22/lib/node_modules/');
const { chromium } = require('playwright');
const [file, outFile, shard = '0/1', port = 8123] = process.argv.slice(2);
const [si, sn] = shard.split('/').map(Number);
let items = JSON.parse(fs.readFileSync(file));
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
if (only) items = items.filter(i => only.includes(i.id));
if (process.env.DBG) for (const i of items) i.dbg = 1;
if (process.env.TRACE) for (const i of items) i.trace = 1;
// clusters of items that load together
const cl = new Map();
for (const it of items) { const k = Math.floor(it.mx / 240) + '_' + Math.floor(it.mz / 240); (cl.get(k) || cl.set(k, []).get(k)).push(it); }
const clusters = [...cl.values()].filter((_, i) => i % sn === si);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 200, height: 112 } });
await ctx.routeWebSocket(/.*/, ws => ws.close());
const page = await ctx.newPage();
page.on('pageerror', e => console.log('ERR', e.message.slice(0, 160)));
const ready = async max => { const t0 = Date.now(); let calm = 0; while (Date.now() - t0 < max * 1000) { await page.waitForTimeout(2000);
  const q = await page.evaluate(() => { try { const s = window.game.world.stats(); return s.lod2 > 0 ? s.queued + s.pending + s.inflight : -1; } catch (e) { return -1; } });
  calm = q === 0 ? calm + 1 : 0; if (calm >= 2 && Date.now() - t0 > 7000) return true; } return false; };

function traverse(it) {   // in the page
  const g = window.game, car = g.car, K = g.keys, STEP = 1 / 120, hyp = Math.hypot, P = it.p, n = P.length / 2;
  const cum = [0]; for (let k = 1; k < n; k++) cum.push(cum[k - 1] + hyp(P[2 * k] - P[2 * k - 2], P[2 * k + 1] - P[2 * k - 1]));
  const L = cum[n - 1];
  const at = (p, c, s) => { s = Math.max(0, Math.min(c[c.length - 1], s)); let k = 1; while (k < c.length - 1 && c[k] < s) k++; const t = (s - c[k - 1]) / ((c[k] - c[k - 1]) || 1); return [p[2 * k - 2] + (p[2 * k] - p[2 * k - 2]) * t, p[2 * k - 1] + (p[2 * k + 1] - p[2 * k - 1]) * t]; };
  const proj = (p, c, x, z) => { let best = [1e9, 0]; for (let k = 0; k + 1 < c.length; k++) { const ax = p[2 * k], az = p[2 * k + 1], dx = p[2 * k + 2] - ax, dz = p[2 * k + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = hyp(x - ax - dx * t, z - az - dz * t); if (d < best[0]) best = [d, c[k] + Math.sqrt(l2) * t]; } return best; };
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const lvl = (x, z, ref) => { const l = g.hooks.level ? g.hooks.level(x, z, ref) : NaN; return l === l ? l : NaN; };
  // every surface at (x, z): the ground and each deck or floor over or under it
  const surfaces = (x, z) => { const gy = g.groundY(x, z); if (gy === undefined) return []; const o = [gy]; let last = NaN; for (let y = gy - 110; y <= gy + 45; y += 1.1) { const l = lvl(x, z, y); if (l === l && l !== last && !o.some(v => Math.abs(v - l) < 0.05)) o.push(l); last = l; } return o; };
  const nearest = (a, y) => a.reduce((b, v) => Math.abs(v - y) < Math.abs(b - y) ? v : b, a[0]);
  // where a car put at (x, z) to drive this path should stand: the deck's own height for a bridge, the lowest floor for a road below or a tunnel
  const startY = (x, z, hint) => { const a = surfaces(x, z); if (!a.length) return NaN; if (hint !== undefined) return nearest(a, hint); return it.lvl === 'top' ? Math.max(...a) : Math.min(...a); };
  const keysOff = () => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) K[k] = false; };
  const out = {};
  if (g.traffic && g.traffic.vehicles) g.traffic.vehicles.length = 0;   // no traffic in the way: the test is about the structure (a car that stops for the walker and the walker that waits for it never part)
  if (g.groundY(P[0], P[1]) === undefined || g.groundY(P[2 * n - 2], P[2 * n - 1]) === undefined) return { all: 'notloaded' };
  // a landmark's own wall (the velodrome's ring, a stadium's gate) across the way on or off: the path stops 2 m short of it, the structure itself is what is tested
  { const X = (ax, az, bx, bz, s) => { const d1x = bx - ax, d1z = bz - az, d2x = s[2] - s[0], d2z = s[3] - s[1], den = d1x * d2z - d1z * d2x; if (Math.abs(den) < 1e-9) return -1; const t = ((s[0] - ax) * d2z - (s[1] - az) * d2x) / den, u = ((s[0] - ax) * d1z - (s[1] - az) * d1x) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1; };
    const hitAt = k => { let best = -1; const ax = P[2 * k], az = P[2 * k + 1], bx = P[2 * k + 2], bz = P[2 * k + 3]; g.walls2d.query(Math.min(ax, bx) - 1, Math.min(az, bz) - 1, Math.max(ax, bx) + 1, Math.max(az, bz) + 1, sg => { if (!sg.lm) return; const t = X(ax, az, bx, bz, sg); if (t >= 0 && (best < 0 || t < best)) best = t; }); return best; };
    const e0 = it.e0 || 0, e1 = it.e1 || 0; let c0 = -1, c1 = -1;
    for (let k = 0; k + 1 < n; k++) { const t = hitAt(k); if (t < 0) continue; const sAt = cum[k] + (cum[k + 1] - cum[k]) * t; if (sAt < e0) c0 = Math.max(c0, sAt); else if (sAt > L - e1 && c1 < 0) c1 = sAt; }
    if (c0 >= 0 || c1 >= 0) { const a = c0 >= 0 ? Math.min(e0, c0 + 2) : 0, b = c1 >= 0 ? Math.max(L - e1, c1 - 2) : L, q = []; let sAcc = 0;
      for (let k = 0; k + 1 < n; k++) { const l = cum[k + 1] - cum[k] || 1e-6, ta = Math.max(0, (a - cum[k]) / l), tb = Math.min(1, (b - cum[k]) / l); if (ta < 1 && tb > 0) { if (!q.length) q.push(P[2 * k] + (P[2 * k + 2] - P[2 * k]) * ta, P[2 * k + 1] + (P[2 * k + 3] - P[2 * k + 1]) * ta); q.push(P[2 * k] + (P[2 * k + 2] - P[2 * k]) * tb, P[2 * k + 1] + (P[2 * k + 3] - P[2 * k + 1]) * tb); } }
      if (q.length >= 4) return traverse({ ...it, p: q, e0: Math.max(0, e0 - a), e1: Math.max(0, e1 - (L - b)), lmCut: 1 }); } }
  const E0 = it.e0 || 0, E1 = it.e1 || 0, HP = it.hp || null, H = HP ? [HP[0][1], HP[HP.length - 1][1]] : it.h && it.h[0] !== undefined ? it.h : null;
  // the height of this bridge's own deck at metres sp of the path (its baked profile)
  const own = sp => { if (!HP) return H ? H[0] + (H[1] - H[0]) * Math.max(0, Math.min(1, (sp - E0) / ((L - E0 - E1) || 1))) : undefined; const u = Math.max(0, Math.min(HP[HP.length - 1][0], sp - E0)); let k = 1; while (k < HP.length - 1 && HP[k][0] < u) k++; const a = HP[k - 1], b = HP[k]; return a[1] + (b[1] - a[1]) * (u - a[0]) / ((b[0] - a[0]) || 1); };
  for (const mode of it.modes) {
    const walk = mode === 'walk', back = mode === 'back';
    const Q = back ? (() => { const o = []; for (let i = P.length - 2; i >= 0; i -= 2) o.push(P[i], P[i + 1]); return o; })() : P;
    const C = back ? cum.map(c => L - c).reverse() : cum;
    const th0 = Math.atan2(Q[2] - Q[0], Q[3] - Q[1]);
    if (g.car.onFoot) g.setOnFoot(false);
    g.placeAt(Q[0], Q[1], th0);
    const g0 = g.groundY(Q[0], Q[1]), w0 = startY(Q[0], Q[1], it.lvl === 'top' && H ? (back ? H[1] : H[0]) : undefined);
    car.deck = Math.abs(w0 - g0) > 0.05 ? w0 - g0 : 0; car.dfv = 0; car.placeY = w0;
    if (walk) {   // the vehicle is left 5 m back: parked on the start it pushed the walker a metre aside, off a deck 2 m wide
      const ox = car.x, oz = car.z; car.x = Q[0] - Math.sin(th0) * 5; car.z = Q[1] - Math.cos(th0) * 5; g.setOnFoot(true);
      if (!car.onFoot) { car.x = ox; car.z = oz; g.setOnFoot(true); }
      car.x = Q[0]; car.z = Q[1]; car.deck = Math.abs(w0 - g0) > 0.05 ? w0 - g0 : 0; if ('footY' in car) car.footY = w0; car.vx = car.vz = 0; car.footViewHeading = th0; car.th = th0; }
    keysOff();
    let s = 0, lastS = 0, lastT = 0, res = 'timeout', t = 0, worstDrop = 0, dropAt = null, maxLat = 0, yHist = [], under = 0, tick = 0;
    const T = L / (walk ? 2.0 : 3.5) + 12, spd = walk ? 2.8 : 8.5;
    for (; t < T; t += STEP) {
      const [lat, sp] = proj(Q, C, car.x, car.z); s = Math.max(s, sp); maxLat = Math.max(maxLat, lat);
      if (sp >= L - 2.5 && lat < 5) { res = 'ok'; break; }
      // a hairpin: look less far ahead and take it slowly, as a driver does (aiming 7 m on, the car cut the corner into the inside wall)
      const h1 = at(Q, C, sp + 0.5), h2 = at(Q, C, sp + 2.5), h3 = at(Q, C, sp + 8), h4 = at(Q, C, sp + 10), tight = !walk && Math.abs(wrap(Math.atan2(h2[0] - h1[0], h2[1] - h1[1]) - Math.atan2(h4[0] - h3[0], h4[1] - h3[1]))) > 0.8;
      const tg = at(Q, C, sp + (walk ? 2.5 : tight ? 3.2 : 7)), psi = Math.atan2(tg[0] - car.x, tg[1] - car.z), err = wrap(psi - (walk ? car.footViewHeading : car.th));
      if (walk) { car.footViewHeading = wrap(car.footViewHeading + Math.max(-2.4 * STEP, Math.min(2.4 * STEP, err))); K.KeyW = Math.abs(err) < 0.9; g.walkPhysics(STEP); g.footStep(); }
      else {
        K.KeyA = err > 0.04; K.KeyD = err < -0.04; K.KeyW = car.vf < spd * (tight ? 0.45 : Math.abs(err) > 0.5 ? 0.5 : 1); K.KeyS = tight && car.vf > spd * 0.6;
        g.physics(STEP); g.props.collidePlayer?.(car, STEP); g.world.drivePlayer?.(car, STEP);
      }
      const y = walk ? car.footY : g.groundY(car.x, car.z) + (car.deck || 0);
      // a fall: the height drops more than 1.2 m in 0.3 s (a ramp at its steepest gives 0.4)
      if (tick++ % 6 === 0 && y === y) { yHist.push([y, car.x, car.z]); if (yHist.length > 7) yHist.shift(); const h0 = yHist[0], d = h0[0] - y;
        // (on the structure, and steeper than 60 %: a hillside road beyond the trench is not a fall, nor the dip of a short tunnel)
        if (d > worstDrop && d > 0.6 * hyp(car.x - h0[1], car.z - h0[2]) && (lvl(h0[1], h0[2], h0[0] + 0.5) === lvl(h0[1], h0[2], h0[0] + 0.5) || (g.hooks.inCut && (g.hooks.inCut(h0[1], h0[2]) || g.hooks.inCut(car.x, car.z))))) { worstDrop = d; dropAt = [car.x, car.z, h0[0], y]; }
        // under its own deck: on the span, the car is more than 1.5 m below the deck that belongs to this bridge
        if (it.lvl === 'top' && H && tick % 30 === 1) { const spq = back ? L - sp : sp; if (spq > E0 + 1 && spq < L - E1 - 1) { const a = surfaces(car.x, car.z).filter(v => Math.abs(v - own(spq)) < 2.5); if (a.length && y < Math.max(...a) - 1.5) under++; } } }
      if (it.trace && tick % 60 === 0) (out.trace = out.trace || []).push([mode[0], +sp.toFixed(1), +car.x.toFixed(1), +car.z.toFixed(1), +y.toFixed(2), +(car.deck || 0).toFixed(1), +lat.toFixed(1), +(walk ? car.footViewHeading : car.th).toFixed(2), +(car.vf || 0).toFixed(1)].join(' '));
      if (t - lastT > 6) { if (s - lastS < 1.2) { res = 'stuck'; break; } lastS = s; lastT = t; }
      if (lat > 14) { res = 'offpath'; break; }
    }
    keysOff();
    if (res === 'ok' && worstDrop > 1.2) res = 'fell';
    if (res === 'ok' && under > 2) res = 'under';
    let dbg;
    if (res !== 'ok' && it.dbg) { dbg = { walls: [], prof: [], y: +(walk ? car.footY : g.groundY(car.x, car.z) + (car.deck || 0)).toFixed(2), deck: +(car.deck || 0).toFixed(2), vf: +(car.vf || 0).toFixed(1) };
      g.walls2d.query(car.x - 3.5, car.z - 3.5, car.x + 3.5, car.z + 3.5, sg => { const dx = sg[2] - sg[0], dz = sg[3] - sg[1], tt = Math.max(0, Math.min(1, ((car.x - sg[0]) * dx + (car.z - sg[1]) * dz) / (dx * dx + dz * dz || 1))), dd = hyp(car.x - sg[0] - dx * tt, car.z - sg[1] - dz * tt); if (dd < 2.6 && !sg.__s && dbg.walls.length < 12) { sg.__s = 1; dbg.walls.push('d' + dd.toFixed(1) + ' ' + [sg.slice(0, 4).map(v => +v.toFixed(1)).join(','), sg.lv === undefined ? '' : +sg.lv.toFixed(1), Object.keys(sg).filter(k => isNaN(+k) && k !== '__s').map(k => k + '=' + (typeof sg[k] === 'object' ? 'o' : String(sg[k]).slice(0, 12))).join('|')].join(' ')); } });
      if (walk) { const q = at(Q, C, proj(Q, C, car.x, car.z)[1] + 0.4), fl = car.footY; dbg.foot = { land: g.world.isLand ? [g.world.isLand(car.x, car.z), g.world.isLand(q[0], q[1])] : null, lv: [lvl(car.x, car.z, fl + 0.3), lvl(q[0], q[1], fl + 0.3)].map(v => v === v ? +v.toFixed(2) : null), gy: [g.groundY(car.x, car.z), g.groundY(q[0], q[1])].map(v => +v.toFixed(2)), fl: +fl.toFixed(2), head: +car.footViewHeading.toFixed(2), want: +Math.atan2(q[0] - car.x, q[1] - car.z).toFixed(2), v: [car.vx, car.vz].map(v => +v.toFixed(2)) }; }
      const sp0 = proj(Q, C, car.x, car.z)[1];
      for (let d = -4; d <= 12; d += 2) { const q = at(Q, C, sp0 + d), gy = g.groundY(q[0], q[1]), lt = lvl(q[0], q[1], 1e9), ln = lvl(q[0], q[1], dbg.y + 0.5); dbg.prof.push(d + ':' + gy.toFixed(1) + '/' + (lt === lt ? lt.toFixed(1) : '-') + '/' + (ln === ln ? ln.toFixed(1) : '-')); } }
    out[mode] = res === 'ok' ? 'ok' : { res, x: +car.x.toFixed(1), z: +car.z.toFixed(1), s: +s.toFixed(0), L: +L.toFixed(0), drop: +worstDrop.toFixed(1), dropAt: dropAt && dropAt.map(v => +v.toFixed(1)), lat: +maxLat.toFixed(1), dbg };
  }
  if (g.car.onFoot) g.setOnFoot(false);
  // The edges of a road deck: wherever an edge stands more than 1.5 m over what is beside it, a wall of the deck's level must be there. A car that goes straight on where
  // the deck bends, or keeps to its lane's side, meets that wall and not the drop (Piazza Tredici Vittime: 5 m into the trench through a parapet left open).
  if (it.part.startsWith('deck') && it.lvl === 'top' && (HP || H) && it.w >= 5 && !it.lmCut) {
    const hw = it.w / 2, gaps = []; let run = 0, worst = 0, at0 = null;
    for (const sg of [1, -1]) { run = 0; for (let sp = E0 + 1; sp <= L - E1 - 1; sp += 1) {
      const a = at(P, cum, sp - 0.5), b = at(P, cum, sp + 0.5), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * sg, nz = dx / l * sg, c = at(P, cum, sp);
      const yd = lvl(c[0] + nx * (hw - 0.9), c[1] + nz * (hw - 0.9), own(sp) + 0.6); let open = false;
      if (yd === yd && Math.abs(yd - own(sp)) < 1.5) {
        const ox = c[0] + nx * (hw + 0.9), oz = c[1] + nz * (hw + 0.9), lo = lvl(ox, oz, yd + 0.6), yo = lo === lo ? lo : g.groundY(ox, oz);
        if (yd - yo > 1.5) { let wall = false; const ex = c[0] + nx * hw, ez = c[1] + nz * hw;
          g.walls2d.query(ex - 1.6, ez - 1.6, ex + 1.6, ez + 1.6, w => { if (wall || w.lv === undefined || Math.abs(w.lv - yd) > 2.6) return; const wx = w[2] - w[0], wz = w[3] - w[1], l2 = wx * wx + wz * wz || 1, t = Math.max(0, Math.min(1, ((ex - w[0]) * wx + (ez - w[1]) * wz) / l2)); if (Math.hypot(ex - w[0] - wx * t, ez - w[1] - wz * t) < 1.3) wall = true; });
          open = !wall; } }
      if (open) { if (!run) at0 = [+(c[0] + nx * hw).toFixed(1), +(c[1] + nz * hw).toFixed(1)]; run++; if (run === 2) gaps.push(at0); worst = Math.max(worst, run); } else run = 0;
    } }
    out.edges = gaps.length ? { res: 'gap', n: gaps.length, worst, at: gaps.slice(0, 6), x: gaps[0][0], z: gaps[0][1], s: 0, L: +L.toFixed(0), drop: 0, lat: 0, dbg: {} } : 'ok';
  }
  return out;
}

const results = [];
let first = true, ci = 0;
for (const c of clusters) {
  const cx = c.reduce((a, i) => a + i.mx, 0) / c.length, cz = c.reduce((a, i) => a + i.mz, 0) / c.length;
  const go = async (x, z) => { if (first) { await page.goto(`http://localhost:${port}/?help=0&at=${x.toFixed(0)},${z.toFixed(0)}&clean&debug`); first = false; }
    else await page.evaluate(([x, z]) => { const g = window.game; g.placeAt(x, z); g.world.teleport(x, z, () => g.placeAt(x, z)); }, [x, z]);
    await page.evaluate(() => { const g = window.game; if (g && g.renderer && !g.renderer.__off) { g.renderer.__off = true; g.renderer.render = () => {}; if (g.renderer.setAnimationLoop) { /* the frame loop keeps streaming tiles; only the drawing is skipped */ } } }).catch(() => {});
    return ready(240); };
  await go(cx, cz);
  for (const it of c) {
    if (it.skip) { results.push({ id: it.id, part: it.part, name: it.name, mx: it.mx, mz: it.mz, r: { all: it.skip } }); continue; }
    let r = await page.evaluate(traverse, it).catch(e => ({ all: 'error ' + String(e).slice(0, 120) }));
    if (r.all === 'notloaded') { await go(it.mx, it.mz); r = await page.evaluate(traverse, it).catch(e => ({ all: 'error ' + String(e).slice(0, 120) })); }
    results.push({ id: it.id, part: it.part, name: it.name, mx: it.mx, mz: it.mz, r });
    console.log(it.id, it.part, it.name, JSON.stringify(r));
  }
  fs.writeFileSync(outFile, JSON.stringify(results));
  console.log('cluster', ++ci, '/', clusters.length);
}
await b.close();
