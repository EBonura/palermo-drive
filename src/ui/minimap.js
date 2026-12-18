// Round minimap (top right, <canvas id="mini">): cream land, white roads, brown buildings, heading up, with markers and the
// mission route drawn on top in screen space.
//
// The map is made of one small canvas per 500 m tile ("piece"), painted on demand and kept in a LRU.
//   1. base   land / sea from the manifest coastline (one Path2D built once). Every tile near the car gets this at once, so the
//             map never goes blank, also for tiles whose data is not in yet.
//   2. detail once the tile's parsed data is available (full or low detail tile, world.tileData): green/water/plaza areas, drivable
//             roads by width, building footprints. Painted once, at most one piece per frame.
// Each frame is just a few drawImage calls of the pieces around the car (no getImageData, no per-frame tile rebuilds). A piece
// is painted slightly before it scrolls into view (margin PRE metres). The view widens a little at speed (zoom-out).
// The pieces are a fixed set of canvases made at startup and never freed, so they are not the ones that fail when Safari on iOS runs out of canvas memory (new canvases then stay blank). Older iPhones also showed a piece with black roads,
// as if its context had been reset while it was painted: every paint sets the whole state, a style that does not read back or a lost context paints the piece again. A piece is checked after painting and now and then afterwards: a blank one
// is painted again, and while one stays blank the land is drawn directly under the pieces, so the map is never solid sea.
//

import { footprint } from './map-footprints.js';
import { drawIcon, ICON_COLOR, drawPlacePin } from './map-icons.js';
const W = 200; // canvas size in px (the CSS size varies, see ui/mobile css)
const T = 500; // tile size in metres (docs/TILES.md)
const SEA = '#3a8bb5', LAND = '#e4dccb', BLD = '#b98f62', TRACK = '#d6c7a2';
const AREA = {
  green: '#93b46a', cemetery: '#93b46a', forest: '#86a862', grass: '#b0c68b',
  farm: '#d2d5a5', orchard: '#c6cf93', olive: '#b9c68a', scrub: '#b9c48e',
  pitch: '#89b987', water: SEA, plaza: '#f2ead8', pier: '#bdbab2', sand: '#ece0bc',
};
const PRE = 130; // metres beyond the visible radius that are painted ahead of time
const EXTRA_ROADS = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);

function routeDirection(route, car) {
  if (route.length < 2) return null;
  if (route.direct) {
    const [x,z] = route[route.length - 1];
    return { kind: 'direct', distance: Math.hypot(x - car.x, z - car.z) };
  }
  const first = route.i0 || 0;
  let x = route.i0 ? route.px : car.x, z = route.i0 ? route.pz : car.z;
  let distance = Math.hypot(car.x - x, car.z - z), prevX = 0, prevZ = 0;
  for (let i = first; i < route.length; i++) {
    const [nx, nz] = route[i], dx = nx - x, dz = nz - z;
    const length = Math.hypot(dx, dz);
    if (length < 0.1) continue;
    const turn = Math.atan2(prevX * dz - prevZ * dx, prevX * dx + prevZ * dz);
    if (Math.abs(turn) > Math.PI / 5 && distance > 2) return { kind: turn > 0 ? 'right' : 'left', distance };
    if (distance + length > 90) return { kind: 'straight', distance: 0 };
    prevX = dx; prevZ = dz;
    distance += length; x = nx; z = nz;
  }
  if (route.tail) return { kind: 'straight', distance };
  return { kind: 'arrival', distance };
}

export function createMinimap({ canvas, car, world, DRIVABLE, mapMarkers, mapRoute, followRoute = [], pinRoute = [], getPlaces }) {   // followRoute: the way to a player we follow (src/online/online.js), drawn in blue; pinRoute: the way to the player's own pin (src/guide/map-pin.js), gold
  const viewTh = () => (car.onFoot && car.footViewHeading != null ? car.footViewHeading : car.th);   // heading up means the way the camera looks: on foot that is the view, not the way the walker faces
  const mini = canvas.getContext('2d');
  const RES = 256, S = RES / T, CAP = 18; // px per tile side, px per metre, pieces kept
  let zoom = 0.75; // px per metre on screen; eased towards the speed-dependent target
  const stats = { pieces: 0, painted: 0, detailed: 0, lastMs: 0, maxMs: 0, sumMs: 0, drawMs: 0, drawMax: 0, frames: 0, skipped: 0, blanks: 0, dead: 0, resets: 0, lost: 0, readMax: 0, readMs: 0, reads: 0, baseMax: 0 };   // read*: the one pixel read back that says whether a piece is blank; baseMax: the longest painting of the sea and the land

  // ---------- per tile pieces ----------
  const pieces = new Map(); // key -> { c, g, i, j, detail } (insertion order = LRU order)
  const pool = []; // the free canvases of the fixed set
  const onLost = e => {
    e.preventDefault(); stats.lost++;
    if (TOLD) for (const p of pieces.values()) if (p.c === e.target && !p.blank) {
      p.blank = true; stats.dead++; paintStamp++;
    }
  };   // preventDefault: the browser may give the context back (contextrestored below)
  const onBack = e => {
    for (const p of pieces.values()) if (p.c === e.target) {
      p.detail = false; p.tries = 0;
      if (p.blank) { p.blank = false; stats.dead--; }
      p.g = p.c.getContext('2d') || p.g;
      paintBase(p); paintStamp++;
    }
  };
  for (let n = 0; n < CAP; n++) {
    const c = document.createElement('canvas'); c.width = c.height = RES; const g = c.getContext('2d');
    c.addEventListener('contextlost', onLost); c.addEventListener('contextrestored', onBack);
    if (g) { g.fillRect(0, 0, 1, 1); pool.push({ c, g }); }   // (drawn on, so the memory is really theirs from now on)
  }
  let active = []; // pieces around the car, refreshed by scan()
  let landPath = null, bbox = null;
  let scanT = 0, scanI = 1e9, scanJ = 1e9, sinceDraw = 1, lastSig = NaN, paintStamp = 0;
  addEventListener('resize', () => paintStamp++);
  const key = (i, j) => i * 4096 + j;

  // Every marker is drawn with the icons the big map uses too (src/ui/map-icons.js). A marker says which with `icon`; the older ones that only give a
  // shape are read as: diamond a pickup, target where to go now, cross a SUCA tag, ring another player. One with neither is a plain dot.
  const NO_RIM = new Set(['granita', 'grill', 'manci', 'tour', 'sciarpi', 'shrine', 'friend', 'arrotino', 'dump', 'memorial', 'stele', 'school', 'club', 'newbookclub']);   // places that stay put: on the map when they are near, not pinned to the rim from far away (a dozen stalls round the rim said nothing)
  const SHAPE_ICON = { diamond: 'pickup', target: 'target', cross: 'suca', ring: 'player', tape: 'tape' };
  const fromMap = m => getPlaces && (m.eventPin || m.icon === 'dump' || m.icon === 'arrotino' || m.icon === 'tape' || m.shape === 'cross');
  function drawMarker(x, y, m, off, rs, ctx = mini) {
    // A stall at the same point already has a bag. Keep mission markers above it.
    if (!off && (m.icon === 'grill' || m.icon === 'granita' || m.icon === 'manci')) {
      const places = getPlaces?.();
      if (places) for (const place of places) if (place.icon === "spisa" && place.x === m.x && place.z === m.z) return;
    }
    const kind = m.icon || SHAPE_ICON[m.shape], color = m.color || '#e8559a';
    if (!kind) { ctx.fillStyle = color; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, off ? 4 : rs, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); return; }
    const r = off ? 5 : kind === 'player' ? (rs + 1) * 12 / 9 : kind === 'target' ? rs + 1 : kind === 'suca' ? 5.5 : kind === 'pickup' ? 7 : 7.5;
    drawIcon(ctx, kind, x, y, r, m.icon && ICON_COLOR[kind] && kind !== 'pickup' && kind !== 'target' ? undefined : { color });   // a pickup and a target take the job's colour, and so does a kind the icons have no colour for; the rest their own
  }
  function buildLand(M) { // the coastline (and islands) as one Path2D in world metres, built once
    landPath = new Path2D();
    for (const flat of [M.land, ...(M.islands || [])]) {
      if (!flat || flat.length < 6) continue;
      landPath.moveTo(flat[0], flat[1]);
      for (let i = 2; i < flat.length; i += 2) landPath.lineTo(flat[i], flat[i + 1]);
      landPath.closePath();
    }
    bbox = M.bbox;
  }
  function paintBase(p) {
    const g = p.g; paintStamp++; p.edges = null;
    g.setTransform(S, 0, 0, S, -p.i * T * S, -p.j * T * S); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]); g.lineCap = g.lineJoin = 'round';   // the whole state, every time: a context may have been reset
    const t0 = performance.now();
    g.fillStyle = SEA; g.fillRect(p.i * T, p.j * T, T, T);
    g.fillStyle = LAND; g.fill(landPath);
    const ms = performance.now() - t0; if (ms > stats.baseMax) stats.baseMax = ms;
  }
  function poly(path, a) { path.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) path.lineTo(a[i], a[i + 1]); }
  // Whole footprints belong to a single tile even when a church or
  // palazzo crosses a tile seam. Keep just the overhanging outlines in
  // the existing canvas LRU. Whichever side finishes second adds them
  // to the other side, without repainting its streets or fetching data.
  function paintBuildings(p, buildings) {
    const x0 = p.i * T, z0 = p.j * T, x1 = x0 + T, z1 = z0 + T;
    const all = new Path2D();
    let edges = null;
    let minI = p.i, minJ = p.j, maxI = p.i, maxJ = p.j;
    if (buildings) for (const b of buildings) {
      footprint(all, b);
      const a = b.p;
      let crosses = false;
      for (let n = 0; n < a.length; n += 2) {
        if (a[n] < x0) { minI = p.i - 1; crosses = true; }
        if (a[n] > x1) { maxI = p.i + 1; crosses = true; }
        if (a[n+1] < z0) { minJ = p.j - 1; crosses = true; }
        if (a[n+1] > z1) { maxJ = p.j + 1; crosses = true; }
      }
      if (crosses) footprint(edges ||= new Path2D(), b);
    }
    p.g.fillStyle = BLD;
    p.g.fill(all);
    p.edges = edges && { path: edges, minI, maxI, minJ, maxJ };
    for (let i = p.i - 1; i <= p.i + 1; i++) for (let j = p.j - 1; j <= p.j + 1; j++) {
      const near = pieces.get(key(i,j));
      if (!near?.detail || near === p || near.blank) continue;
      const e = near.edges;
      if (e && p.i >= e.minI && p.i <= e.maxI && p.j >= e.minJ && p.j <= e.maxJ) p.g.fill(e.path);
      if (edges && i >= minI && i <= maxI && j >= minJ && j <= maxJ) {
        near.g.fillStyle = BLD; near.g.fill(edges);
      }
    }
  }
  function paintDetail(p, d) {
    const g = p.g;
    paintBase(p);
    // areas (parks, forest, water, plazas, piers)
    // Batch consecutive like-coloured parcels, keeping the painter's
    // order where fields, pitches and water features overlap.
    let parcels = null, last = '';
    if (d.areas) for (const a of d.areas) {
      const col = AREA[a.k]; if (!col || !a.p || a.p.length < 6) continue;
      if (col !== last) {
        if (parcels) g.fill(parcels);
        parcels = new Path2D(); g.fillStyle = last = col;
      }
      footprint(parcels, a);
    }
    if (parcels) g.fill(parcels);
    // roads: one stroke per colour and width
    g.lineCap = g.lineJoin = 'round';
    const buckets = new Map();
    if (d.roads) for (const r of d.roads) {
      const k = r.k; let col, w;
      if (k === 'pedestrian') { col = '#f6efe0'; w = r.w * 1.3; }
      else if (k === 'track') { col = TRACK; w = Math.max(2.5, r.w); }
      else if (k === 'pier') { col = AREA.pier; w = r.w * 1.3; }
      else if (DRIVABLE.has(k) || EXTRA_ROADS.has(k)) { col = '#ffffff'; w = r.w * 1.3; }
      else continue;
      const bk = col + w; let b = buckets.get(bk);
      if (!b) buckets.set(bk, b = { col, w, path: new Path2D(), ord: col === '#ffffff' ? 2 : col === '#f6efe0' ? 1 : 0 });
      poly(b.path, r.p);
    }
    const order = [...buckets.values()].sort((a, b) => a.ord - b.ord || a.w - b.w);
    let reset = false;
    for (const b of order) { g.strokeStyle = b.col; g.lineWidth = b.w; g.stroke(b.path); if (g.strokeStyle !== b.col) reset = true; }   // (a style that does not read back: the context was reset under us, the owner's phone drew such roads black)
    paintBuildings(p,d.buildings);
    if (reset || g.lineWidth === 1 && order.length && order[order.length - 1].w !== 1 || (g.isContextLost && g.isContextLost())) { stats.resets++; p.tries = (p.tries || 0) + 1; p.detail = p.tries > 3; paintBase(p); return; }   // try again on a later frame, a few times
    p.detail = true; stats.detailed++;
    verify(p);
  }
  function getPiece(i, j, make) {
    const k = key(i, j); let p = pieces.get(k);
    if (p) { pieces.delete(k); pieces.set(k, p); return p; }
    if (!make) return null;
    if (!pool.length) for (const [q, o] of pieces) if (!active.includes(o)) { pieces.delete(q); pool.push({ c: o.c, g: o.g }); if (o.blank) { o.blank = false; stats.dead--; } break; }   // the oldest piece not in use (the view uses at most 9 of the 18)
    if (!pool.length) return null;
    const s = pool.pop();
    p = { c: s.c, g: s.g, i, j, detail: false, blank: false };
    pieces.set(k, p);
    paintBase(p); stats.painted++;
    verify(p);
    return p;
  }
  // A blank canvas reads back transparent: paintBase covers every pixel with something opaque. The canvas gets a new backing and the piece is painted again (the detail follows in upgradeOne).
  // Reading a pixel can block the entire GPU queue (60–109 ms on tested
  // phones). Use context loss notifications from the first frame on browsers
  // that support both APIs. Keep the blank-pixel fallback for older canvases.
  const TOLD = typeof CanvasRenderingContext2D !== 'undefined' && typeof CanvasRenderingContext2D.prototype.isContextLost === 'function' && typeof HTMLCanvasElement !== 'undefined' && 'oncontextlost' in HTMLCanvasElement.prototype;
  let slowReads = 0;
  const dear = () => slowReads >= 3;
  function isBlank(p) {
    if (TOLD) return !!p.g.isContextLost();
    const t0 = performance.now(), b = isBlank0(p), ms = performance.now() - t0; stats.reads++; stats.readMs += ms; if (ms > stats.readMax) stats.readMax = ms; if (ms > 8) slowReads++;
    return b;
  }
  function isBlank0(p) { try { return (p.g.isContextLost && p.g.isContextLost()) || p.g.getImageData(RES >> 1, RES >> 1, 1, 1).data[3] === 0; } catch (e) { return true; } }
  function verify(p) {
    if (!isBlank(p)) { if (p.blank) { p.blank = false; stats.dead--; } return; }
    stats.blanks++;
    if (TOLD) {
      // A lost context cannot paint until onBack. Resizing it here would
      // throw away its surface and can prevent the restore notification.
      if (!p.blank) { p.blank = true; stats.dead++; paintStamp++; }
      return;
    }
    p.c.width = p.c.height = RES; p.g = p.c.getContext('2d') || p.g; p.detail = false; p.tries = 0; paintBase(p);
    const b = isBlank(p); if (b !== p.blank) { p.blank = b; stats.dead += b ? 1 : -1; }
  }
  let checkI = 0, checkT = 0, fresh = false;   // fresh: a piece was made in the last scan (its base painted): the detail paint waits a frame
  function scan(R) { // pieces for every tile in the visible disc plus a margin
    if (!landPath) { if (world.manifest) buildLand(world.manifest); else return; }
    const r = R + PRE, i0 = Math.floor((car.x - r) / T), i1 = Math.floor((car.x + r) / T), j0 = Math.floor((car.z - r) / T), j1 = Math.floor((car.z + r) / T);
    active.length = 0; fresh = false;
    // A piece the view already reaches is made at once. One that only the margin reaches is made one a scan: a row of three in one frame was 35 ms of a Pixel 3a's frame and 90 to 107 of a Samsung A51's
    // (25 Nov 2026), and the margin gives them the time.
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      if ((i + 1) * T < bbox[0] || i * T > bbox[2] || (j + 1) * T < bbox[1] || j * T > bbox[3]) continue; // pure sea outside the baked area
      const seen = (i + 1) * T >= car.x - R && i * T <= car.x + R && (j + 1) * T >= car.z - R && j * T <= car.z + R, had = pieces.has(key(i, j));
      const p = getPiece(i, j, seen || !fresh); if (p) { active.push(p); if (!had) fresh = true; } else if (!seen && fresh) scanT = 0;   // the next one on the next frame
    }
    stats.pieces = pieces.size;
    if (!TOLD && (checkT -= 0.2) <= 0 && active.length) { checkT = dear() ? 30 : 2; verify(active[checkI++ % active.length]); }   // one piece every 2 s: a canvas can also lose its pixels later
  }
  function upgradeOne() { // at most one detail paint per frame
    for (const p of active) {
      if (p.detail || p.blank) continue;
      const d = world.tileData(p.i, p.j);
      if (!d) continue;
      const t0 = performance.now();
      try { paintDetail(p, d); } catch (e) { p.detail = true; console.warn('[minimap] tile', p.i, p.j, e); }
      const ms = performance.now() - t0; stats.lastMs = ms; stats.sumMs += ms; if (ms > stats.maxMs) stats.maxMs = ms;
      return true;
    }
    return false;
  }

  function drawTiles(R, ctx = mini) {
    const x0 = car.x - R, x1 = car.x + R, z0 = car.z - R, z1 = car.z + R, e = 1; // e: overlap in metres so rotated seams never show the sea
    for (const p of active) {
      const px = p.i * T, pz = p.j * T;
      if (px > x1 || px + T < x0 || pz > z1 || pz + T < z0) continue;
      ctx.drawImage(p.c, px - car.x - e, pz - car.z - e, T + 2 * e, T + 2 * e);
    }
  }

  function paintRoute(ctx, route, color, cx, cy, ca, sa, k) {
    if (route.length < 2) return;
    ctx.lineCap = ctx.lineJoin = 'round';
    // Build the centreline just once for both strokes. Ignore runs wholly
    // outside one edge, retaining crossings and later re-entry on loops.
    // cy is 60% of the cockpit screen height, 50% on the circular map.
    const right = cx*2 + 6, bottom = cy*2 + 6;
    let px = cx, py = cy, skipped = false;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const first = route.i0 || 0;
    for (let i = first ? first-1 : 0; i < route.length; i++) {
      const dx = ((i < first ? route.px : route[i][0]) - car.x) * k;
      const dz = ((i < first ? route.pz : route[i][1]) - car.z) * k;
      const x = cx + dx * ca - dz * sa, y = cy + dx * sa + dz * ca;
      if ((x < -6 && px < -6) || (y < -6 && py < -6) ||
          (x > right && px > right) || (y > bottom && py > bottom)) skipped = true;
      else {
        if (skipped) ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        skipped = false;
      }
      px = x; py = y;
    }
    ctx.strokeStyle = '#120a0e'; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke();
    if (route.tail) {
      const dx = (route.tail.x - car.x) * k, dz = (route.tail.z - car.z) * k;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(px, py);
      ctx.lineTo(cx + dx * ca - dz * sa, cy + dx * sa + dz * ca);
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = '#120a0e'; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
    }
  }

  function paintArrow(ctx, x, y) {
    ctx.fillStyle = '#c41e2a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 6, y + 7);
    ctx.lineTo(x - 6, y + 7); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // No rim markers. Keep the bag clear of the arrow at the counter.
  function drawPlaces(ctx, cx, cy, ca, sa, k, height) {
    const places = getPlaces?.();
    if (!places?.length) return;
    for (const place of places) {
      const p = place.ref || place;
      const dx = (p.x - car.x) * k, dz = (p.z - car.z) * k;
      let x = dx * ca - dz * sa, y = dx * sa + dz * ca;
      const r = Math.hypot(x, y);
      if (height ? Math.abs(x) > cx - 10 || y < 10 - cy || y > height - cy - 10 : r > cx - 10) continue;
      if (r < 1) { x = 20; y = 0; }
      else if (r < 20) { x *= 20 / r; y *= 20 / r; }
      if (place.icon === 'spot') {
        ctx.save(); ctx.translate(cx+x,cy+y+6); ctx.scale(.62,.62);
        drawPlacePin(ctx); ctx.restore();
      } else drawIcon(ctx, place.icon, cx+x, cy+y, place.icon==='lapino'?10:place.icon==='spisa'?9:7.5, place);
    }
  }
  function drawPortrait(ctx, w, h) {
    const cx = w / 2, cy = h * 0.6;
    const k = zoom * 1.65, angle = viewTh() - Math.PI, ca = Math.cos(angle), sa = Math.sin(angle);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    ctx.fillStyle = SEA; ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(angle); ctx.scale(k, k);
    if (landPath) {
      ctx.save(); ctx.translate(-car.x, -car.z); ctx.fillStyle = LAND; ctx.fill(landPath); ctx.restore();
    }
    drawTiles(Math.hypot(cx, cy) / k, ctx);
    ctx.restore();
    drawPlaces(ctx, cx, cy, ca, sa, k, h);
    paintRoute(ctx, pinRoute, '#ffc93c', cx, cy, ca, sa, k);
    paintRoute(ctx, followRoute, '#00c8f0', cx, cy, ca, sa, k);
    paintRoute(ctx, mapRoute, '#e8559a', cx, cy, ca, sa, k);
    for (const m of mapMarkers) {
      if (fromMap(m)) continue;
      const dx = (m.x - car.x) * k, dz = (m.z - car.z) * k;
      const x = dx * ca - dz * sa, y = dx * sa + dz * ca;
      const edge = Math.max(Math.abs(x) / (cx - 9), y / (h - cy - 9), -y / (cy - 9));
      if (edge > 1 && NO_RIM.has(m.icon)) continue;
      const factor = 1 / Math.max(1, edge);
      drawMarker(cx + x * factor, cy + y * factor, m, edge > 1, m.size || 5, ctx);
    }
    paintArrow(ctx, cx, cy);
    ctx.restore();
    return routeDirection(mapRoute.length > 1 ? mapRoute : followRoute.length > 1 ? followRoute : pinRoute, car);
  }

  // ---------- frame ----------
  // Everything the picture on the canvas is made of, value by value, as it was when it was last drawn. sameAsDrawn(false) says whether a new picture would be the same one; sameAsDrawn(true) notes the values.
  // paintStamp counts the paintings of the pieces (and what else changes the picture without changing a value here: the page resized, which decides whether a player's name is written).
  const drawn = []; let n = 0, same = true, noting = false;
  const put = v => { if (drawn[n] !== v) { same = false; if (noting) drawn[n] = v; } n++; };
  function sameAsDrawn(note) {
    n = 0; same = true; noting = note;
    put(car.x); put(car.z); put(viewTh()); put(zoom); put(paintStamp); put(stats.dead); put(landPath);
    put(pinRoute.tail?.x); put(pinRoute.tail?.z);
    put(mapRoute.direct); put(followRoute.direct); put(pinRoute.direct);
    put(mapRoute.length); put(mapRoute.i0 || 0); put(mapRoute.px); put(mapRoute.pz); put(followRoute.length); put(followRoute.i0 || 0); put(followRoute.px); put(followRoute.pz); put(pinRoute.length); put(pinRoute.i0 || 0); put(pinRoute.px); put(pinRoute.pz);
    let rs = 0; for (let i = 0; i < mapRoute.length; i++) rs += (mapRoute[i][0] * 0.37 + mapRoute[i][1] * 0.11) * (i + 1);
    let fs = 0; for (let i = 0; i < followRoute.length; i++) fs += (followRoute[i][0] * 0.37 + followRoute[i][1] * 0.11) * (i + 1);
    let ps = 0; for (let i = 0; i < pinRoute.length; i++) ps += (pinRoute[i][0] * 0.37 + pinRoute[i][1] * 0.11) * (i + 1);
    const places = getPlaces?.();
    put(places?.length || 0);
    if (places) for (const place of places) { put(place.icon); put(place.found); put(place.night); put((place.ref || place).x); put((place.ref || place).z); }
    put(rs); put(fs); put(ps); put(mapMarkers.length);
    for (const m of mapMarkers) { put(m.x); put(m.z); put(m.size); put(m.shape); put(m.icon); put(m.color); put(m.player); put(m.name); }
    if (note) drawn.length = n; else if (drawn.length !== n) same = false;
    return same;
  }
  function draw(dt) {
    const t0 = performance.now();
    const v = Math.abs(car.vf || 0);
    // Preserve the HUD footprint. Reach city scale by 65 km/h, then
    // keep easing out to motorway scale. Slow recovery avoids brake pumping.
    const city = Math.min(1, Math.max(0, (v - 3) / 15));
    const fast = Math.min(1, Math.max(0, (v - 18) / 20));
    const target = car.onFoot ? .95 : .75 - .17*city*city*(3-2*city) - .15*fast*fast*(3-2*fast);
    zoom += (target-zoom) * (1-Math.exp(-(dt || .016)*(target<zoom ? 3 : 1.9)));
    if (Math.abs(target-zoom)<.001) zoom=target;
    const R = W / 2 / zoom;
    {
      const ci = Math.floor(car.x / T), cj = Math.floor(car.z / T);
      scanT -= dt || 0.016;
      let made = false;
      if (scanT <= 0 || ci !== scanI || cj !== scanJ || !landPath) { scanT = 0.2; scanI = ci; scanJ = cj; scan(R); made = fresh; }
      if (!made && upgradeOne()) { sinceDraw = 1; paintStamp++; }   // a piece got its detail (or a fresh base after a reset): the picture is another one even with the lapa standing still
    }
    // A canvas drawn every frame goes through the page's compositing every frame (a new texture for the browser each time; on Safari that is the dear part): 30 times a second while anything moves,
    // a heading up map turning at that rate looks the same; twice a second for what the sum below cannot see, such as a marker changing colour or a move smaller than its steps;
    // and not at all while the picture would come out the same to the pixel (standing still): sameAsDrawn compares everything the picture is made of with what is on the canvas.
    sinceDraw += dt || 0.016;
    if (sinceDraw < .03) return;   // no marker scan on frames between display updates
    let sig = Math.round(car.x * 4) * 1.7 + Math.round(car.z * 4) * 2.3 + Math.round(viewTh() * 200) * 31 + Math.round(zoom * 500) * 97 + mapRoute.length + (mapRoute.i0 || 0) + followRoute.length * 7 + (followRoute.i0 || 0) * 13 + pinRoute.length * 3 + (pinRoute.i0 || 0) * 5;
    const places = getPlaces?.();
    sig += places?.length || 0;
    if (places) for (const place of places) if (place.ref) sig += place.ref.x * .7 + place.ref.z * 1.3;
    for (const m of mapMarkers) sig += m.x * 0.7 + m.z * 1.3 + (m.size || 0);
    if (sinceDraw < (sig !== lastSig ? 0.03 : 0.5)) return;
    if (sig === lastSig && sameAsDrawn(false)) { stats.skipped++; sinceDraw = 0; return; }   // (and looks again in half a second, not on every frame)
    sinceDraw = 0; lastSig = sig; sameAsDrawn(true);
    mini.save();
    mini.clearRect(0, 0, W, W);
    mini.beginPath(); mini.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); mini.clip();
    mini.fillStyle = SEA; mini.fillRect(0, 0, W, W);
    mini.translate(W / 2, W / 2);
    mini.rotate(viewTh() - Math.PI);
    mini.scale(zoom, zoom);
    if (stats.dead > 0 && landPath) { mini.translate(-car.x, -car.z); mini.fillStyle = LAND; mini.fill(landPath); mini.translate(car.x, car.z); }   // pieces that stay blank (see the top of this file): at least the land
    drawTiles(R);
    mini.restore();
    // Markers from other modules (missions, stigghiulari, other players), drawn after restore() in plain
    // screen space: rotate each offset by the same angle as the map (heading up), scale like the map.
    // Off-map markers are pinned to the rim so the direction still reads.
    const a = viewTh() - Math.PI, ca = Math.cos(a), sa = Math.sin(a), k = zoom;
    drawPlaces(mini, W / 2, W / 2, ca, sa, k);
    if (mapRoute.length > 1 || followRoute.length > 1 || pinRoute.length > 1) {
      mini.save(); mini.beginPath(); mini.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); mini.clip();
      paintRoute(mini, pinRoute, '#ffc93c', W / 2, W / 2, ca, sa, k);   // the player's own pin: gold, under everything (a mission's way hides it anyway, src/guide/map-pin.js)
      paintRoute(mini, followRoute, '#00c8f0', W / 2, W / 2, ca, sa, k);   // a player we follow: blue, under a mission's pink
      paintRoute(mini, mapRoute, '#e8559a', W / 2, W / 2, ca, sa, k);
      mini.restore();
    }
    let near = null, nearD = 1e9, nx, ny;   // the nearest other player on the map: its name is written beside it when the map is big enough to read it
    for (const m of mapMarkers) {
      if (fromMap(m)) continue;
      const dx = (m.x - car.x) * k, dz = (m.z - car.z) * k;
      let px = dx * ca - dz * sa, pz = dx * sa + dz * ca;
      const rim = W / 2 - 8, r2 = dx * dx + dz * dz, off = r2 > rim * rim;
      if (off && NO_RIM.has(m.icon)) continue;
      const r = Math.sqrt(r2);
      if (off) { px *= rim / r; pz *= rim / r; }
      // another player's ring grows as the player comes near: 3.5 px (200 px canvas) from 400 m out, 6.5 px inside 40 m, never more, so it stays a thin ring round the arrow and clear of a mission mark
      const rs = m.player ? 3.5 + 3 * Math.min(1, Math.max(0, (400 - r / k) / 360)) : m.size || 5;
      drawMarker(W / 2 + px, W / 2 + pz, m, off, rs);
      if (m.player && !off && r < nearD) { nearD = r; near = m; nx = W / 2 + px; ny = W / 2 + pz; }
    }
    // On a phone the map is about 98 px wide, a 200 px canvas shown at half size: a name would be 5 px tall. So there it is the dot only; from 150 px up, the nearest player gets a name.
    if (near && near.name && canvas.clientWidth >= 150) {
      const m = near, x = nx, y = ny; mini.font = "700 12px 'Barlow Condensed', system-ui, sans-serif"; mini.textBaseline = 'middle'; mini.lineJoin = 'round';
      const w = mini.measureText(m.name).width, left = x + 12 + w > W - 6; mini.textAlign = left ? 'right' : 'left';
      const tx = left ? x - 12 : x + 12; mini.lineWidth = 3.5; mini.strokeStyle = 'rgba(11,7,9,.85)'; mini.strokeText(m.name, tx, y); mini.fillStyle = '#e8fbff'; mini.fillText(m.name, tx, y); mini.textAlign = 'start';
    }
    paintArrow(mini, W / 2, W / 2);
    const ms = performance.now() - t0; stats.frames++; stats.drawMs += ms; if (ms > stats.drawMax) stats.drawMax = ms;
  }

  const api = { draw, drawPortrait, get revision() { return stats.frames; }, pieces, peaks() { const r = { reads: stats.reads, readMax: stats.readMax, maxMs: stats.maxMs, baseMax: stats.baseMax }; stats.reads = stats.readMax = stats.maxMs = stats.baseMax = 0; return r; },   /* the longest of each since the last asking (?bench) */ stats: () => ({ ...stats, zoom, active: active.length, res: RES, cap: CAP, avgDrawMs: stats.drawMs / Math.max(1, stats.frames) }) };
  if (location.search.includes('debug')) window.__pdMinimap = api;
  return api;
}
