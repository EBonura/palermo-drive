// Start picker map: an illustrated 2D map of the whole city, drawn from the game's own baked data. Owned by the game-shell work.
//   - sea, coastline and islands, and the terrain grid (Monte Pellegrino and the hills shaded) come from world/manifest.json (world.manifest);
//   - roads in three tiers, parks / woods / farmland / sand, and a built-up haze come from assets/ui/startmap.json (tools/startmap.py bakes
//     it from the world tiles, the tiles themselves are far too big to fetch for an overview); the centro's building footprints are D.buildings.
// Pan (drag), pinch zoom, mouse wheel, +/- buttons. Start points are pins (spots); tap one for a popup with "Parti da qui". A second layer shows
// the events from missions.events() with their own icons and a show/hide toggle. Every pin shows its own icon: where they pile up (the Quattro Canti have a dozen places and events within 400 m)
// they come apart as the map zooms. Redraws only when something changed.
//
//   const map = createStartMap({ host, world, D, spots, quarters, getLang, getCar, getEvents, onStart });
//   map.show() / map.hide()      the screen opened / closed (loads the data on first use)
//   map.key(code, shift)         keyboard: arrows pan, +/- zoom, Tab cycles the pins, E toggles events; returns true when it used the key
//   map.startSelected()          what the popup button does: calls onStart(x, z, info)
//   map.applyLang()              the language changed
// spots: [{ name, x, z, q }], quarters: [{ name, x, z }], getEvents(): [{ id, kind, name, x, z, night? }], getCar(): { x, z, th } | null.

import { browseOnSwipe } from './journey.js';
import { NIGHT_HOURS } from '../core/night-hours.js';
import { SHOPS } from '../spisa/shops.js';
import { ITEMS as GOODS } from '../spisa/items.js';
import { footprint } from './map-footprints.js';
import { drawIcon, ICON_COLOR, drawPlacePin } from './map-icons.js';   // the same icons as the minimap
import { vp } from '../core/viewport.js';
import { SUCA_TAGS } from '../progress/suca-tags.js';   // the 800 wall tags (src/progress/suca.js), shown on demand   // the quarter that has its eyes on you, filled (the same as on the minimap)
import { assetUrl } from '../core/asset-url.js';
const ASSET = assetUrl('ui/startmap.json');
const CELL = 1000;                     // metres per road/area cell
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const OPEN_SPAN = 6000;               // metres across the shorter side of the map when it opens
const K_MAX = 1.4;                     // px per metre at full zoom (a street is wide)
const hhmm = h => [Math.floor(h), Math.round(h % 1 * 60)].map(n => String(n).padStart(2,'0')).join(':');
const SHOP_KEY = 'palermoDrive.mapShops';
const EV_KEY = 'palermoDrive.mapEvents';
const TAG_KEY = 'palermoDrive.mapTags';   // which of the wall tags the map shows: [SUCA, 800A] (the owner, 8 Dec 2026: an option, the SUCA ones hidden on their own)
const TAG_K = 0.3;   // map scale (px per metre) from which a tag can be tapped (further out the dots would take the taps meant for the places)
const VIEW_KEY = 'palermoDrive.mapView';   // where the map was looking and how close, so it opens there again (the owner, 6 Dec 2026: no reset on every opening)

const L = {
  spot: ['Puastu ri paittenza', 'Start place'], granita: ['Granita', 'Granita kiosk'], grill: ['Stigghiola e pollanche', 'Stigghiola and corn stalls'], manci: ['Manci', 'Manci'], tour: ['Tour râ Morti', 'Tour of Death'], sciarpi: ['Sciaippi rosanero', 'Rosanero scarves'], shrine: ['Santuzza', 'Santuzza shrine'], memorial: ['Àrbuli râ mimoria', 'Memorial trees'], stele: ['Lapidi', 'Memorial stones'], school: ['Scola', 'School'], club: ['Zsa Zsa Mon Amour', 'Zsa Zsa Mon Amour (club)'], friend: ['Amicu', 'Friend'],
  lapino: ['Lapini · Panelle, spinciuni e aranci', 'Food vans · Panelle, spinciuni and oranges'],
  arrotino: ['Arrotino: Garage a mità prezzu', 'Arrotino: Garage at half price'],
  tape: ['Cassetta', 'Tape'], tapeGot: ['Cassetta pigghiata', 'Tape collected'], player: ['N’avutru ca ghiuoca', 'Another player'], legend: ['Legenda', 'Legend'],
  here: ['Pàitti ri ccà', 'Start here'], events: ['Eventi', 'Events'], you: ['Sì ccà', 'You are here'],
  fare: ['Cliente', 'Fare'], carro: ['Fistinu', 'Festino float'], urgent: ['Cuoissa ri prescia', 'Urgent fare'], food: ['Manciari', 'Food'], pub: ['Pub', 'Pub'], race: ['Cuoissa', 'Race'], rave: ['Rave', 'Rave'], leaf: ['Fuogghi', 'Leaves'], horns: ['Missioni', 'Mission'], dump: ['Discarica', 'Landfill'], penna: ['Pinni', 'Pens'], night: ['ri notti', 'at night'],
  zin: ['Cchiù ranni', 'Zoom in'], zout: ['Cchiù nicu', 'Zoom out'],
  drive: ['Pòrtami ḍḍà', 'Take me there'], unpin: ['Lassa u puntu', 'Remove pin'], mine: ['Puntu signatu', 'Your pin'],
  hintPad: ['Levetta sinistra: muovi · destra: puntaturi · A: clicca o metti u puntu · LT e RT: zoom · X: eventi · Y: lista', 'Left stick: pan · right stick: pointer · A: click or drop a pin · LT and RT: zoom · X: events · Y: list'],
  tagS: ['Scrittu SUCA', 'SUCA tag'], tag8: ['Scrittu 800A', '800A tag'], tags: ['Scritti SUCA e 800A', 'SUCA and 800A tags'], tagGot: ['Pigghiatu', 'Collected'], tagNew: ['Ancora a pigghiari', 'Not collected yet'],   // DRAFTS (Cademia Siciliana check)
  hint: ['Frecci: muovi · + e −: zoom · Tab: puasti · E: eventi · P: puntu · L: lista', 'Arrows: pan · + and −: zoom · Tab: places · E: events · P: pin · L: list'],
};
const KIND = ICON_COLOR;
const SCHOOL_K = 0.12;                 // px per metre from which the schools show (the zoom at which the places get their names)
const THING = new Set(['granita', 'grill', 'manci', 'shrine', 'friend', 'carro', 'arrotino', 'memorial', 'stele', 'school', 'club']);   // the minimap's markers that stay where they are: they are on this map too
const LEGEND = ['spot', 'lapino', 'fare', 'urgent', 'food', 'pub', 'race', 'rave', 'leaf', 'horns', 'dump', 'penna', 'carro', 'granita', 'grill', 'manci', 'tour', 'sciarpi', 'shrine', 'memorial', 'stele', 'club', 'friend', 'arrotino', 'tape', 'tapeGot', 'player'];   // (the rows with a switch, events and the wall tags, come first: LAYERS)

// palette: warm paper land, pale sea, rosanero only for the pins and the major roads
const C = {
  sea: '#9fcde0', shelf: '#b9dcea', land: '#f2ead7', green: '#c4daa2', forest: '#aecb8f', farm: '#e0e5b8', water: '#9fcde0', sand: '#f4e3b4',
  haze: [204, 168, 124], bld: '#d9bf97', label: '#6a5843', halo: 'rgba(250,244,230,.92)',
  roadA: ['#e8559a', '#ffe2ef'], roadB: ['#cdb98f', '#fffdf6'], roadC: ['#ddd0b2', '#ffffff'],
};

export function createStartMap({ host, world, D, spots, quarters, getLang, getCar, getEvents, getPlayers, getTapes, getMarkers, getTagFound, getArrotini, getMobile, onStart, onDrive, pin }) {   // getTagFound(id): whether a wall tag is collected (src/progress/suca.js has)   // pin: the player's own pin (src/guide/map-pin.js), onDrive(x, z, name): Pòrtami ddà; both only in a game (getCar() set), never on the title's start picker
  host.innerHTML = `<canvas class="pd-mp-cv" aria-hidden="true"></canvas><canvas class="pd-mp-sel" aria-hidden="true" style="display:none"></canvas>
    <div class="pd-mp-bar"><button class="pd-mp-lg" type="button" data-nav data-map="legend" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg><span></span></button><span class="pd-mp-tools"><button class="pd-mp-btn" type="button" data-nav data-map="zout" data-t="zout" data-a="1"><i class="pdk" data-k="LT"></i><b>&minus;</b></button><button class="pd-mp-btn" type="button" data-nav data-map="zin" data-t="zin" data-a="1"><i class="pdk" data-k="RT"></i><b>+</b></button></span></div>
    <div class="pd-mp-leg" hidden></div>
    <div class="pd-mp-pop" hidden><div class="pd-mp-nav">
      <button class="pd-browse" type="button" data-step="-1">‹</button>
      <div aria-live="polite"><div class="pd-mp-pt"></div><div class="pd-mp-ps"></div></div>
      <button class="pd-browse" type="button" data-step="1">›</button></div>
      <button class="pd-btn sm drive pd-mp-b1" type="button" data-nav data-do="mapdrive"><span class="pd-in"><i class="pd-mp-ic"></i><span class="pd-l1"></span></span></button>
      <button class="pd-btn sm drive pd-mp-b2" type="button" data-nav data-do="mapgo"><span class="pd-in"><i class="pd-mp-ic"></i><span class="pd-l1"></span></span></button></div>
    <div class="pd-mp-hint"></div>`;
  const cv = host.querySelector('.pd-mp-cv'), g = cv.getContext('2d');
  const ov = host.querySelector('.pd-mp-sel'), og = ov.getContext('2d');   // the chosen pin alone, on its own small canvas, so it can hop every frame without the whole map being drawn again
  cv.style.opacity = '0';   // shown only once every layer is in (the owner, 22 Nov 2026: wait a moment longer rather than see the map fill in)
  const pop = host.querySelector('.pd-mp-pop'), popT = pop.querySelector('.pd-mp-pt'), popS = pop.querySelector('.pd-mp-ps'), hint = host.querySelector('.pd-mp-hint');
  const popB1 = pop.querySelector('.pd-mp-b1'), popB2 = pop.querySelector('.pd-mp-b2');
  const popNav = pop.querySelector('.pd-mp-nav');
  for (const b of popNav.querySelectorAll('[data-step]')) b.addEventListener('click', () => cycle(+b.dataset.step));
  browseOnSwipe(popNav, dir => { if (popNav.classList.contains('browse')) cycle(dir); });
  // the buttons' icons (the owner, 8 Dec 2026), drawn like the touch pads' (src/ui/mobile.js): Pòrtami ḍḍà a navigation arrow, Pàitti ri ccà a map pin, Lassa u puntu a cross
  const IC = {
    drive: '<svg viewBox="0 0 48 48"><path d="M24 5 39 41 24 32 9 41z" /></svg>',
    go: '<svg viewBox="0 0 48 48"><path d="M24 44s13-13.6 13-24a13 13 0 0 0-26 0c0 10.4 13 24 13 24z" /><circle cx="24" cy="20" r="4.5" /></svg>',
    unpin: '<svg viewBox="0 0 48 48"><path d="M14 14l20 20M34 14 14 34" /></svg>',
  };
  popB1.querySelector('.pd-mp-ic').innerHTML = IC.drive;   // b1: Pòrtami ddà (in a game only); b2: Amunì, paiti ri ccà (the jump), or Lassa u puntu on the player's own pin
  let preview = null;   // the way from the car to the chosen place before it is taken (flat x, z), drawn gold
  const inGame = () => !!(pin && getCar && getCar());
  const lgBtn = host.querySelector('.pd-mp-lg'), legEl = host.querySelector('.pd-mp-leg'), bar = host.querySelector('.pd-mp-bar');
  const li = () => getLang() === 'it' ? 0 : 1;

  // ---------- state ----------
  let playersT = 0, W = 0, H = 0, dpr = 1, k = 0.03, vx = 0, vz = 0, kMin = 0.01, shown = false, dirty = false, raf = 0;
  let sel = null, events = [], showEvents = true, evTick = 0, popW = 0, popH = 0, ptrKind = 'mouse';
  try { showEvents = localStorage.getItem(EV_KEY) !== '0'; } catch (e) { /* private mode */ }
  let showShops = true;
  try { showShops = localStorage.getItem(SHOP_KEY) !== '0'; } catch (e) { /* private mode */ }
  let showTags = false;   // off until asked for: 800 of them; SUCA and 800A are one layer (the owner, 9 Dec 2026). The saved value was [SUCA, 800A]: either one on turns the layer on
  try { const v = JSON.parse(localStorage.getItem(TAG_KEY) || '[]'); showTags = v[0] === 1 || v[1] === 1; } catch (e) { /* private mode */ }
  const pins = []; // reused: { x, z, kind: 'spot'|'event', ref }
  let M = null, landPath = null, terrain = null, terrainJob = null, built = null, data = null, loading = false, haveBld = false;
  const roads = { a: null, b: null, c: null }, areas = {};

  // ---------- data: coast and terrain from the manifest ----------
  function pairsPath(flat, p) { p.moveTo(flat[0], flat[1]); for (let i = 2; i < flat.length - 1; i += 2) p.lineTo(flat[i], flat[i + 1]); p.closePath(); }
  function prepManifest() {
    if (M || !world || !world.manifest) return !!M;
    M = world.manifest;
    landPath = new Path2D(); pairsPath(M.land, landPath);
    for (const isl of M.islands || []) if (isl && isl.length >= 6) pairsPath(isl, landPath);
    if (M.far && M.far.h) terrainJob = buildTerrain(M.far);
    return true;
  }
  // Hillshade of the far terrain grid, bicubic-upsampled 3x so the 100 m cells do not show, built in slices (a few ms per frame).
  function buildTerrain(far) {
    const U = 3, nx = far.nx, nz = far.nz, W2 = (nx - 1) * U + 1, H2 = (nz - 1) * U + 1, cell = far.s / U, src = far.h;
    const wt = [0, 1, 2].map(i => { const t = i / U; return [(-t * t * t + 2 * t * t - t) / 2, (3 * t * t * t - 5 * t * t + 2) / 2, (-3 * t * t * t + 4 * t * t + t) / 2, (t * t * t - t * t) / 2]; });
    const tmp = new Float32Array(W2 * nz), hh = new Float32Array(W2 * H2), out = new ImageData(W2, H2);
    const s = (ix, iz) => src[clamp(iz, 0, nz - 1) * nx + clamp(ix, 0, nx - 1)];
    const az = 40 * Math.PI / 180, lx = -Math.cos(az) * 0.7071, lz = -Math.cos(az) * 0.7071, ly = Math.sin(az), flat = ly, E = 2.4;
    let stage = 0, row = 0;
    const step = budget => {
      const t0 = performance.now();
      while (performance.now() - t0 < budget) {
        if (stage === 0) { // along x for every source row
          for (let ix = 0; ix < nx; ix++) for (let u = 0; u < (ix < nx - 1 ? U : 1); u++) {
            const w = wt[u]; tmp[row * W2 + ix * U + u] = w[0] * s(ix - 1, row) + w[1] * s(ix, row) + w[2] * s(ix + 1, row) + w[3] * s(ix + 2, row);
          }
          if (++row >= nz) { stage = 1; row = 0; }
        } else if (stage === 1) { // along z for every output row
          const iz = Math.floor(row / U), u = row % U, w = wt[u], z0 = clamp(iz - 1, 0, nz - 1), z1 = iz, z2 = clamp(iz + 1, 0, nz - 1), z3 = clamp(iz + 2, 0, nz - 1);
          for (let x = 0; x < W2; x++) hh[row * W2 + x] = w[0] * tmp[z0 * W2 + x] + w[1] * tmp[z1 * W2 + x] + w[2] * tmp[z2 * W2 + x] + w[3] * tmp[z3 * W2 + x];
          if (++row >= H2) { stage = 2; row = 1; }
        } else if (stage === 2) { // shade
          const d = out.data;
          for (let x = 1; x < W2 - 1; x++) {
            const i = row * W2 + x, h = hh[i];
            const hx = (hh[i + 1] - hh[i - 1]) / (2 * cell), hz = (hh[i + W2] - hh[i - W2]) / (2 * cell);
            const nl = 1 / Math.sqrt(hx * hx * E * E + hz * hz * E * E + 1);
            const sh = (-hx * E * lx - hz * E * lz + ly) * nl - flat; // flat ground shades to 0
            const gate = clamp((h - 25) / 90, 0, 1), a1 = Math.min(0.5, Math.abs(sh) * 1.25) * gate * gate * (3 - 2 * gate), c1 = sh > 0 ? 255 : 60; // the flat plain gets no shading, only the hills
            const te = clamp((h - 40) / 420, 0, 1), at = te * te * (3 - 2 * te) * 0.3; // elevation tint: olive-brown
            const a = a1 + at * (1 - a1), o = i * 4;
            if (a <= 0.004 || h < 1) { d[o + 3] = 0; continue; }
            d[o] = (c1 * a1 + 128 * at * (1 - a1)) / a; d[o + 1] = (c1 * a1 + 138 * at * (1 - a1)) / a; d[o + 2] = (c1 * a1 + 88 * at * (1 - a1)) / a; d[o + 3] = a * 255;
          }
          if (++row >= H2 - 1) stage = 3;
        } else {
          const c = document.createElement('canvas'); c.width = W2; c.height = H2; c.getContext('2d').putImageData(out, 0, 0);
          terrain = { c, x: far.x0 - cell / 2, z: far.z0 - cell / 2, w: W2 * cell, h: H2 * cell };
          return true;
        }
      }
      return false;
    };
    return step;
  }

  // ---------- data: roads, areas, built-up haze ----------
  function bounds() { return { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }; }
  function extend(c, x, z) {
    c.x0 = Math.min(c.x0, x); c.z0 = Math.min(c.z0, z);
    c.x1 = Math.max(c.x1, x); c.z1 = Math.max(c.z1, z);
  }
  function cellsOf(list, q) {
    const m = new Map();
    for (const a of list) {
      const n = a[0], p = new Float32Array(2 * n); let x = a[1] * q, z = a[2] * q; p[0] = x; p[1] = z;
      for (let j = 1; j < n; j++) { x += a[1 + 2 * j] * q; z += a[2 + 2 * j] * q; p[2 * j] = x; p[2 * j + 1] = z; }
      const key = ckey(Math.floor(x / CELL), Math.floor(z / CELL)); let c = m.get(key); if (!c) m.set(key, c = { ...bounds(), list: [], path: null });
      for (let i = 0; i < p.length; i += 2) extend(c, p[i], p[i+1]);
      c.list.push(p);
    }
    return m;
  }
  const ckey = (cx, cz) => (cx + 64) * 256 + (cz + 64);
  function pathOf(c, closed) {
    if (!c.path) {
      const p = new Path2D();
      for (const a of c.list) { p.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]); if (closed) p.closePath(); }
      c.path = p; c.list = null;
    }
    return c.path;
  }
  function load() {
    if (data || loading) return; loading = true;
    fetch(ASSET).then(r => r.json()).then(j => {
      data = true;   // (a flag: the raw lists are kept as the cells below, typed)
      for (const t of ['a', 'b', 'c']) roads[t] = cellsOf(j.roads[t] || [], j.q);
      for (const t in j.areas) areas[t] = cellsOf(j.areas[t], j.q);
      const b = j.built, c = document.createElement('canvas'); c.width = b.nx; c.height = b.nz;
      const id = new ImageData(b.nx, b.nz), d = id.data, n = b.nx * b.nz;
      let a = new Float32Array(n), t = new Float32Array(n);
      for (let i = 0; i < n; i++) a[i] = (b.d.charCodeAt(i) - 97) / 15;
      for (let pass = 0; pass < 2; pass++) { // two 3x3 box blurs (separable): the 40 m cells would show as speckle otherwise
        for (let z = 0; z < b.nz; z++) for (let x = 0; x < b.nx; x++) { const i = z * b.nx + x; t[i] = (a[x > 0 ? i - 1 : i] + a[i] + a[x < b.nx - 1 ? i + 1 : i]) / 3; }
        for (let z = 0; z < b.nz; z++) for (let x = 0; x < b.nx; x++) { const i = z * b.nx + x; a[i] = (t[z > 0 ? i - b.nx : i] + t[i] + t[z < b.nz - 1 ? i + b.nx : i]) / 3; }
      }
      for (let i = 0; i < n; i++) { const v = Math.sqrt(a[i]); if (v < 0.02) continue; const o = i * 4; d[o] = C.haze[0]; d[o + 1] = C.haze[1]; d[o + 2] = C.haze[2]; d[o + 3] = Math.round(v * 0.62 * 255); }
      c.getContext('2d').putImageData(id, 0, 0); built = { c, x: b.x0, z: b.z0, w: b.nx * b.s, h: b.nz * b.s };
      dirty = true; schedule();
      setTimeout(centroBuildings, 300);
    }).catch(e => { loading = false; console.warn('[startmap] data', e); });
  }
  // At street scale, drawing every one of the centre's 5,775 footprints
  // for a view of Mondello is wasteful. Keep complete buildings together
  // and check the true extents of each batch, including cross-tile walls.
  const blocks = new Map();
  function centroBuildings() {
    if (haveBld || !D || !D.buildings) return;
    for (const b of D.buildings) {
      const p = b.p; if (!p || p.length < 6) continue;
      const key = ckey(Math.floor(p[0] / 250), Math.floor(p[1] / 250));
      let c = blocks.get(key);
      if (!c) blocks.set(key, c = { ...bounds(), path: new Path2D() });
      for (let i = 0; i < p.length; i += 2) extend(c, p[i], p[i+1]);
      footprint(c.path, b);
    }
    haveBld = true;
  }

  // ---------- view ----------
  const sx = x => (x - vx) * k + W / 2, sy = z => (z - vz) * k + H / 2;
  function fit() { // opens on the city centre (the world origin is the Quattro Canti), not on the middle of all the pins, which sits far north towards Mondello
    const top = Math.min(90, H * 0.2);   // the top bar covers the upper edge
    k = clamp(Math.min(W, H - top) / OPEN_SPAN, kMin, K_MAX);
    vx = 0; vz = -top / 2 / k;
  }
  function limits() {
    const b = (M && M.bbox) || [-11000, -12600, 8200, 7800];
    kMin = Math.min(W / (b[2] - b[0]), H / (b[3] - b[1])) * 0.9;
    return b;
  }
  function clampView() {
    const b = limits(); k = clamp(k, kMin, K_MAX);
    vx = clamp(vx, b[0], b[2]); vz = clamp(vz, b[1], b[3]);
  }
  function zoomAt(f, px, py) { // keep the world point under (px, py) fixed
    const wx = vx + (px - W / 2) / k, wz = vz + (py - H / 2) / k;
    k = clamp(k * f, kMin, K_MAX); vx = wx - (px - W / 2) / k; vz = wz - (py - H / 2) / k;
    clampView(); mark();
  }
  let toolsLeft = 0, toolsBottom = 0;
  function resize() {
    if (!host.offsetWidth) return;   // (W and H are in the menu's own pixels, the virtual screen of src/core/viewport.js: pointer offsets and the popups are in them; the canvas has the real pixels)
    dpr = Math.min(devicePixelRatio || 1, 2) * vp.z; W = host.offsetWidth; H = host.offsetHeight;
    toolsLeft = bar.offsetLeft; toolsBottom = bar.offsetTop + bar.offsetHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); limits();
    if (sel) measurePop();
    mark();
  }

  // ---------- drawing ----------
  const labels = new Float32Array(4 * 64); let nLab = 0;
  function labelFree(x, y, w, h) { // x, y: centre; true when it overlaps nothing placed so far (and claims the spot)
    for (let i = 0; i < nLab; i++) { const o = i * 4; if (Math.abs(x - labels[o]) < (w + labels[o + 2]) / 2 && Math.abs(y - labels[o + 1]) < (h + labels[o + 3]) / 2) return false; }
    if (nLab < 64) { const o = nLab++ * 4; labels[o] = x; labels[o + 1] = y; labels[o + 2] = w; labels[o + 3] = h; }
    return true;
  }
  function text(str, x, y, size, weight = 700, fill = C.label) {
    g.font = `${weight} ${size}px 'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif`;
    const w = g.measureText(str).width;
    if (!labelFree(x, y, w + 4, size + 2)) return false;
    g.lineWidth = 3.5; g.strokeStyle = C.halo; g.strokeText(str, x, y); g.fillStyle = fill; g.fillText(str, x, y);
    return true;
  }
  function visible(c, pad) {
    return c.x0 <= vx + W / (2*k) + pad && c.x1 >= vx - W / (2*k) - pad &&
      c.z0 <= vz + H / (2*k) + pad && c.z1 >= vz - H / (2*k) - pad;
  }
  function visibleCells(map, fn, margin) {
    const x0 = vx - W / 2 / k - margin, x1 = vx + W / 2 / k + margin, z0 = vz - H / 2 / k - margin, z1 = vz + H / 2 / k + margin;
    const pad = g.lineWidth / 2 + 1 / k;
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) { const c = map.get(ckey(cx, cz)); if (c && visible(c, pad)) fn(c); }
  }


  // the way to the player's own pin (gold, src/guide/map-pin.js), or the way to the chosen place before it is taken; in world space, the width in screen pixels
  function drawPinRoute() {
    if (!inGame()) return;
    const r = pin.route, car = getCar();
    if (preview ? preview.length < 4 : r.length < 2) return;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    if (preview) {
      g.moveTo(preview[0],preview[1]);
      for (let i = 2; i < preview.length; i += 2) g.lineTo(preview[i],preview[i+1]);
    } else {
      g.moveTo(car.x,car.z);
      if (r.i0 > 0) g.lineTo(r.px,r.pz);
      for (let i = r.i0 || 0; i < r.length; i++) g.lineTo(r[i][0],r[i][1]);
    }
    g.lineWidth = 8 / k; g.strokeStyle = '#1a0e14'; g.stroke();
    g.lineWidth = 4.5 / k; g.strokeStyle = '#ffc93c'; g.stroke();
    const tail = (preview || r).tail;
    if (tail) {
      const last = preview ? preview.slice(-2) : r[r.length - 1];
      g.save();
      g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(tail.x, tail.z);
      g.setLineDash([6 / k, 8 / k]);
      g.lineWidth = 5 / k; g.strokeStyle = '#1a0e14'; g.stroke();
      g.lineWidth = 3 / k; g.strokeStyle = '#ffc93c'; g.stroke();
      g.restore();
    }
  }
  function drawRoads(tier, cas, fill, wM, minPx) {
    const m = roads[tier]; if (!m) return;
    const w = Math.max(wM, minPx / k);
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = w * 1.0 + 1.6 / k; g.strokeStyle = cas; visibleCells(m, c => g.stroke(pathOf(c, false)), 900);
    g.lineWidth = w; g.strokeStyle = fill; visibleCells(m, c => g.stroke(pathOf(c, false)), 900);
  }
  function draw() {
    dirty = false; if (!W) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = C.sea; g.fillRect(0, 0, W, H);
    nLab = 0;
    // world space
    g.save(); g.setTransform(dpr * k, 0, 0, dpr * k, dpr * (W / 2 - vx * k), dpr * (H / 2 - vz * k));
    if (landPath) {
      g.lineJoin = 'round';
      for (const [px, col] of [[26, 'rgba(185,220,234,.38)'], [15, 'rgba(185,220,234,.55)'], [7, 'rgba(206,232,242,.9)']]) { g.lineWidth = px / k; g.strokeStyle = col; g.stroke(landPath); }
      g.fillStyle = C.land; g.fill(landPath);
      g.save(); g.clip(landPath);
      if (built) { g.globalAlpha = k > 0.2 ? Math.max(0.1, 1 - (k - 0.2) * 2.2) : 1; g.imageSmoothingEnabled = true; g.drawImage(built.c, built.x, built.z, built.w, built.h); g.globalAlpha = 1; }
      for (const [t, col] of [['sand', C.sand], ['farm', C.farm], ['forest', C.forest], ['green', C.green]]) {
        const m = areas[t]; if (!m) continue;
        g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1.2 / k;
        visibleCells(m, c => { const p = pathOf(c, true); g.fill(p); g.stroke(p); }, 700);
      }
      if (areas.water) { g.fillStyle = C.water; visibleCells(areas.water, c => g.fill(pathOf(c, true)), 700); }
      if (terrain) { g.imageSmoothingEnabled = true; g.drawImage(terrain.c, terrain.x, terrain.z, terrain.w, terrain.h); }
      g.restore();
    }
    if (k > .2) {
      centroBuildings();
      g.fillStyle = C.bld;
      for (const c of blocks.values()) if (visible(c, 1/k)) g.fill(c.path);
    }
    if (roads.c && k >= 0.1) drawRoads('c', C.roadC[0], C.roadC[1], 4.5, 1.1);
    if (roads.b && k >= 0.035) drawRoads('b', C.roadB[0], C.roadB[1], 9, 1.5);
    if (roads.a) drawRoads('a', C.roadA[0], C.roadA[1], 14, 2.4);
    drawPinRoute();
    g.restore();
    // screen space: labels, pins
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (k < 0.3 && k > 0.012) {
      const size = clamp(14 + k * 24, 14, 18);
      g.save(); g.globalAlpha = k < 0.02 ? (k - 0.012) / 0.008 : 1;
      for (const q of quarters) { const x = sx(q.x), y = sy(q.z); if (x < -40 || y < -10 || x > W + 40 || y > H + 10) continue; text(q.name.toUpperCase(), x, y, size, 600, '#8a7660'); }
      g.restore();
    }
    drawTags();
    drawPins();
    drawThings();
    drawPinLabels();
    drawPlayers();
    drawCar();
  }
  function buildPins() { // spots first, events over them
    pins.length = 0;
    for (const s of spots) pins.push({ x: s.x, z: s.z, kind: 'spot', ref: s });
    if (showEvents) for (const e of events) pins.push({ x: e.x, z: e.z, kind: 'event', ref: e });
  }
  const pinLabels = [];   // the places' names are written after every icon is down, so no icon covers a name (without the badges the icons overlap)
  function drawPinLabels() { for (const [str, x, y, size] of pinLabels) text(str, x, y, size, 700, '#3a2a30'); }
  function drawPins() {
    pinLabels.length = 0;
    const sz = clamp(0.8 + k * 1.2, 0.8, 1.15);
    const order = sel ? pins.filter(p => p.ref !== sel.ref).concat(pins.filter(p => p.ref === sel.ref)) : pins;   // the selected pin last, so it is on top of a pile
    for (const p of order) {
      const x = sx(p.x), y = sy(p.z); if (x < -40 || y < -50 || x > W + 40 || y > H + 40) continue;
      const on = sel && sel.ref === p.ref;
      if (!on) { g.save(); g.translate(x, y); g.scale(sz, sz); pinShape(g, p, false); g.restore(); }   // the chosen one hops on its own canvas (drawSel)
      if (k >= 0.12 && p.kind === 'spot') pinLabels.push([p.ref.name.replace(/ \(.*/, ''), x, y + 13, 16]);
    }
    const mp = inGame() && pin.get();   // the player's own pin, over the places and the events
    if (mp && !(sel && sel.kind === 'mine')) { const x = sx(mp.x), y = sy(mp.z); if (x > -40 && y > -50 && x < W + 40 && y < H + 40) { g.save(); g.translate(x, y); g.scale(sz, sz); pinShape(g, { kind: 'mine' }, false); g.restore(); } }
    if (sel && sel.kind !== 'mine') { const x = sx(sel.x), y = sy(sel.z); if (!(k >= 0.12 && sel.kind === 'spot')) pinLabels.push([sel.name.replace(/ \(.*/, ''), x, y + 14, 17]); }
  }
  function pinShape(c, p, on) { // a place's pink pin or an event's own icon (src/ui/map-icons.js; a night event gets a dark ring and a moon), its tip at the origin
    if (p.kind === 'mine') { c.shadowColor = 'rgba(20,8,16,.35)'; c.shadowBlur = 4; c.shadowOffsetY = 2; drawIcon(c, 'waypoint', 0, -14, 13); c.shadowColor = 'transparent'; return; }   // the player's own: gold, a flag on it
    if (p.kind === 'spot') {
      c.shadowColor = 'rgba(20,8,16,.35)'; c.shadowBlur = 4; c.shadowOffsetY = 2;
      drawPlacePin(c,on);
    } else drawIcon(c, p.ref.kind, 0, -14, 12, { night: !!p.ref.night, on });
  }
  // The chosen pin: no ring round it, it hops instead (the owner, 5 Dec 2026: "remove the circle and do a nice loop animation for the pin"). Up and down, a little
  // squash as it lands, its shadow shrinking under it while it is up, then a rest; 1.3 s a loop. Still, a touch raised, for players who ask the system for less motion.
  const OW = 80, OH = 92, OX = 40, OY = 70;   // the small canvas, CSS px, and where the pin's tip (or a thing's foot) sits in it
  let ovOn = false;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function drawSel() {
    if (!sel || !shown || cv.style.opacity === '0') { if (ovOn) { ov.style.display = 'none'; ovOn = false; } return false; }
    const x = sx(sel.x), y = sy(sel.z), w = Math.round(OW * dpr), h = Math.round(OH * dpr);
    if (!ovOn) { ov.style.display = ''; ovOn = true; }
    if (ov.width !== w || ov.height !== h) { ov.width = w; ov.height = h; } else { og.setTransform(1, 0, 0, 1, 0, 0); og.clearRect(0, 0, w, h); }
    ov.style.transform = `translate(${(x - OX).toFixed(1)}px, ${(y - OY).toFixed(1)}px)`;
    const still = calm(), ph = still ? 0 : (performance.now() % 1300) / 1300;
    const up = still ? 0.35 : ph < 0.5 ? Math.sin(Math.PI * ph / 0.5) : 0, sq = !still && ph >= 0.5 && ph < 0.72 ? Math.sin(Math.PI * (ph - 0.5) / 0.22) : 0;
    const ease = up * (2 - up);   // a softer top
    og.setTransform(dpr, 0, 0, dpr, 0, 0); og.translate(OX, OY);
    let foot = 0, s = 1;
    if (sel.kind === 'thing') { s = clamp(6.5 + k * 9, 6.5, 10) * 1.3; foot = s; } else s = clamp(0.8 + k * 1.2, 0.8, 1.15) * 1.25;
    og.fillStyle = `rgba(20,8,16,${(0.3 - 0.16 * ease).toFixed(3)})`; og.beginPath(); og.ellipse(0, foot, (sel.kind === 'thing' ? s * 0.7 : 7 * s) * (1 - 0.3 * ease), 2.6 * s ** (sel.kind === 'thing' ? 0 : 1) * (1 - 0.3 * ease), 0, 0, 7); og.fill();
    og.translate(0, foot - (sel.kind === 'thing' ? s * 0.5 : 6.5 * s) * ease); og.scale(1 + 0.1 * sq, 1 - 0.12 * sq);   // squashed from its foot
    if (sel.kind === 'thing') drawIcon(og, sel.icon, 0, -foot, s, { found: sel.found });
    else { og.scale(s, s); pinShape(og, { kind: sel.kind, ref: sel.ref }, true); }
    return !still;
  }
  // ---------- things: the tapes (src/progress/tapes.js) and the stalls, the shrine and the friends' stops of the minimap. Small, at their own spot, over the pins' tips; a tap names them (no start from them) ----------
  const things = [];
  function buildThings() {
    things.length = 0;
    for (const m of (getMarkers && getMarkers()) || []) if (THING.has(m.icon)) things.push({ kind: 'thing', icon: m.icon, x: m.x, z: m.z, name: L[m.icon][li()], sub: '' });
    for (const t of (getTapes && getTapes()) || []) things.push({ kind: 'thing', icon: 'tape', found: t.found, x: t.x, z: t.z, name: t.found ? t.title : '???', sub: L[t.found ? 'tapeGot' : 'tape'][li()] + ' · ' + (t.found ? t.place : t.quartiere) });
    // Draw shops last so the bag wins exact ties in pickThing, too.
    if (showShops) {
      for (const s of SHOPS) {
        let hours = s.night ? (li() ? 'Night' : 'Notte') : s.day ? (li() ? 'Day' : 'Giorno') : '';
        if (s.pub && s.open && s.open[0] < NIGHT_HOURS[0]) {
          const h = s.open[0];
          hours = h === 0 ? '24h' : hhmm(h) + '–' + hhmm(NIGHT_HOURS[1]);
        }
        const sub = s.markup
          ? (li() ? 'All items' : 'Tutti i prodotti') + ' · +'+s.markup+'% · 24h'
          : [hours,...s.items.map(id => GOODS[id].name)].filter(Boolean).join(' · ');
        things.push({kind:'thing', icon:'spisa', mall:s.id.startsWith('mall:') && s.id.endsWith(':0'), x:s.x, z:s.z, name:s.name, sub});
      }
    }
  }
  function drawThings() {
    const r = clamp(6.5 + k * 9, 6.5, 10);
    for (const t of things) {
      if (t.icon === 'school' && k < SCHOOL_K) continue;   // 200 schools: only once the map is close enough to name the places
      const x = sx(t.x), y = sy(t.z); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      if (sel && sel.kind === 'thing' && sel.x === t.x && sel.z === t.z) continue;   // the chosen one hops on its own canvas (drawSel)
      drawIcon(g, t.icon, x, y, r, { found: t.found });
      if (t.mall && k>.055) text(t.name,x,y+r+10,14);
    }
  }
  function pickThing(px, py, thr) {
    let best = null, bd = thr * thr;
    for (const t of things) { if (t.icon === 'school' && k < SCHOOL_K) continue; const d = (sx(t.x) - px) ** 2 + (sy(t.z) - py) ** 2; if (d <= bd) { bd = d; best = t; } }
    return best;
  }
  // ---------- the wall tags (src/progress/suca.js): every SUCA and every 800A of the city, each word with its own switch; a tiny dot, grey once collected ----------
  let TAGS = null;   // [{ id, x, z, w }]: w 0 SUCA, 1 800A (the one rare tag shows the word it was baked with, so the map gives nothing away)
  const tagList = () => TAGS || (TAGS = Object.values(SUCA_TAGS).flatMap(a => a.map(t => ({ id: t[0], x: t[1], z: t[2], w: t[5] ? 1 : 0 }))));
  const tagFound = t => !!(getTagFound && getTagFound(t.id));
  function tagCounts() { let n = 0, f = 0; for (const t of tagList()) { n++; if (tagFound(t)) f++; } return [f, n]; }
  function setTags(v) {
    showTags = v === undefined ? !showTags : v;
    try { localStorage.setItem(TAG_KEY, JSON.stringify([+showTags, +showTags])); } catch (err) { /* private mode */ }
    if (!showTags && sel && sel.tag) closePop();
    paintLayers(); mark();
  }
  function drawTags() {
    if (!showTags) return;
    const r = clamp(1.5 + k * 2, 1.7, 2.6), list = tagList();   // tiny at every scale, never in the way (the owner, 9 Dec 2026: "extremely small and not intrusive")
    g.lineWidth = 0.8; g.strokeStyle = 'rgba(11,7,9,.55)';
    for (const pass of [1, 0]) for (const t of list) {   // the collected ones first, under the ones still to find
      if (+tagFound(t) !== pass) continue;
      const x = sx(t.x), y = sy(t.z); if (x < -6 || y < -6 || x > W + 6 || y > H + 6) continue;
      if (sel && sel.tag === t) continue;   // the chosen one hops on its own canvas (drawSel)
      g.globalAlpha = pass ? 0.45 : 1; g.fillStyle = pass ? '#9d9499' : ICON_COLOR[t.w ? 'tag8' : 'tagS'];
      g.beginPath(); g.arc(x, y, pass ? r * 0.8 : r, 0, 7); g.fill(); g.stroke();
    }
    g.globalAlpha = 1;
  }
  function pickTag(px, py, thr) {   // close up only: from afar the dots would take the taps meant for the places
    if (k < TAG_K || !showTags) return null;
    let best = null, bd = thr * thr;
    for (const t of tagList()) { const d = (sx(t.x) - px) ** 2 + (sy(t.z) - py) ** 2; if (d <= bd) { bd = d; best = t; } }
    if (!best) return null;
    const found = tagFound(best), q = quarterAt(best.x, best.z);
    return { kind: 'thing', icon: best.w ? 'tag8' : 'tagS', tag: best, found, x: best.x, z: best.z, name: best.w ? '800A' : 'SUCA', sub: L[found ? 'tagGot' : 'tagNew'][li()] + (q ? ' · ' + q : '') };
  }

  // Other players, everybody online (src/online/online.js asks the relay for the roster while this map is open): the ones we hold at their exact place, the others at their 50 m square. Without a roster answer, only the ones we hold. A cyan ring like the minimap's, the name beside it (canvas text only: the names come from strangers).
  // Poll the roster at the same cadence even while it is empty. Keep a
  // snapshot of the visible rings so a stationary lobby doesn't repaint
  // the city and the last ring disappears when its player disconnects.
  let roster = [];
  const drawnPlayers = [];
  function pollPlayers() {
    if (!shown || !getPlayers) return;
    roster = getPlayers() || [];
    let i = 0;
    for (const p of roster) {
      const x = sx(p.x), y = sy(p.z);
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      if (drawnPlayers[i++] !== p.x || drawnPlayers[i++] !== p.z || drawnPlayers[i++] !== p.name) { mark(); return; }
    }
    if (i !== drawnPlayers.length) mark();
  }
  function drawPlayers() {
    drawnPlayers.length = 0;
    const c = getCar && getCar();
    for (const p of roster) {
      const x = sx(p.x), y = sy(p.z); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      drawnPlayers.push(p.x,p.z,p.name);
      const d = c ? Math.hypot(p.x - c.x, p.z - c.z) : 1e9, rr = 6 + 3.5 * clamp((500 - d) / 460, 0, 1);
      g.beginPath(); g.arc(x, y, rr, 0, 7);
      g.lineWidth = rr * .9 + 1; g.strokeStyle = '#0b0709'; g.stroke();
      g.lineWidth = rr * .5 + 1; g.strokeStyle = '#00e1ff'; g.stroke();
      g.textAlign = x > W - 120 ? 'right' : 'left'; text(String(p.name || '').slice(0, 16), x + (x > W - 120 ? -14 : 14), y, 16, 700, '#04566b'); g.textAlign = 'center';
    }
  }
  function drawCar() { // where the lapa is now (when the picker is opened from the side menu)
    const c = getCar && getCar(); if (!c) return;
    const x = sx(c.x), y = sy(c.z); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) return;
    g.save(); g.translate(x, y); g.rotate(-c.th + Math.PI);
    g.fillStyle = '#c41e2a'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
    text(L.you[li()], x, y + 22, 15, 700, '#8a1020');
  }

  // ---------- ready: coast, hillshade, roads and areas, the centro's footprints all built ----------
  const isReady = () => !!M && !terrainJob && !!data && (haveBld || !D || !D.buildings);
  // whenReady(maxMs): builds what is missing with a bigger budget per frame (the screen is covered by the checkerboard meanwhile) and resolves when the map can open whole, or after maxMs
  function whenReady(maxMs = 4000) {
    const t0 = performance.now();
    return new Promise(res => {
      const step = () => {
        if (!M) prepManifest();
        if (M && !data) load();
        if (terrainJob && terrainJob(24)) terrainJob = null;
        if (data && !haveBld) centroBuildings();
        if (isReady() || performance.now() - t0 > maxMs) { dirty = true; res(isReady()); return; }
        requestAnimationFrame(step);
      };
      step();
    });
  }
  // ---------- frame loop (only while something changed) ----------
  function mark() { dirty = true; schedule(); }
  function schedule() { if (!raf && shown) raf = requestAnimationFrame(frame); }
  function frame() {
    raf = 0; if (!shown) return;
    if (!M) prepManifest();
    if (terrainJob && terrainJob(5)) { terrainJob = null; dirty = true; }
    if (M && !data) load();
    if (data && !haveBld) centroBuildings();
    if (dirty) draw();
    if (cv.style.opacity === '0' && isReady()) cv.style.opacity = '';   // the first frame with everything drawn
    placePop();
    if (drawSel()) schedule();   // the chosen pin keeps hopping while it is chosen
    if (terrainJob || !M || !data || !isReady()) schedule();
  }

  // ---------- popup ----------
  function placePop() {
    if (!sel || pop.hidden) return;
    const x = sx(sel.x), y = sy(sel.z), up = sel.kind === 'thing' ? 20 : sel.kind === 'event' ? 40 : sel.kind === 'mine' ? 42 : 38;
    const px = clamp(x, popW / 2 + 8, W - popW / 2 - 8);
    const clearance = px + popW / 2 > toolsLeft ? toolsBottom + 8 : 8;
    const top = y - up - popH - 8 < clearance;
    const py = top ? Math.max(clearance, y + 12) : y - up - 8;
    pop.style.transform = `translate(${Math.round(px - popW / 2)}px, ${Math.round(clamp(top ? py : py - popH, 4, H - popH - 4))}px)`;
    pop.style.setProperty('--tx', clamp(x - (px - popW / 2), 16, popW - 16) + 'px');
    pop.classList.toggle('below', top);
  }
  function measurePop() {
    popW = pop.offsetWidth; popH = pop.offsetHeight;
    pop.classList.toggle('tall', popH >= H - 8);
  }
  function openPop(item, focus) {
    sel = item; fillPop(); pop.hidden = false;
    measurePop(); pop.scrollTop = 0; placePop(); mark();
    if (focus) { const b = [...pop.querySelectorAll('.pd-btn')].find(b => !b.hidden); if (b) b.focus({ preventScroll: true }); }   // the first one shown, in the order fillPop put them
  }
  function closePop() { if (!sel) return false; sel = null; preview = null; pop.hidden = true; mark(); return true; }
  const fmtKm = m => m >= 950 ? (m / 1000).toFixed(1).replace('.', li() ? '.' : ',') + ' km' : Math.max(10, Math.round(m / 10) * 10) + ' m';
  function fillPop() {
    if (!sel) return;
    const game = inGame(), mine = sel.kind === 'mine';
    // in a game: the jump first (Pàitti ri ccà, the pink button: the owner, 8 Dec 2026, "paitti ri ccà should be the main option"), the way there under it in the quieter dark one;
    // the player's own pin: the way there first and Lassa u puntu (no jump: the owner, 6 Dec 2026); on the start screen the jump alone
    preview = game ? pin.preview(sel.x, sel.z) : null;
    let len = 0; if (preview) for (let i = 2; i < preview.length; i += 2) len += Math.hypot(preview[i] - preview[i - 2], preview[i + 1] - preview[i - 1]);
    if (preview?.tail) len += Math.hypot(preview.at(-2) - preview.tail.x, preview.at(-1) - preview.tail.z);
    const car = game && getCar(), far = preview ? len : car ? Math.hypot(sel.x - car.x, sel.z - car.z) : 0;
    popT.textContent = sel.name;
    popS.textContent = [mine ? L.mine[li()] : sel.sub, far ? fmtKm(far).replace(' ', '\u00a0') : ''].filter(Boolean).join(' · ');
    popNav.classList.toggle('browse', sel.kind === 'event' || sel.kind === 'spot' || sel.icon === 'spisa');
    for (const b of popNav.querySelectorAll('[data-step]')) {
      b.setAttribute('aria-label', (+b.dataset.step < 0 ? ['Posto precedente','Previous place'] : ['Posto successivo','Next place'])[li()]);
    }
    popB1.hidden = !game;
    popB1.querySelector('.pd-l1').textContent = L.drive[li()];
    popB2.hidden = sel.kind === 'thing';
    popB2.dataset.do = mine ? 'mapunpin' : 'mapgo';
    popB2.querySelector('.pd-l1').textContent = mine ? L.unpin[li()] : L.here[li()];   // the same words on every pin, an event's too (the owner, 2 Dec 2026); for an event the game still asks on arrival (src/ui/ui.js). One language: the one shown
    popB2.querySelector('.pd-mp-ic').innerHTML = mine ? IC.unpin : IC.go;
    // the first choice is the pink button (class drive) and stands on top; the second is the plain dark one under it
    const jumpFirst = !mine && sel.kind !== 'thing';
    popB2.classList.toggle('drive', jumpFirst);
    popB1.classList.toggle('drive', !jumpFirst);
    if (jumpFirst) popB1.before(popB2); else popB2.before(popB1);
  }
  function quarterAt(x, z) { let q = null, bd = 1.5e6; for (const c of quarters) { const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < bd) { bd = d; q = c; } } return q ? q.name : ''; }   // within about 1.2 km
  function mineItem() { const p = pin && pin.get(); return p && { kind: 'mine', ref: 'mine', x: p.x, z: p.z, name: p.name || L.mine[li()], sub: '' }; }
  function pickMine(px, py, thr) { const p = pin && inGame() && pin.get(); return p && (sx(p.x) - px) ** 2 + (sy(p.z) - 14 - py) ** 2 <= thr * thr ? mineItem() : null; }
  function dropPin(px, py) {   // an empty spot tapped in a game: the player's own pin goes there (no way yet: Pòrtami ddà in its popup)
    if (!inGame()) return false;
    const x = vx + (px - W / 2) / k, z = vz + (py - H / 2) / k;
    pin.set(x, z, quarterAt(x, z)); openPop(mineItem(), false); return true;
  }
  function pick(px, py, thr) { // the pin nearest to the point (its head, 12 px above its tip)
    let best = null, bd = thr * thr;
    for (const p of pins) {
      const d = (sx(p.x) - px) ** 2 + (sy(p.z) - (p.kind === 'event' ? 14 : 12) - py) ** 2;
      if (d <= bd) { bd = d; best = p; }
    }
    return best;
  }
  function itemOf(p) {
    if (p.kind === 'spot') return { kind: 'spot', ref: p.ref, x: p.x, z: p.z, name: p.ref.name, sub: p.ref.q || '' };
    const e = p.ref, kn = L[e.kind] ? L[e.kind][li()] : '';
    return { kind: 'event', ref: e, x: p.x, z: p.z, name: e.title || e.name || kn, sub: kn + (e.title && e.name ? ' · ' + e.name : '') + (e.night ? ' · ' + L.night[li()] : '') };
  }

  // ---------- input ----------
  const ptrs = new Map(); let tap = null, pinch = 0;
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); ptrKind = e.pointerType || 'mouse';
    tap = ptrs.size === 1 ? { x: e.offsetX, y: e.offsetY, t: performance.now(), moved: false } : null;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.offsetX - p.x, dy = e.offsetY - p.y;
    if (ptrs.size === 1) {
      if (tap && !tap.moved && Math.hypot(e.offsetX - tap.x, e.offsetY - tap.y) > 6) tap.moved = true;
      if (!tap || tap.moved) { vx -= dx / k; vz -= dy / k; clampView(); mark(); }
      p.x = e.offsetX; p.y = e.offsetY;
    } else if (ptrs.size === 2) {
      p.x = e.offsetX; p.y = e.offsetY;
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (pinch > 0 && d > 0) zoomAt(d / pinch, mx, my);
      pinch = d; vx -= dx / 2 / k; vz -= dy / 2 / k; clampView(); mark();
    }
  });
  const up = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId); pinch = 0;
    if (tap && !tap.moved && e.type === 'pointerup' && performance.now() - tap.t < 700) {
      const hit = pick(tap.x, tap.y, ptrKind === 'mouse' ? 18 : 26);
      const thing = pickThing(tap.x, tap.y, ptrKind === 'mouse' ? 9 : 14) || pickTag(tap.x, tap.y, ptrKind === 'mouse' ? 12 : 16);   // a tap right on a tape or a stall is for it, even under a pin's badge; anywhere else near a pin is for the pin
      const mine = pickMine(tap.x, tap.y, ptrKind === 'mouse' ? 16 : 24);
      if (mine) openPop(mine, false); else if (thing) openPop({ ...thing }, false); else if (hit) openPop(itemOf(hit), false); else if (!closePop()) dropPin(tap.x, tap.y);   // an empty spot: the first tap closes an open popup, the next drops the pin
      if (!legEl.hidden) toggleLegend(false);
    }
    tap = null;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.offsetX, e.offsetY); }, { passive: false });
  cv.addEventListener('dblclick', e => zoomAt(2, e.offsetX, e.offsetY));
  lgBtn.addEventListener('click', () => toggleLegend());
  bar.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-map]'); if (!b) return;
    if (b.dataset.map === 'zin') zoomAt(1.6, W / 2, H / 2);
    else if (b.dataset.map === 'zout') zoomAt(1 / 1.6, W / 2, H / 2);

  });
  // the legend: every icon of the two maps with its name, drawn by the same code as the map
  // the legend is the one place to show or hide a layer of the map: a row with a switch for the events and one for the wall tags (SUCA and 800A together)
  function toggleShops(on) {
    showShops = on;
    try { localStorage.setItem(SHOP_KEY, on ? '1' : '0'); } catch (e) { /* private mode */ }
    if (!on && sel?.icon === 'spisa') closePop();
    buildThings(); paintLayers(); mark();
  }
  const LAYERS = [
    { id:'spisa', get on() { return showShops; }, set: toggleShops, has: () => SHOPS.length>0,
      label: () => li() ? 'Shops' : 'Putìi', sub: () => String(SHOPS.length) },
    { id: 'events', get on() { return showEvents; }, set: v => toggleEvents(v), has: () => !!events.length, label: () => L.events[li()], sub: () => '' },
    { id: 'tags', get on() { return showTags; }, set: v => setTags(v), has: () => true, label: () => L.tags[li()], sub: () => tagCounts().join('/') },
  ];
  function layerIcon(c, id) {   // the same dots as on the map
    const q = c.getContext('2d'), d = c.width / 26; q.scale(d, d);
    const dot = (x, col) => { q.beginPath(); q.arc(x, 13, 5.5, 0, 7); q.fillStyle = col; q.fill(); q.lineWidth = 1.5; q.strokeStyle = '#0b0709'; q.stroke(); };
    if (id === 'spisa') return drawIcon(q, 'spisa', 13, 13, 10);
    if (id === 'events') dot(13, '#ffc83d'); else { dot(7.5, ICON_COLOR.tagS); dot(18.5, ICON_COLOR.tag8); }
  }
  function paintLayers() {
    for (const row of legEl.querySelectorAll('[data-layer]')) {
      const l = LAYERS.find(x => x.id === row.dataset.layer); row.setAttribute('aria-pressed', String(l.on)); const s = row.querySelector('small'); if (s) s.textContent = l.sub();
    }
  }
  function fillLegend() {
    legEl.textContent = '';
    for (const l of LAYERS) {
      if (!l.has()) continue;
      const row = document.createElement('button'), c = document.createElement('canvas'), t = document.createElement('span'), sm = document.createElement('small'), sw = document.createElement('i'), d = Math.min(3, window.devicePixelRatio || 1);
      row.type = 'button'; row.className = 'pd-mp-lr'; row.dataset.layer = l.id; row.dataset.nav = '';
      c.style.pointerEvents='none';   // the controller clicks the switch, not the map under its icon
      c.width = c.height = 26 * d; layerIcon(c, l.id); t.textContent = l.label(); sw.className = 'pd-mp-sw'; sw.setAttribute('aria-hidden', 'true');
      row.append(c, t, sm, sw); legEl.append(row);
    }
    paintLayers();
    for (const kd of LEGEND) {
      const row = document.createElement('div'), c = document.createElement('canvas'), q = c.getContext('2d'), d = Math.min(3, window.devicePixelRatio || 1);
      c.width = c.height = 26 * d; q.scale(d, d);
      if (kd === 'spot') { q.translate(13, 24); q.scale(0.78, 0.78); drawPlacePin(q); }
      else drawIcon(q, kd === 'tapeGot' ? 'tape' : kd, 13, 13, kd === 'tape' || kd === 'tapeGot' ? 10 : 9.5, { found: kd === 'tapeGot' });
      const t = document.createElement('span'); t.textContent = L[kd][li()]; row.append(c, t); legEl.append(row);
    }
  }
  // a switch acts on the press, never on the lift (a keyboard's Enter or Space comes as a click with no pointer: detail 0)
  const flip = row => { const l = LAYERS.find(x => x.id === row.dataset.layer); if (l) l.set(!l.on); };
  legEl.addEventListener('pointerdown', e => { const r = e.target.closest && e.target.closest('[data-layer]'); if (!r) return; e.preventDefault(); flip(r); });
  legEl.addEventListener('click', e => { const r = e.target.closest && e.target.closest('[data-layer]'); if (!r) return; e.stopPropagation(); if (!e.detail) flip(r); });
  function toggleLegend(v) {
    const on = v === undefined ? legEl.hidden : v; if (on) fillLegend();
    legEl.hidden = !on; lgBtn.setAttribute('aria-pressed', String(on));
  }
  function toggleEvents(v) {
    showEvents = v === undefined ? !showEvents : v;
    try { localStorage.setItem(EV_KEY, showEvents ? '1' : '0'); } catch (e) { /* private mode */ }
    if (!showEvents && sel && sel.kind === 'event') closePop();
    paintLayers(); buildPins(); mark();
  }
  function saveView() { try { localStorage.setItem(VIEW_KEY, JSON.stringify({ vx: Math.round(vx), vz: Math.round(vz), k: +k.toFixed(5) })); } catch (e) { /* private mode */ } }
  function restoreView() {   // false the first time (or with a broken value): the map then opens on the city centre (fit)
    try { const v = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null'); if (!v || ![v.vx, v.vz, v.k].every(Number.isFinite) || v.k <= 0) return false; vx = v.vx; vz = v.vz; k = v.k; return true; } catch (e) { return false; }
  }
  addEventListener('pagehide', () => { if (shown && W) saveView(); });   // a reload with the map open keeps its view too
  function cycle(dir) { // Tab through start points, visible events and shops.
    const shops = things.filter(t => t.icon === 'spisa');
    const count = pins.length + shops.length;
    if (!count) return;
    let i = sel ? pins.findIndex(p => p.ref === sel.ref) : -1;
    if (sel?.icon === 'spisa') i = pins.length + shops.findIndex(t => t.x === sel.x && t.z === sel.z);
    if (i < 0) i = dir > 0 ? -1 : 0;
    i = (i + dir + count) % count;
    const shop = i >= pins.length;
    const next = shop ? shops[i - pins.length] : itemOf(pins[i]);
    vx = next.x; vz = next.z; k = Math.max(k, shop ? .36 : .08); clampView();
    openPop(next, true);
  }
  function pan(dx, dz) { vx += dx / k; vz += dz / k; clampView(); mark(); }

  // The gamepad drives the map like a mouse (src/ui/gamepad.js): the left stick pans, the triggers zoom around the pointer, A clicks where the pointer is
  addEventListener('pd-map-drive', e => {
    if (!cv.offsetParent) return;
    const d = e.detail, r = cv.getBoundingClientRect(), px = (d.x - r.left) / vp.z, py = (d.y - r.top) / vp.z;
    if (d.dx || d.dy) pan(d.dx, d.dy);
    if (d.zoom && d.zoom !== 1) zoomAt(d.zoom, px, py);
    if (d.click) { const mine = pickMine(px, py, 16), hit = pick(px, py, 18), thing = pickThing(px, py, 14); if (mine) openPop(mine, false); else if (thing) openPop({...thing}, false); else if (hit) openPop(itemOf(hit), false); else if (!closePop()) dropPin(px, py); }
  });
  function setHint() { hint.textContent = (document.documentElement.classList.contains('pd-gp') ? L.hintPad : L.hint)[li()]; }   // the pad's buttons while a pad is in use (src/ui/gamepad.js)
  addEventListener('pd-padmode', setHint);
  function applyLang() {
    lgBtn.querySelector('span').textContent = L.legend[li()];
    for (const e of host.querySelectorAll('[data-t]')) {
      const key = e.dataset.t, i = li();
      if (e.dataset.a) e.setAttribute('aria-label', L[key][i]);
      else e.textContent = L[key][i];
    }
    setHint();
    buildThings(); if (!legEl.hidden) fillLegend();

    if (sel && sel.kind === 'mine') { sel = mineItem(); fillPop(); } else if (sel && sel.tag) { sel = { ...sel, sub: L[sel.found ? 'tagGot' : 'tagNew'][li()] + (quarterAt(sel.x, sel.z) ? ' · ' + quarterAt(sel.x, sel.z) : '') }; fillPop(); } else if (sel && sel.kind !== 'thing') { sel = itemOf({ kind: sel.kind, ref: sel.ref, x: sel.x, z: sel.z }); fillPop(); }
    mark();
  }

  // Keep the full map's sources and switches here. Only visit the city lists
  // when crossing a block or refreshing moving events and collection state.
  const local = [];
  let next = 0, bx, bz, layers;
  function nearby(x,z) {
    const mask = +showEvents | (+showTags << 1) | (+showShops << 2);
    const now = performance.now();
    if (mask === layers && now < next && Math.abs(x-bx)<64 && Math.abs(z-bz)<64) return local;
    next = now + 500; bx=x; bz=z; layers=mask;
    local.length=0;
    const close = p => Math.abs(p.x-x)<512 && Math.abs(p.z-z)<512;
    if (showTags) for (const t of tagList()) if (close(t))
      local.push({x:t.x,z:t.z,icon:t.w?'tag8':'tagS',found:tagFound(t)});
    for (const p of spots) if (close(p)) local.push({x:p.x,z:p.z,icon:'spot'});
    if (showEvents) for (const e of getEvents?.() || []) if (close(e))
      local.push({x:e.x,z:e.z,icon:e.kind,night:!!e.night});
    for (const t of getTapes?.() || []) if (close(t)) local.push({x:t.x,z:t.z,icon:'tape',found:t.found});
    for (const p of getArrotini?.() || []) if (p.on && close(p)) local.push({ref:p,icon:'arrotino'});
    if (showShops) {
      for (const p of SHOPS) if (close(p)) local.push({x:p.x,z:p.z,icon:'spisa'});
      for (const p of getMobile?.() || []) if (close(p)) local.push({ref:p,icon:'lapino'});
    }
    return local;
  }
  return {
    nearby,
    show() {
      shown = true; closePop(); cv.style.opacity = '0';   // (again: the canvas was emptied by hide(); the next whole frame shows it)
      clearInterval(playersT);
      roster = getPlayers?.() || [];
      playersT = setInterval(pollPlayers, 700);
      events = (getEvents && getEvents()) || []; buildPins(); buildThings();
      prepManifest(); applyLang(); load();
      // the screen may still be hidden or mid-transition when this runs: fit and centre only once the map has a real size
      let tries = 0;
      const place = () => { W = 0; resize(); if (!W && shown && tries++ < 60) { requestAnimationFrame(place); return; } limits(); if (!restoreView()) fit(); clampView(); mark(); };
      place();
    },
    hide() { if (shown && W) saveView(); shown = false; clearInterval(playersT); roster = []; drawnPlayers.length = 0; closePop(); toggleLegend(false); if (raf) { cancelAnimationFrame(raf); raf = 0; } cv.width = cv.height = 1; ov.style.display = 'none'; ovOn = false; },   // a full-screen canvas is 15 MB at pixel ratio 2: show() sizes it again
    resize,
    applyLang,
    bar, legend: lgBtn,
    isOpenPop: () => !!sel,
    closePop,
    key(code, shift) {
      const step = 60;
      switch (code) {
        case 'ArrowLeft': case 'KeyA': pan(-step, 0); return true;
        case 'ArrowRight': case 'KeyD': pan(step, 0); return true;
        case 'ArrowUp': case 'KeyW': pan(0, -step); return true;
        case 'ArrowDown': case 'KeyS': pan(0, step); return true;
        case 'Equal': case 'NumpadAdd': case 'Plus': zoomAt(1.4, W / 2, H / 2); return true;
        case 'Minus': case 'NumpadSubtract': zoomAt(1 / 1.4, W / 2, H / 2); return true;
        case 'Tab': cycle(shift ? -1 : 1); return true;
        case 'KeyE': toggleEvents(); return true;
        case 'KeyP': if (dropPin(W / 2, H / 2)) return true; break;   // the player's own pin at the middle of the map
      }
      return false;
    },
    whenReady,
    startSelected() { if (sel && sel.kind !== 'thing' && sel.kind !== 'mine' && onStart) onStart(sel.x, sel.z, sel); },
    driveSelected() { if (!sel || !inGame()) return; const it = sel; closePop(); if (it.kind === 'mine') pin.drive(); else pin.go(it.x, it.z, it.name, it.icon === 'spisa'); onDrive && onDrive(it.x, it.z, it); },   // Pòrtami ddà
    unpinSelected() { if (sel && sel.kind === 'mine') { closePop(); pin.clear(); mark(); } },
    get shopsVisible() { return showShops; },
    // test hook (?mapdebug): view state and the screen position of every pin
    debug: () => ({ W, H, k, vx, vz, terrain: !terrainJob && !!terrain, data: !!data, pins: pins.map(p => ({ n: p.ref.name || p.ref.kind, kind: p.kind, x: Math.round(sx(p.x)), y: Math.round(sy(p.z)) })), setView(x, z, kk) { vx = x; vz = z; k = kk; clampView(); mark(); } }),
  };
}
