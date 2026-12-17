// Page side of tools/bench/stream-bench.mjs. Injected after the game has loaded (needs ?debug: window.game).
// window.__sb.start({ route: [[x,z],...], vmax, overlay }) drives the REAL vehicle along the polyline with the keys (digital steering, as a player) and records, every frame:
// the car, the real frame interval, what the streaming looks like ahead of it; and per tile the real time and the distance from the car at which it was seen, wanted, its data arrived,
// the low detail was drawn, the trees were drawn, the full detail was drawn. window.__sb.result() returns it all.
(() => {
  const G = window.game, W = G.world, car = G.car, keys = G.keys, T = 500;
  const RN = window.__RN || performance.now.bind(performance);   // the real clock (the fixed mode only feeds the game a virtual one)
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const nk = (i, j) => (i + 200) * 1000 + (j + 200);
  const S = { on: false }, PJ = window.__props && window.__props.jobs, TREEN = /^prop_(plane|plane_b|plane_bare|plane_bare_b|holm|holm_b|tree|ficus|orange|jacaranda|pine|pine_b|aleppo|palm_[a-z_]+|shrub|macchia)(_lo2?)?$/;
  const rectD = (x, z, i, j) => { const x0 = i * T, z0 = j * T; return Math.hypot(Math.max(x0 - x, 0, x - x0 - T), Math.max(z0 - z, 0, z - z0 - T)); };

  function start(o) {
    stop();
    const P = o.route.flat(), n = P.length / 2, cum = new Float64Array(n);
    for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]);
    Object.assign(S, { on: true, o, P, n, cum, cursor: 0, fr: 0, tiles: new Map(), F: [], long: [], lastT: RN(), vmaxSeen: 0, why: '', stuck: 0, farSet: new Set(), done: false, wallMs: 0 });
    if (!o.pace) { const R = G.renderer, sm = R.shadowMap; if (!sm.__sbw) { sm.__sbw = true; const was = sm.render.bind(sm); sm.render = function (...a) { const c0 = R.info.render.calls, t0 = R.info.render.triangles; was(...a); S.shCl = R.info.render.calls - c0; S.shTl = R.info.render.triangles - t0; }; } S.shCl = 0; S.shTl = 0; }
    if (!o.pace && !W.__upd) { W.__upd = W.update; W.update = function (...a) { const t = RN(); const r = W.__upd.apply(this, a); S.wallMs = RN() - t; return r; }; }   // the time the streaming code itself takes each frame
    if (o.overlay) makeOverlay();
    try { S.lo = new PerformanceObserver(l => { for (const e of l.getEntries()) S.long.push([+(e.startTime).toFixed(0), +(e.duration).toFixed(0)]); }); S.lo.observe({ entryTypes: ['longtask'] }); } catch (e) {}
    S.t0 = RN(); S.lastT = S.t0; S.tl0 = performance.now();
    requestAnimationFrame(tick);
  }
  function stop() { S.on = false; keys.ArrowUp = keys.ArrowDown = keys.ArrowLeft = keys.ArrowRight = keys.ShiftLeft = false; if (S.lo) S.lo.disconnect(); }

  function nearest() {
    const { P, cum, n } = S; let bd = 1e18, bi = S.cursor, bs = 0;
    for (let i = Math.max(0, S.cursor - 3); i <= Math.min(n - 2, S.cursor + 80); i++) {
      const ax = P[i * 2], az = P[i * 2 + 1], dx = P[i * 2 + 2] - ax, dz = P[i * 2 + 3] - az, l2 = dx * dx + dz * dz, u = l2 ? clamp(((car.x - ax) * dx + (car.z - az) * dz) / l2, 0, 1) : 0;
      const d = Math.hypot(car.x - ax - dx * u, car.z - az - dz * u); if (d < bd) { bd = d; bi = i; bs = cum[i] + Math.sqrt(l2) * u; }
    }
    S.cursor = bi; return { s: bs, d: bd };
  }
  function pointAt(s) {
    const { P, cum, n } = S; let i = Math.min(S.cursor, n - 2); while (i < n - 2 && cum[i + 1] < s) i++; while (i > 0 && cum[i] > s) i--;
    const L = cum[i + 1] - cum[i] || 1, u = clamp((s - cum[i]) / L, 0, 1);
    return [P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * u, P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * u];
  }

  function steer(fr) {
    const near = nearest(), v = Math.hypot(car.vx, car.vz), vf = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th);
    const look = clamp(10 + v * 0.8, 14, 70), tg = pointAt(near.s + look), fa = pointAt(near.s + look + 50);
    const want = Math.atan2(tg[0] - car.x, tg[1] - car.z), e = wrap(want - car.th), e2 = wrap(Math.atan2(fa[0] - tg[0], fa[1] - tg[1]) - want);
    const cap = Math.min(S.o.vmax || 99, clamp(Math.sqrt(450 / Math.max(Math.abs(e2), 0.005)), 7, 99), near.d > 14 ? 9 : 99);
    const duty = Math.min(1, Math.abs(e) / 0.25), pulse = (fr % 4) < duty * 4 + 0.001 && duty > 0.04;
    keys.ArrowLeft = pulse && e > 0; keys.ArrowRight = pulse && e < 0;
    keys.ArrowUp = vf < cap; keys.ArrowDown = vf > cap * 1.25 && v > 6; keys.ShiftLeft = !!S.o.nitro;
    return { near, v };
  }

  // what the tile under (x, z) shows now: 0 nothing, 1 only the far boxes, 2 low detail, 3 full detail with its buildings
  const lvlAt = (x, z) => { const t = W.tiles.get(nk(Math.floor(x / T), Math.floor(z / T))); if (!t || t.dead) return 0; return t.lod === 2 && t.parts.bldFull ? 3 : t.lod === 1 || t.parts.bldLow ? 2 : 1; };
  function farScan() { const set = new Set(); G.scene.traverse(o => { if (o.name && o.name.startsWith('farcity_')) set.add(+o.name.slice(8)); }); S.farSet = set; }   // the far city chunks that exist now
  const farHas = (i, j) => S.farSet.has((Math.floor(i / 4) + 100) * 1000 + (Math.floor(j / 4) + 100));

  function tick() {
    if (!S.on) return;
    const now = RN(), t = now - S.t0, iv = now - S.lastT; S.lastT = now; S.fr++;
    if (!S.o.pace && S.fr % 20 === 1) farScan();
    const { near, v } = steer(S.fr), sx = Math.sin(car.th), cz = Math.cos(car.th);
    S.vmaxSeen = Math.max(S.vmaxSeen, v);
    if (!S.o.pace) sampleStream(t, iv, near, v, sx, cz);
    const end = near.s > S.cum[S.n - 1] - 40;
    if (end || (S.fr > 300 && v < 1.5 && (S.stuck += iv / 1000) > 4) || t > (S.o.maxMs || 240000)) { S.why = end ? 'end of route' : t > (S.o.maxMs || 240000) ? 'time' : 'stuck at ' + (car.x | 0) + ',' + (car.z | 0); S.done = true; stop(); return; }
    if (v >= 1.5) S.stuck = 0;
    requestAnimationFrame(tick);
  }

  function sampleStream(t, iv, near, v, sx, cz) {
    for (const tl of W.tiles.values()) {
      if (tl.dead) continue;
      let r = S.tiles.get(tl.id);
      const ev = name => { if (r[name] === undefined) r[name] = { t: +t.toFixed(0), d: +rectD(car.x, car.z, tl.i, tl.j).toFixed(0), ah: +((tl.cx - car.x) * sx + (tl.cz - car.z) * cz).toFixed(0), v: +v.toFixed(1) }; };
      if (!r) { r = { id: tl.id, i: tl.i, j: tl.j }; S.tiles.set(tl.id, r); ev('seen'); r.farAtSeen = farHas(tl.i, tl.j); }
      if (tl.want > 0) ev('want');
      if (tl.want === 2) ev('want2');
      if (tl.data) ev('data');
      if (tl.parts.bldLow || tl.lod === 1) { ev('low'); if (r.farAtLow === undefined) r.farAtLow = farHas(tl.i, tl.j); }
      if (tl.parts.trees) ev('trees');
      if (tl.parts.treeFar && tl.parts.treeFar.visible) ev('treeFar');
      if (tl.parts.bldFull) ev('bldFull');
      if (tl.lod === 2) ev('full');
      const job = PJ && PJ.get(tl.k);
      if (job) { ev('propsJob'); if (job.phase >= 2 && r.propTrees === undefined) { const q = job.group.children; for (let k = 0; k < q.length; k++) if (TREEN.test(q[k].name)) { ev('propTrees'); break; } } if (job.phase === 3) ev('props'); }
    }
    // what lies ahead along the route: the distance to the first point not at full detail, to the first with no low detail, to the first with nothing at all but sea of far boxes
    let dFull = 2500, dLow = 2500;
    for (let a = 0; a <= 2500; a += 25) { const p = pointAt(near.s + a), l = lvlAt(p[0], p[1]); if (l < 3 && a < dFull) dFull = a; if (l < 2 && a < dLow) dLow = a; if (dLow < 2500 && dFull < 2500) break; }
    let n2 = 0, n2b = 0, nF = 0, n1 = 0; for (const tl of W.tiles.values()) { if (tl.dead) continue; if (tl.want === 2) { n2++; if ((tl.cx - car.x) * sx + (tl.cz - car.z) * cz < -250) n2b++; } else if (tl.want === 1) n1++; if (tl.lod === 2) nF++; }
    const pk = [0, 0, 0, 0, 0]; W.peek(pk);
    S.F.push([+t.toFixed(0), +car.x.toFixed(0), +car.z.toFixed(0), +v.toFixed(1), +iv.toFixed(1), dFull, dLow, pk[1], pk[2], pk[3], pk[4], +S.wallMs.toFixed(1), near.s | 0, Math.round((W.estTris || 0) / 1000), n2, n2b, nF, n1, G.renderer.info.render.calls, Math.round(G.renderer.info.render.triangles / 100) / 10, S.shCl || 0, Math.round((S.shTl || 0) / 100) / 10, performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0, G.renderer.info.memory.geometries, G.renderer.info.memory.textures]);
    if (S.o.overlay) paintOverlay(dFull, dLow, v);
  }

  // ---- the debug map: top down, heading up, tiles coloured by what they show ----
  let cv = null, cx = null;
  const COL = { none: '#222', manifest: '#444', want: '#3a6fd8', data: '#2aa8c8', far: '#d8892a', low: '#d8d02a', full: '#3fbf4a', trees: '#1f7a2a' };
  function makeOverlay() { if (cv) return; cv = document.createElement('canvas'); cv.width = cv.height = 300; cv.style.cssText = 'position:fixed;right:6px;bottom:6px;z-index:99999;border:1px solid #fff;pointer-events:none;opacity:.92'; document.body.appendChild(cv); cx = cv.getContext('2d'); }
  function paintOverlay(dFull, dLow, v) {
    const R = 2000, K = 300 / (2 * R), c = cx, th = car.th; c.fillStyle = '#111'; c.fillRect(0, 0, 300, 300);
    const X = (x, z) => { const dx = x - car.x, dz = z - car.z, f = dx * Math.sin(th) + dz * Math.cos(th), s = dx * Math.cos(th) - dz * Math.sin(th); return [150 - s * K, 210 - f * K]; };
    const manifest = W.manifest && W.manifest.tiles, rr = R * 1.3;
    for (let i = Math.floor((car.x - rr) / T); i <= Math.floor((car.x + rr) / T); i++) for (let j = Math.floor((car.z - rr) / T); j <= Math.floor((car.z + rr) / T); j++) {
      const tl = W.tiles.get(nk(i, j)); let col = null;
      if (tl && !tl.dead) col = tl.lod === 2 && tl.parts.bldFull ? (tl.parts.trees ? COL.trees : COL.full) : tl.lod >= 1 || tl.parts.bldLow ? COL.low : tl.data ? (farHas(i, j) ? COL.far : COL.data) : tl.want > 0 ? COL.want : (farHas(i, j) ? COL.far : COL.none);
      else if (manifest && manifest[i + '_' + j]) col = farHas(i, j) ? COL.far : COL.manifest; else continue;
      const q = [X(i * T, j * T), X((i + 1) * T, j * T), X((i + 1) * T, (j + 1) * T), X(i * T, (j + 1) * T)];
      c.fillStyle = col; c.beginPath(); c.moveTo(...q[0]); for (let k = 1; k < 4; k++) c.lineTo(...q[k]); c.closePath(); c.fill(); c.strokeStyle = '#0006'; c.lineWidth = 1; c.stroke();
    }
    c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); const a0 = Math.max(0, S.cursor - 5); for (let i = a0; i < Math.min(S.n, S.cursor + 150); i++) { const q = X(S.P[i * 2], S.P[i * 2 + 1]); i === a0 ? c.moveTo(...q) : c.lineTo(...q); } c.stroke();
    c.strokeStyle = '#fff8'; c.lineWidth = 1; for (const r of [450, 1400]) { c.beginPath(); c.arc(150, 210, r * K, 0, 7); c.stroke(); }
    const hf = (G.camera.fov * Math.PI / 180 * G.camera.aspect) / 2; c.fillStyle = '#ffffff33'; c.beginPath(); c.moveTo(150, 210); c.lineTo(150 - Math.sin(hf) * 2000 * K, 210 - Math.cos(hf) * 2000 * K); c.lineTo(150 + Math.sin(hf) * 2000 * K, 210 - Math.cos(hf) * 2000 * K); c.fill();
    c.fillStyle = '#f33'; c.beginPath(); c.moveTo(150, 202); c.lineTo(145, 214); c.lineTo(155, 214); c.fill();
    c.fillStyle = '#fff'; c.font = '11px monospace'; c.fillText(`${(v * 3.6) | 0} km/h  full ahead ${dFull} m  low ahead ${dLow} m`, 4, 12);
    [['want', 'wanted'], ['data', 'data'], ['far', 'far boxes'], ['low', 'low'], ['full', 'full'], ['trees', 'full + trees']].forEach(([k, n], q) => { c.fillStyle = COL[k]; c.fillRect(4, 18 + q * 12, 8, 8); c.fillStyle = '#fff'; c.fillText(n, 16, 26 + q * 12); });
  }

  window.__sb = {
    start, stop, S,
    get done() { return S.done; },
    result() {
      return { t0abs: S.t0, why: S.why, vmaxSeen: S.vmaxSeen, frameCols: ['t_ms', 'x', 'z', 'speed_ms', 'frame_interval_ms', 'full_ahead_m', 'low_ahead_m', 'jobs', 'downloads_queued', 'downloads_inflight', 'visible_pending', 'world_update_ms', 'route_s', 'est_ktris', 'want_full', 'want_full_behind', 'lod2', 'want_low', 'calls', 'ktris_drawn', 'shadow_calls', 'shadow_ktris', 'heap_mb', 'geometries', 'textures'],
        build: (() => { const st = W.stats(); let gb = 0; const seen = new Set(); G.scene.traverse(o => { const g = o.geometry; if (!g || seen.has(g)) return; seen.add(g); for (const k in g.attributes) { const a = g.attributes[k]; gb += a.count * a.itemSize * (a.array ? a.array.BYTES_PER_ELEMENT : 4); } if (g.index) gb += g.index.count * (g.index.array ? g.index.array.BYTES_PER_ELEMENT : 4); }); return { buildMs: Math.round(st.bms || 0), tilesBuilt: S.tiles.size, geoMB: +(gb / 1048576).toFixed(1) }; })(),
        frames: S.F, tiles: [...S.tiles.values()], long: S.long, fetches: window.__sbFetch || [], tileCfg: { rFull: W.cfg.rFull, rLow: W.cfg.rLow, conc: W.cfg.conc, triCap: W.cfg.triCap, budgetMs: W.cfg.budgetMs, sliceMs: W.cfg.sliceMs } };
    },
  };
})();
