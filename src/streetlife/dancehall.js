import { HOUR_MS } from '../core/world-hour.js';
import { stageFloor, STAGE_D, STAGE_W, STAGE_DEEP, STAGE_H, RAMP_F, RAMP_W, RAMP_L, DJ_GAP } from './stage-floor.js';
// The Shakalab dancehall of Piazza Magione: every night (NIGHT_HOURS of src/core/night-hours.js, 19:00 to 04:00, window event 'pd-time' {hour}) the Palermo reggae and dancehall crew Shakalab play on a stage on the big lawn of the
// piazza, east of the church of the Magione, between the garden's paths: a sound system of stacked speaker boxes, a truss with their banner and a string of bulbs, a DJ at the decks, the four
// singers on the stage (Jahmento, Br1, Davide Lorrè and Marcolizzo, left to right as on their real stage, as the crew asked: the cast entries shaka_* of assets/peds/sprites.js) and a crowd in front of it dancing to the beat.
// At night the set prepares at PREP_R and appears at SPAWN_R; all of it goes again when the camera is far or the night is over. ?dancehall=on keeps it on at any hour,
// ?dancehall=off takes it out, ?dancehall=x,z,deg puts it somewhere else (the middle of the crowd and the bearing from it to the stage, degrees from +z towards +x): it can be moved to
// another piazza by changing SPOT below.
// The song: the crew's own track, when they send it, goes in assets/music (SONG below, with its BPM); until then the dance keeps time with a steady dancehall beat and nothing plays. When it
// plays it is heard as the folk song of Piazza Bellini is (src/streetlife/dancers.js): full within NEAR metres, nothing beyond FAR, through the music volume, the car radio handed over while it is heard.
// The crowd and the crew are the dance's scripted people of src/streetlife/pedestrians.js (spawnDancer / dance): nobody is knocked over, the lapa meets them like a bollard; the stage, the speakers and
// the truss are solids of the same kind (setSolids, key 'dancehall').
import { venueMap } from '../render/venue-map.js';
import { releaseCanvas } from '../render/texture-engine.js';
import * as THREE from 'three';
import { stageRig } from './stage-rig.js';
import { musicUrl, musicCross } from '../audio/music-url.js';
import { getRadio } from '../audio/radio.js';
import { inNightHours, NIGHT_HOURS } from '../core/night-hours.js';
import { DANCE_CAST } from '../../assets/peds/sprites.js';

export const DANCEHALL = { api: null };   // the sound system mission (src/jobs/job-sound.js) reaches the dancehall through this, once it exists

const SPOT = [776, 156, 216];      // the middle of the crowd on the lawn of Piazza Magione (x, z) and the bearing to the stage (degrees from +z towards +x): in the big walled bed east of the church, the stage at its north-west end facing down the length of it
const SONG = 'shakalab-reggaeby.m4a', SONG_TITLE = 'Reggaeby', SONG_BY = 'Shakalab feat. Sud Sound System', BPM = 89.1, BEAT0 = 0.6;   // the track the crew chose (6 Dec 2026); BPM and the first beat (seconds into the file) measured on the encoded file, steady over the whole song. Until the file is in the bucket it fails once and the dance keeps its silent beat   // the crew's track (a file of assets/music) and its tempo, when it comes; BPM also paces the silent dance
const PREP_R = 210, DISCARD_R = 250, SPAWN_R = 130, DROP_R = 170, NEAR = 12, FAR = 140, HEAR = 50;
const CREW = ['shaka_marcolizzo', 'shaka_lorre', 'shaka_br1', 'shaka_jahmento'];   // their real live frontline (the crew, 6 Dec 2026): as the crowd sees it, Jahmento, Br1, Lorrè, Marcolizzo from left to right (the first here stands at r < 0, which is the crowd's right)
const CROWD_EXTRA = ['nightboy', 'nightgirl', 'nightboy2', 'nightgirl2', 'nightgirl3', 'ragazzo', 'ragazzo2', 'teen', 'teen2', 'skinny', 'tuta', 'glam1', 'glam2', 'glam3', 'hooded', 'metal_vest', 'metal_f',
  'shopper', 'borsa', 'signora', 'signora2', 'nonno', 'coppola2', 'suit', 'tifoso', 'tifosa', 'amico1_giacca', 'amico2_giacca', 'amico1_tuta', 'amico2_tuta', 'cameriere'];   // the young of the night and everybody else of Palermo, besides the dancers of the cast
const CROWD_MAX = 320, GAP = 0.74, HALF_MAX = 12.8;   // the crowd: at most CROWD_MAX people, never nearer each other than GAP metres, never wider than HALF_MAX either side (the walls of the lawn's bed)
const CALLS = ['Shakalab!', 'Rewind!', 'Big up Palermo!', 'Forward!', 'Bomba!', 'Unn’è a lapa?'], CREW_CALLS = ['Palermu, manu all’aria!', 'Magione, chi siti stanchi?', 'Shakalab sound!', 'Cu balla, campa!'];
// The night starts unplugged: DJ Yanez forgot the sound system (the mission of src/jobs/job-sound.js brings it). Until it comes the stage has no speakers, the crowd stands about chanting for it
// and thins out as the mission's clock runs; if nobody brings it by BACKUP_H a borrowed rig plugs in (weaker). Knocks on the way cost QUALITY: muffled, crackling, cutting out, fewer jumping.
const BACKUP_H = 23, BACKUP_Q = 0.6, BACKUP_KEEP = 0.8;
const CALLS_WAIT = ['Casse! Casse!', 'Unn’è u sound?', 'Ma quannu accumincia?', 'Iu mi nni vaju…', 'Arriva sta lapa o no?', 'Musica! Musica!'];
const CREW_WAIT = ['Aspittati, u sound sta arrivannu!', 'Na lapa nni sta purtannu i casse!', 'Un vi nni iti, Magione!', 'Cincu minuti e si parti!'];
const CREW_BIGUP = ['Big up a lapa!', 'Arrivaru i casse: si parti!', 'Rispettu ô lapista!'];
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rand = (a, b) => a + Math.random() * (b - a);

// ---- the pictures painted in code: the speakers' grilles, the banner
function canvasTex(w, h, paint) {
  return venueMap(w, h, paint, 4);
}
function speakerTex(kind) {   // kind 0: two 15" woofers; 1: a horn over a woofer; 2: the top box, red gold green stripes and a horn
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#16151a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a3640'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6);
    const cone = (x, y, r) => { g.save(); g.translate(x, 0); g.scale(kind ? .69 : .84, 1); g.translate(-x, 0); const gr = g.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.1, x, y, r); gr.addColorStop(0, '#5a5560'); gr.addColorStop(0.55, '#26232b'); gr.addColorStop(1, '#0b0a0e'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = '#77727e'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#9a96a2'; g.beginPath(); g.arc(x, y, r * 0.22, 0, TAU); g.fill(); g.restore(); };
    const horn = (y) => { g.fillStyle = '#2c2a31'; g.fillRect(22, y, w - 44, 26); g.fillStyle = '#0c0b0f'; g.fillRect(30, y + 6, w - 60, 14); };
    // Stamped corner guards and fixing screws. Correct the cone aspect on
    // the wider cabinets so the drivers read as circles rather than ovals.
    for (const x of [4, w - 13]) for (const y of [4, h - 13]) {
      g.fillStyle = '#655f6a'; g.fillRect(x, y, 9, 9);
      g.fillStyle = '#101116'; g.fillRect(x + 3, y + 3, 3, 3);
    }
    if (kind === 0) { cone(w / 2, 34, 27); cone(w / 2, 94, 27); }
    else if (kind === 1) { horn(12); cone(w / 2, 86, 32); }
    else { const C = ['#c8202a', '#f0b820', '#1f8a3a']; for (let i = 0; i < 3; i++) { g.fillStyle = C[i]; g.fillRect(6, 8 + i * 12, w - 12, 12); } horn(54); g.fillStyle = '#f0b820'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText('SHAKALAB', w / 2, 112); }
  });
}
function bannerTex() {
  return canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = '#111014'; g.fillRect(0, 0, w, h);
    const C = ['#c8202a', '#f0b820', '#1f8a3a']; for (let i = 0; i < 3; i++) { g.fillStyle = C[i]; g.fillRect(0, i * 10, w, 10); g.fillRect(0, h - 30 + i * 10, w, 10); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 104px Impact, "Arial Black", sans-serif';
    g.lineWidth = 10; g.strokeStyle = '#000'; g.strokeText('SHAKALAB', w / 2, h / 2 + 2); g.fillStyle = '#f0b820'; g.fillText('SHAKALAB', w / 2, h / 2 + 2);   // the name alone (the owner took the place line off, 6 Dec 2026)
    for (let i = 0; i < w; i += 40) {
      const fold = g.createLinearGradient(i, 0, i + 40, 0);
      fold.addColorStop(0, 'rgba(0,0,0,0)'); fold.addColorStop(.27, 'rgba(0,0,0,.22)');
      fold.addColorStop(.55, 'rgba(255,235,210,.09)'); fold.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fold; g.fillRect(i, 0, 40, h);
    }
    for (const x of [14, w - 14]) for (const y of [14, h - 14]) {
      g.fillStyle = '#111'; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill();
      g.strokeStyle = '#cfc3a0'; g.lineWidth = 2; g.stroke();
    }
  });
}

export function createDancehall({ pedestrians, game, camera, scene, groundY, hooks = {} }) {
  const params = new URLSearchParams(location.search), q = params.get('dancehall');
  if (q === 'off' || !pedestrians.spawnDancer || !scene) return { update() {} };
  const always = q === 'on' || q === 'wait';
  let spot = SPOT;
  if (q && /^-?\d+(\.\d+)?,-?\d+(\.\d+)?(,-?\d+(\.\d+)?)?$/.test(q)) { const v = q.split(',').map(Number); spot = [v[0], v[1], v.length > 2 ? v[2] : SPOT[2]]; }
  const [CX, CZ] = spot, BR = spot[2] * Math.PI / 180, FX = Math.sin(BR), FZ = Math.cos(BR), RX = FZ, RZ = -FX;   // F: from the crowd to the stage; R: to the left as the crowd faces the stage
  const at = (f, r) => [CX + FX * f + RX * r, CZ + FZ * f + RZ * r];
  const gy = (x, z) => groundY ? groundY(x, z) : 0;
  const stageY = () => gy(...at(STAGE_D, 0));
  let night = false, hour = 12, evening = null;
  let plug = q === 'wait' ? 'wait' : always ? 'on' : 'wait', quality = 1, keep = 1, coming = false, dirty = false, cut = 0, busy = false;   // plug: 'wait' (no sound system yet) or 'on'
  const inNight = h => inNightHours(h);   // src/core/night-hours.js (was 21:00 to 03:00)
  const setHour = h => {
    if (!Number.isFinite(h)) return; hour = ((h % 24) + 24) % 24; const was = night; night = inNight(hour);
    // A suspended tab can miss the entire daylight interval.
    const next = game.time?.evening;
    const newNight = !was || (next != null && evening !== next);
    evening = next;
    if (night && newNight && !always) { plug = 'wait'; quality = 1; keep = 1; coming = false; dirty = true; }   // a new night: unplugged again
  };
  if (game.time) setHour(game.time.hour);
  addEventListener('pd-time', e => setHour(e.detail && e.detail.hour));

  // ---- the set: stage, sound system, truss with the banner and the bulbs, the decks
  let set = null; const mats = [], geos = [], texs = [];
  const M = (o) => { const m = new THREE.MeshLambertMaterial(o); mats.push(m); return m; };
  function build() {
    const G = new THREE.Group(); G.name = 'dancehall'; const y0 = stageY();
    G.userData.floor = stageFloor(CX,CZ,FX,FZ,y0);
    const black = M({ color: 0x1b1a1f });
    // the sound system: a stack of three boxes either side of the stage, on the grass, and a wall of boxes at the back of the stage
    const tex = [speakerTex(0), speakerTex(1), speakerTex(2)]; texs.push(...tex);
    const front = tex.map(t => M({ map: t })), side = black, SK = new THREE.Group(); SK.name = 'stacks'; G.add(SK); G.userData.stacks = SK;
    // All cabinets face the same way. Put the five plain faces together
    // and keep one group per grille texture, including the emissive wash.
    const unit = new THREE.BoxGeometry(), pos = [], normals = [], uv = [], faces = [[], [], [], []];
    const spk = (f, r, y, w, h, d, kind) => {
      const base = pos.length / 3, a = unit.attributes.position;
      for (let i = 0; i < a.count; i++) {
        // The mesh is turned towards the audience, so +x is left and +z is back towards the crowd.
        pos.push(a.getX(i) * w - r, a.getY(i) * h + h / 2 + y - y0, a.getZ(i) * d + STAGE_D - f);
      }
      normals.push(...unit.attributes.normal.array);
      uv.push(...unit.attributes.uv.array);
      for (const group of unit.groups) {
        const indices = faces[group.materialIndex === 4 ? 1 + kind : 0]; // BoxGeometry +z
        for (let i = group.start; i < group.start + group.count; i++) indices.push(base + unit.index.getX(i));
      }
    };
    for (const sd of [-1, 1]) {
      const r = sd * (STAGE_W / 2 + 0.9), f = STAGE_D - 0.6, yb = gy(...at(f, r));
      spk(f, r, yb, 1.3, 1.1, 0.9, 0); spk(f, r, yb + 1.1, 1.3, 1.1, 0.9, 0); spk(f, r, yb + 2.2, 1.3, 0.9, 0.9, 1); spk(f, r, yb + 3.1, 1.3, 0.7, 0.9, 2);
    }
    for (let k = -2; k <= 1; k++) { const r = (k + 0.5) * 1.25 + (k < 0 ? -DJ_GAP : DJ_GAP); spk(STAGE_D + STAGE_DEEP / 2 - 0.45, r, y0 + STAGE_H, 1.2, 1.0, 0.8, 0); spk(STAGE_D + STAGE_DEEP / 2 - 0.45, r, y0 + STAGE_H + 1.0, 1.2, 0.8, 0.8, k & 1 ? 1 : 2); }
    unit.dispose();
    const cabinets = new THREE.BufferGeometry();
    cabinets.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    cabinets.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    cabinets.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const indices = [];
    faces.forEach((group, i) => { cabinets.addGroup(indices.length, group.length, i); indices.push(...group); });
    cabinets.setIndex(indices);
    geos.push(cabinets);
    const speakers = new THREE.Mesh(cabinets, [side, ...front]), [sx, sz] = at(STAGE_D, 0);
    speakers.position.set(sx, y0, sz); speakers.rotation.y = BR + Math.PI;
    speakers.castShadow = speakers.receiveShadow = true;
    SK.add(speakers);
    // the truss: two posts and a beam over the front of the stage, the banner hanging from it
    const TH = 5.2, tw = STAGE_W / 2 + 0.3;
    const bt = bannerTex(); texs.push(bt);
    { const g = new THREE.PlaneGeometry(STAGE_W - 0.6, (STAGE_W - 0.6) * 192 / 1024); geos.push(g); const bmat = new THREE.MeshBasicMaterial({ map: bt }); mats.push(bmat); const m = new THREE.Mesh(g, bmat); const back = new THREE.Mesh(g, black); back.rotation.y = Math.PI; m.add(back); const [x, z] = at(STAGE_D - STAGE_DEEP / 2 + 0.05, 0); m.position.set(x, y0 + TH - 0.28 - 0.75, z); m.rotation.y = BR + Math.PI; G.add(m); }
    // The three strings share a single batch. Bake their cables in the static set.
    const strings = [[], [], []];
    for (let k = 0; k <= 20; k++) {
      const u = k / 20;
      strings[0].push([(u * 2 - 1) * tw, TH - .36 - Math.sin(u * Math.PI) * .14, STAGE_DEEP / 2 + .04]);
    }
    for (let j = 1; j <= 2; j++) for (let k = 0; k <= 14; k++) {
      const u = k / 14;
      strings[j].push([(j === 1 ? 1 : -1) * (tw + u * 3.2), TH - .3 - u * (TH - 2.4) - Math.sin(u * Math.PI) * .5, STAGE_DEEP / 2 - .2 + u * 8]);
    }
    const rig = stageRig(STAGE_W, STAGE_DEEP, STAGE_H, TH, tw, strings);
    rig.position.copy(speakers.position); rig.rotation.y = speakers.rotation.y;
    mats.push(rig.material); geos.push(rig.geometry); G.add(rig); G.userData.rig = rig.material;
    // Keep the city's light count fixed. Adding PointLights on approach forces
    // three.js to recompile every lit material in view in a single frame.
    // Light the set locally with a warm wash and red/green glows instead.
    const glow = canvasTex(64, 64, ctx => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,255,255,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    });
    texs.push(glow);
    const lamps = G.userData.lamps = [];
    function lamp(color, r, y) {
      const mat = new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
      mats.push(mat); lamps.push(mat);
      const sprite = new THREE.Sprite(mat), [x, z] = at(STAGE_D - STAGE_DEEP / 2 - 0.1, r);
      sprite.position.set(x, y, z); sprite.scale.setScalar(2.8); G.add(sprite);
    }
    lamp(0xffd9a0, 0, y0 + TH - 0.8);
    for (const sd of [-1, 1]) lamp(sd < 0 ? 0xff3a2a : 0x3aff6a, sd * tw, y0 + 3.6);
    G.userData.wash = front;
    for (const mat of G.userData.wash) {
      mat.emissive.copy(mat.color).multiply(new THREE.Color(0xffd9a0));
      mat.emissiveMap = mat.map;
    }
    return G;
  }
  // Prepare off-scene on approach. Spread shader links and texture uploads
  // over separate frames, without starting the show or adding collisions.
  const pending = [];
  function prepareSet() {
    set = build();
    if (hooks.prepOne) set.traverse(o => { if (o.material) pending.push(o); });
    if (hooks.initTex) pending.push(...texs);
  }
  function unbuild() {
    if (!set) return;
    pending.length = 0;
    scene.remove(set);
    set.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    set = null;
    for (const g of geos) g.dispose(); for (const m of mats) m.dispose(); for (const t of texs) releaseCanvas(t); geos.length = mats.length = texs.length = 0;
  }

  // ---- the people
  let crew = [], dj = -1, crowd = [], crowdAll = 0;
  function place() {
    const vOf = id => (pedestrians.variantsOf(id) || [])[0];
    // An offline change to night can create the show while the game is
    // paused. Start everybody at the venue before collision history is
    // recorded, even when the first animated beat is several frames away.
    const toward = Math.atan2(-FX,-FZ), waiting = plug === 'wait';
    crew = []; crowd = []; dj = -1;
    for (let i = 0; i < CREW.length; i++) {
      const v = vOf(CREW[i]);
      if (v === undefined) return false;
      const home = (i - 1.5) * 1.75;
      const [x,z] = at(STAGE_D - STAGE_DEEP/2 + (waiting ? .9 : 1.05), home * (waiting ? .8 : 1));
      const id = pedestrians.spawnDancer(v,x,z);
      if (id < 0) return false;
      crew.push({ id, home, ph: i*TAU/CREW.length, x, z });
      pedestrians.dance(id,x,z,toward,waiting ? -1 : 0,STAGE_H,waiting ? undefined : i*.24);
    }
    if (!waiting) {
      const v = vOf('dj'), [x,z] = at(STAGE_D + 1.35,0);
      if (v === undefined || (dj = pedestrians.spawnDancer(v,x,z)) < 0) return false;
      pedestrians.dance(dj,x,z,toward,0,STAGE_H);
    }
    const pool = [...DANCE_CAST, ...DANCE_CAST, ...CROWD_EXTRA.flatMap(t => pedestrians.variantsOf(t) || [])];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // the same crowd every night
    // Scattered as a crowd stands, not on a grid: packed against the stage, then knots of friends with gaps between them, then a few stragglers at the edges. Points are tried at random and
    // kept only GAP from everybody already placed; the edge of the crowd wobbles. d: metres back from the stage front, r: metres to the right of the stage's middle line.
    const pts = [], frontF = STAGE_D - STAGE_DEEP / 2, wob = [rnd() * 6, rnd() * 6, rnd() * 6];
    const half = d => Math.min(HALF_MAX, 3.2 + d * 0.62) * (0.82 + 0.18 * Math.sin(d * 0.55 + wob[0]) + 0.08 * Math.sin(d * 1.7 + wob[1]));
    const free = (d, r) => { for (const p of pts) { const dd = p.d - d, dr = p.r - r; if (dd * dd + dr * dr < GAP * GAP) return false; } return true; };
    const add = (d, r, face, mode) => { if (pts.length >= CROWD_MAX || d < 1.9 || Math.abs(r) > HALF_MAX || !free(d, r)) return false; pts.push({ d, r, face, mode }); return true; };
    const stage = (d, r) => Math.atan2(-r * 0.6, d);   // (relative turn: facing the stage, a little towards its middle)
    for (let k = 0; k < 2600 && pts.length < 150; k++) { const d = 1.9 + Math.pow(rnd(), 1.35) * 9, r = (rnd() * 2 - 1) * half(d); if (rnd() < 1 - d / 13) add(d, r, stage(d, r) + (rnd() - 0.5) * 0.5, 'front'); }   // the packed front
    for (let g = 0; g < 46 && pts.length < CROWD_MAX - 24; g++) {   // knots of three to seven friends, dancing among themselves, turned towards each other and the stage
      const d = 7 + rnd() * 15, r = (rnd() * 2 - 1) * half(d) * 0.95, m = 3 + ((rnd() * 5) | 0), rad = 0.75 + m * 0.12;
      for (let i = 0; i < m; i++) { const a = (i / m) * TAU + rnd() * 0.6, pd = d + Math.cos(a) * rad, pr = r + Math.sin(a) * rad; const inward = Math.atan2(-(pr - r), -(pd - d)) * 0.9; add(pd, pr, rnd() < 0.55 ? inward : stage(pd, pr) + (rnd() - 0.5) * 0.9, 'group'); }
    }
    for (let k = 0; k < 400 && pts.length < CROWD_MAX; k++) { const d = 9 + rnd() * 19, r = (rnd() * 2 - 1) * (half(d) + 2.5); add(d, r, rnd() < 0.5 ? stage(d, r) : (rnd() - 0.5) * TAU, rnd() < 0.6 ? 'idle' : 'group'); }   // stragglers at the edges, some just standing about
    for (let i = pts.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [pts[i], pts[j]] = [pts[j], pts[i]]; }   // shuffled: whoever goes home, goes from anywhere in the crowd
    pts.length = Math.round(pts.length * keep); crowdAll = Math.round(CROWD_MAX * keep);
    for (const p of pts) {
      const [x, z] = at(frontF - p.d, p.r);
      const v = pool[(rnd() * pool.length) | 0], id = pedestrians.spawnDancer(v,x,z); if (id < 0) break;
      if (game.state === 'pause') pedestrians.dance(id,x,z,BR+p.face,0,0);
      crowd.push({ id, x, z, d: p.d, r: p.r, mode: p.mode, rel: p.face, dancer: DANCE_CAST.includes(v), ph: rnd(), off: (rnd() * 4) | 0, ox: 0, oz: 0 });
    }
    const solids = [];
    for (let k = -3; k <= 3; k++) { const [x, z] = at(STAGE_D, k * 1.1); solids.push(x, z, 1.4); }
    for (let d=.5;d<RAMP_L;d+=1) { const [x,z]=at(RAMP_F,-STAGE_W/2-d); solids.push(x,z,RAMP_W/2); }
    if (plug==='on') for (const sd of [-1, 1]) { const [x, z] = at(STAGE_D - 0.6, sd * (STAGE_W / 2 + 0.9)); solids.push(x, z, 0.9); }
    pedestrians.setSolids(solids, 'dancehall');
    return crew.length > 0;
  }
  function take() {
    for (const c of crew) pedestrians.remove(c.id); for (const c of crowd) pedestrians.remove(c.id); if (dj >= 0) pedestrians.remove(dj);
    crew = []; crowd = []; dj = -1; pedestrians.setSolids([], 'dancehall');
  }

  // ---- calls in balloons while the player is near
  let sayT = 3, crewT = 6, camD = 1e9, bigup = 0;
  function say(dt) {
    if (game.state !== 'play' || camD > HEAR) return;
    const speak = (x, y, z, text) => { try { dispatchEvent(new CustomEvent('pd-shout', { detail: { x, y, z, text, crowd: true, follow: () => ({ x, y, z }) } })); } catch (e) { /* no events */ } };
    const w = plug === 'wait', A = w ? CALLS_WAIT : CALLS, B = bigup > 0 ? CREW_BIGUP : w ? CREW_WAIT : CREW_CALLS;
    if ((sayT -= dt) <= 0 && crowd.length) { sayT = w ? rand(2, 4.5) : rand(4, 8); const c = crowd[(Math.random() * crowd.length) | 0]; speak(c.x, gy(c.x, c.z) + 1.9, c.z, A[(Math.random() * A.length) | 0]); }
    if ((crewT -= dt) <= 0 && crew.length) { crewT = bigup > 0 ? 2.2 : rand(9, 15); bigup--; const c = crew[(Math.random() * crew.length) | 0]; speak(c.x, stageY() + STAGE_H + 1.9, c.z, B[(Math.random() * B.length) | 0]); }
  }

  // ---- the song (only once the crew's track is in SONG)
  let missing = false, el = null, ctx = null, gain = null, lp = null, ana = null, pan = null, lvl = 0, wantPlay = false, taken = false;
  const fwd = new THREE.Vector3();
  const mv = () => Number.isFinite(game.settings && game.settings.musicVolume) ? game.settings.musicVolume : 0.5;
  function open() {
    if (el || !SONG || missing) return;
    el = new Audio(); el.preload = 'auto'; el.loop = true; el.setAttribute('playsinline', ''); if (musicCross) el.crossOrigin = 'anonymous'; { const me = el; me.addEventListener('error', () => { if (el === me && me.getAttribute('src')) { missing = true; close(); } }); } el.src = musicUrl(SONG);
    try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); const src = ctx.createMediaElementSource(el); gain = ctx.createGain(); gain.gain.value = 0; lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; src.connect(lp); lp.connect(gain);
      ana = ctx.createAnalyser(); ana.fftSize = 256; ana.smoothingTimeConstant = 0.6; src.connect(ana);   // only read (the radio card's bars), never connected on: as the pubs do (src/streetlife/pubs.js, Krust and its Terrorage)
      if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); gain.connect(pan); pan.connect(ctx.destination); } else gain.connect(ctx.destination); } catch (e) { gain = null; lp = null; ana = null; pan = null; }
  }
  function close() { if (!el) return; el.pause(); el.removeAttribute('src'); el.load(); el = null; gain = null; ana = null; pan = null; wantPlay = false; lvl = 0; getRadio()?.duckFor?.(0); borrow(false); }
  function borrow(on) { if (on === taken) return; taken = on; const r = getRadio(); if (!r) return; if (on) r.takeover?.({ label: 'SHAKALAB', title: SONG_TITLE, artist: SONG_BY, theme: 'metal', analyser: ana, level: () => lvl }); else r.release?.(); }
  function sound(dt, paused, active) {
    if (!active) { if (el) close(); return; }
    if (!el) open(); if (!el) return;
    const d = camD, t = d <= NEAR ? 1 : d >= FAR ? 0 : (1 - (d - NEAR) / (FAR - NEAR)) ** 2, on = game.state === 'play' && !paused && !document.hidden;
    lvl += ((on ? t : 0) - lvl) * Math.min(1, dt * 1.6); if (lvl < 0.004 && !on) lvl = 0;
    if (on && t > 0.003 && !wantPlay) { wantPlay = true; ctx && ctx.resume && ctx.resume().catch(() => {}); const p = el.play(); if (p && p.catch) p.catch(() => { wantPlay = false; }); }
    else if ((!on || t <= 0.003) && wantPlay) { wantPlay = false; el.pause(); }
    if (lp) lp.frequency.setTargetAtTime(700 + quality * quality * 19000, ctx.currentTime, 0.1);   // knocked speakers sound muffled...
    if (pan) { camera.getWorldDirection(fwd); const [sx, sz] = at(STAGE_D, 0); pan.pan.value = clamp(Math.sin(Math.atan2(sx - camera.position.x, sz - camera.position.z) - Math.atan2(fwd.x, fwd.z)) * 0.55, -0.6, 0.6); }   // the stage to the right of the view: sound to the right
    const v = lvl * mv() * 0.9 * (cut > 0 ? 0.04 : 0.7 + 0.3 * quality); if (gain) gain.gain.setTargetAtTime(v, ctx.currentTime, 0.08); else el.volume = clamp(v, 0, 1);
    getRadio()?.duckFor?.(lvl); borrow(taken ? lvl > 0.03 : lvl > 0.08);
  }

  // ---- room for the lapa: the crowd steps out of its way, and while the sound system is on its way they open a lane from the lapa to the stage
  const frontF = STAGE_D - STAGE_DEEP / 2, DEST = at(frontF - 3.2, 0), LANE = 2.3, ROOM = 2.6;
  function lane(dt) {
    const car = game.car, near = car && Math.hypot(car.x - CX, car.z - CZ) < 45, k = Math.min(1, dt * 3);
    const ax = near ? car.x : 0, az = near ? car.z : 0, bx = DEST[0], bz = DEST[1], vx = bx - ax, vz = bz - az, vv = vx * vx + vz * vz || 1, open = near && coming, want = open ? LANE : ROOM;
    for (const c of crowd) {
      let tx = 0, tz = 0;
      if (near) {
        const px = c.x - ax, pz = c.z - az; let t = open ? clamp((px * vx + pz * vz) / vv, 0, 1) : 0;   // the nearest point of the lane (or the lapa itself)
        const qx = c.x - (ax + vx * t), qz = c.z - (az + vz * t);
        if (Math.abs(qx) < want && Math.abs(qz) < want) {
          const d = Math.hypot(qx, qz) || 0.01;
          if (d < want) { const s = want - d; tx = qx / d * s; tz = qz / d * s; }
        }
      }
      // Keep pushed dancers in front of the deck. The ramp is behind the speakers.
      if (c.d<6.8) {
        const d=Math.max(.48,c.d-tx*FX-tz*FZ);
        const r=c.r+tx*RX+tz*RZ;
        tx=(r-c.r)*RX+(c.d-d)*FX; tz=(r-c.r)*RZ+(c.d-d)*FZ;
      }
      c.ox += (tx - c.ox) * k; c.oz += (tz - c.oz) * k;
    }
  }
  DANCEHALL.api = {
    get plug() { return plug; }, get quality() { return quality; }, get hour() { return hour; }, open: () => (always || night) && plug === 'wait',
    dest: { x: DEST[0], z: DEST[1] }, name: 'Piazza Magione', crowd: () => CROWD_MAX,
    coming(on) { coming = !!on; busy = !!on; },                                // the mission is running: the crowd opens a lane when the lapa is near, no backup rig meanwhile
    waiting(frac) { keep = clamp(frac, 0, 1); crowdAll = Math.round(CROWD_MAX * keep); },   // how much of the crowd is still there
    deliver(q, frac) { plug = 'on'; quality = clamp(q, 0.25, 1); keep = clamp(frac + (1 - frac) * 0.4, 0, 1); coming = busy = false; dirty = true; bigup = 3; crewT = 0.4; },   // word goes round: some come back
    lost() { coming = busy = false; keep = Math.min(keep, 0.25); plug = 'on'; quality = BACKUP_Q; dirty = true; },   // too late: most went home, a borrowed rig plays for the rest
  };

  // ---- every frame: the beat, the crowd bouncing to it, the singers moving about the stage
  let active = false, gateT = 0, tryT = 0, clock = 0;
  function update(dt) {
    dt = Math.min(dt, 0.05);
    const paused = game.state === 'pause';
    camD = Math.hypot(camera.position.x - CX, camera.position.z - CZ);
    if ((gateT -= dt) <= 0) {
      gateT = 0.5; const on = always || night;
      if (active && (!on || camD > DROP_R)) { take(); active = false; }
      if (set && (!on || camD > DISCARD_R)) unbuild();
      if (set?.parent && camD > DROP_R) scene.remove(set);
      if (!set && on && camD < PREP_R) prepareSet();
      if (!always && night && plug === 'wait' && !busy && (hour >= BACKUP_H || hour < NIGHT_HOURS[1])) { plug = 'on'; quality = BACKUP_Q; keep = Math.min(keep, BACKUP_KEEP); dirty = true; }   // nobody brought it: a borrowed rig
      const entering = !active && on && camD < SPAWN_R && (tryT -= 0.5) <= 0;
      if (entering || (active && dirty)) {
        if (active) take();
        if (!set.parent) scene.add(set); // also prepares any remaining meshes after a teleport
        pending.length = 0;
        active = place();
        if (!active) { take(); scene.remove(set); tryT = 2; }
      } else if (active && crowd.length > crowdAll + 2) for (let k = 0; k < 3 && crowd.length > crowdAll; k++) { const c = crowd.splice((Math.random() * crowd.length) | 0, 1)[0]; pedestrians.remove(c.id); }   // tired of waiting, a few go home
      dirty = false;
    }
    if (pending.length) {
      const item = pending.shift();
      if (item.isTexture) hooks.initTex(item);
      else hooks.prepOne(item);
    }
    if (set?.parent) {
      const { stacks, lamps, wash } = set.userData;
      stacks.visible = plug === 'on';
      const level = !stacks.visible ? 0.25 : cut > 0 ? 0 : quality < 0.7 ? 0.75 + 0.25 * Math.random() : 1;
      set.userData.rig.color.setScalar(.45 + .55 * level);
      for (const mat of lamps) mat.opacity = level;
      for (const mat of wash) mat.emissiveIntensity = 0.35 * level;
    }
    sound(dt, paused, active && plug === 'on');
    if (!active || paused) return;
    say(dt);
    clock = el && !el.paused && el.readyState >= 2 ? el.currentTime : clock + dt;
    const beat = Math.max(0, clock - BEAT0) * BPM / 60, bi = Math.floor(beat), bf = beat - bi, bar = Math.floor(bi / 4), hit = Math.max(0, 1 - bf * 2.2);   // hit: 1 on the beat, falling to 0 by half way to the next
    const drop = (bar % 8) === 7, toward = Math.atan2(-FX, -FZ), facing = Math.atan2(FX, FZ), wait = plug === 'wait';
    if (!wait && quality < 0.95 && cut <= 0 && Math.random() < (1 - quality) * dt * 0.35) cut = rand(0.5, 1.4); cut -= dt;   // the battered speakers cut out now and then
    const still = wait || cut > 0, jump = 0.35 + 0.65 * quality;
    lane(dt);
    // the crowd: a bounce on every beat (higher on the drop, the last bar of eight), a step from foot to foot, hands in the air on the drop
    for (const c of crowd) {
      const own = (bi + c.off) & 3, sway = Math.sin(clock * 1.3 + c.ph * 9) * 0.06;
      let th = facing + c.rel, pose, lift;
      if (still) { th += wait ? Math.sin(clock * 0.21 + c.ph * 9) * 0.9 : 0; pose = wait && c.mode === 'front' && (bar + c.off) % 3 === 0 && own < 2 ? 1 + own * 2 : 0; lift = 0; }   // waiting: standing about, looking round for the lapa, a few clapping for it
      else if (c.mode === 'idle') { pose = drop && own === 0 ? 1 : 0; lift = drop ? 0.04 * hit : 0; }   // standing about, nodding along
      else {
        lift = (c.mode === 'front' ? 0.06 : 0.035) * hit + (drop ? 0.15 * hit : 0) * (c.mode === 'front' ? 1 : 0.6);
        if (drop && c.dancer) pose = own < 2 ? 7 : 5;
        else if (c.dancer && (bar + c.off) % 4 === 3 && own === 0) pose = 6;
        else if (drop) pose = 1 + ((bi + c.off) & 3);
        else pose = c.mode === 'group' && own === 3 ? 0 : 1 + ((bi + c.off) & 1) * 2;
      }
      pedestrians.dance(c.id, c.x + c.ox + sway, c.z + c.oz, th, pose, still ? 0 : lift * jump);
    }
    // Keep physical positions the same for late arrivals even if local
    // audio starts at another point in the song. Hands follow the music.
    const step = game.time?.shared ? ((game.time.hour + 5) % 24) * (HOUR_MS / 1000) : clock;
    // The front line leaves the ramp entrance open and jumps on the drop.
    crew.forEach((c, i) => {
      if (wait) { const [x, z] = at(STAGE_D - STAGE_DEEP / 2 + 0.9, c.home * 0.8); c.x = x; c.z = z; pedestrians.dance(c.id, x, z, toward + Math.sin(clock * 0.3 + c.ph) * 0.5, -1, STAGE_H); return; }
      const sway = Math.sin(step * 0.6 + c.ph) * 0.29, r = c.home + sway, f = STAGE_D - STAGE_DEEP / 2 + 1.05 + Math.sin(step * 0.37 + c.ph * 2) * 0.24, [x, z] = at(f, r); c.x = x; c.z = z;
      const moving = Math.abs(Math.cos(step * 0.6 + c.ph)) > 0.35; let pose = moving ? 1 + (bi & 3) : 0, lift = 0.04 * hit;
      if (drop) { pose = (bi & 3) === 0 ? 5 : 7; lift = (bi & 3) === 0 ? 0.25 * Math.sin(Math.PI * bf) : 0.05 * hit; }
      else if ((bar + i) % 4 === 0 && (bi & 3) === 2) pose = 6;
      const th = toward + .29*Math.sin(step*.82+c.ph) + c.home*.055;
      pedestrians.dance(c.id, x, z, th, pose, STAGE_H + lift, beat*.5 + i*.24);
    });
    if (dj >= 0) { const [x, z] = at(STAGE_D + 1.35, 0); pedestrians.dance(dj, x, z, toward, (bi & 1) ? 0 : 1, STAGE_H + 0.03 * hit); }
  }
  if (params.has('debug')) window.__dancehall = { state: () => ({ active, night, camD, crew: crew.length, crowd: crowd.length, dj, spot, plug, quality, keep }), api: DANCEHALL.api, at, setNight: b => { night = b; } };
  return { update,
    surface(x,z) {
      if (!set?.parent || Math.abs(x-CX)>14 || Math.abs(z-CZ)>14) return null;
      return set.userData.floor;
    },
    get stacks() { return plug === 'on'; }
  };
}
