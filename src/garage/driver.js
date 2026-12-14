// The driver ("Il tuo autista"). Every vehicle has one, a billboard in the seat that turns to the camera but shows the picture that matches the angle between where the vehicle points and
// where the camera is (the back of the head in the chase view, the face through the windscreen from the front). It is three small pictures (seated, seen from the front, the side and the
// back, 64x64 RGBA each, cropped to CELL) kept next to each other in one texture. Until the player makes their own, that is the default driver, an ordinary man baked into
// src/garage/driver-default.js by tools/lpc/default-driver.mjs (so the street downloads no layer). The Garage's driver screen (src/garage/garage-ui.js, src/garage/driver-compose.js) builds a pixel-art person from
// LPC layers; what the street needs of it is those three pictures, saved in localStorage next to the options that made them, and a saved driver wins over the default in the player's own
// vehicle (the Garage and the street). The vehicles of other players and of the racers always have the default.
//   driver.has()              the player made a driver (the default does not count)
//   driver.spec()             the options it was made from (the creator reopens with them)
//   driver.set(frames, spec)  frames: { front, left, back }, each 64x64 RGBA bytes of the seated person (src/garage/driver-compose.js); saves, and the player's own vehicles on screen update
//   driver.clear()            forget the driver: the player's vehicles go back to the default one
//   driver.dress(rig, own)    called for every vehicle rig that is made (src/player/vehicle-models.js): puts the sprite in the seat; own: the player's (a saved driver, else the default)
import * as THREE from 'three';
import { DEFAULT_DRIVER_PNG } from './driver-default.js';

const KEY = 'pd.driver', CELL = { x: 12, y: 6, w: 40, h: 58 }, FRAME = 64, SPRITE_CELLS = 15;   // idle front/side/back plus four walk frames in three directions
const PX = 0.0215;                      // metres per pixel on the lapa's seat: a seated person is 0.8 m from the seat to the top of the head
const SEAT_ROW = 47;                    // the row of the frame where the hips are in the seated pose
const SEAT = { y: 1.06, z: 0.14 };      // the top of the seat cushion and where the driver sits (vehicle units of the lapa, before the Lapa 50's 0.86 scale)
const SPOT = {                          // where the bottom middle of the sprite is in the driver group of the others (x, y, z of the vehicle's tilt group): on the saddle, the car's driving seat, the sulky's bench
  vespa: [0, 0.188, 0.2628], scooterone: [0, 0.298, 0.5803], motorino: [0, 0.103, 0.3056], tascia: [0.3, -0.367, 0.1064], camion: [0.6, 0.5345, 3.2], autobus: [0.64, 0.42, 4.55], sulky: [0, 1.06 - (64 - SEAT_ROW) * PX - .5, -.69],
};

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _c = new THREE.Vector3(), _f = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1), _u = new THREE.Vector3(), _q3 = new THREE.Quaternion();
let spec = null, made = false;
const listeners = new Set();
let spriteReady = false, spriteVersion = 0, spritePending = null;

function makeTexture() {   // the three frames next to each other: front, left, back
  const canvas = document.createElement('canvas'); canvas.width = CELL.w * 3; canvas.height = CELL.h;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  return { canvas, tex };
}
const mine = makeTexture(), stock = makeTexture();   // mine: the player's own vehicles (the default until they make a driver); stock: everyone else's, always the default
const streetSprite = (() => {
  const canvas = document.createElement('canvas'); canvas.width = FRAME * SPRITE_CELLS; canvas.height = FRAME;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  return { canvas, tex };
})();
const draw = (t, img) => { const g = t.canvas.getContext('2d'); g.clearRect(0, 0, t.canvas.width, t.canvas.height); g.drawImage(img, 0, 0); t.tex.needsUpdate = true; };
function paintStreetSprite(idle, walk, complete = Array.isArray(walk) && walk.length === 4) {
  const c = streetSprite.canvas, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  const dir = ['front', 'left', 'back'];
  const put = (frame, cell) => { if (!frame) return; g.putImageData(new ImageData(new Uint8ClampedArray(frame), FRAME, FRAME), cell * FRAME, 0); };
  dir.forEach((d, i) => put(idle && idle[d], i));
  for (let phase = 0; phase < 4; phase++) dir.forEach((d, i) => put(walk && walk[phase] && walk[phase][d], 3 + phase * 3 + i));
  streetSprite.tex.needsUpdate = true; spriteReady = complete; spriteVersion++;
}
let stockImg = null;   // the default driver's picture, once decoded
{ const img = new Image();   // a data URL of a few KB, decoded at once; the sprites are see-through until then
  img.onload = () => { stockImg = img; draw(stock, img); if (!made) draw(mine, img); };
  img.src = DEFAULT_DRIVER_PNG; }

function paintInto(t, frames) {
  const g = t.canvas.getContext('2d'), out = g.createImageData(CELL.w * 3, CELL.h);
  ['front', 'left', 'back'].forEach((d, k) => { const f = frames[d]; for (let y = 0; y < CELL.h; y++) for (let x = 0; x < CELL.w; x++) {
    const i = ((CELL.y + y) * 64 + CELL.x + x) * 4, o = (y * CELL.w * 3 + k * CELL.w + x) * 4; out.data[o] = f[i]; out.data[o + 1] = f[i + 1]; out.data[o + 2] = f[i + 2]; out.data[o + 3] = f[i + 3]; } });
  g.putImageData(out, 0, 0); t.tex.needsUpdate = true;
}
const paint = frames => paintInto(mine, frames);
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ v: 2, eyes: 1, boots: 1, spec, png: mine.canvas.toDataURL('image/png'), spritePng: spriteReady ? streetSprite.canvas.toDataURL('image/png') : undefined })); } catch (e) { /* private window or full: the driver lasts until the page is closed */ }
}
(function load() {   // a saved driver: its pictures come back from the data URL (a few KB), no layers are fetched
  let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { return; }
  if (!s || (s.v !== 1 && s.v !== 2) || !s.spec || typeof s.png !== 'string' || !s.png.startsWith('data:image/png;base64,')) return;   // only our own kind of picture: a tampered save cannot make the page fetch an address
  const img = new Image();
  img.onload = () => {
    if (made) return; spec = s.spec; made = true; draw(mine, img); for (const f of listeners) f();
    if ((s.eyes !== 1 && spec.glasses && spec.glasses !== 'none') || (s.boots !== 1 && spec.bottom === 'skirt' && spec.shoes === 'boots')) repaint();   // a picture made when the glasses sat on the forehead, or the boots over the skirt
  };
  img.src = s.png;
  if (typeof s.spritePng === 'string' && s.spritePng.startsWith('data:image/png;base64,')) {
    const token = spriteVersion, spriteImage = new Image();
    spriteImage.onload = () => { if (token !== spriteVersion) return; const g = streetSprite.canvas.getContext('2d'); g.clearRect(0, 0, streetSprite.canvas.width, FRAME); g.drawImage(spriteImage, 0, 0, streetSprite.canvas.width, FRAME); streetSprite.tex.needsUpdate = true; spriteReady = true; for (const f of listeners) f(); };
    spriteImage.src = s.spritePng;
  }
})();

async function repaint() {
  try {
    const composer = await import('./driver-compose.js'); await composer.loadManifest();
    const was = spec, out = await composer.compose(spec, { includeWalk: true });
    if (spec !== was) return;
    paint(out.idle); spriteVersion++; spritePending = null; paintStreetSprite(out.idle, out.walk); save(); for (const f of listeners) f();
  } catch (e) { /* the saved picture stays */ }
}

// ---- the billboard in the seat
function dressTo(rig, own) {
  const tp = rig.tpl.spec.tiltPivot, s = rig.kind === 'lapa' ? tp[1] / 0.45 : 1, k = PX * s, w = CELL.w * k, h = CELL.h * k;   // the lapae scale their whole model (the Lapa 50 by 0.86) and pivot at 0.45 m of it
  const at = rig.kind === 'lapa' ? [0 - tp[0], SEAT.y * s - (64 - SEAT_ROW) * k - tp[1], SEAT.z * s - tp[2]] : SPOT[rig.type];   // the plane's bottom edge is the bottom row of the frame
  if (!at) return;
  const geo = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), uv = geo.attributes.uv;
  const mat = new THREE.MeshLambertMaterial({ map: (own ? mine : stock).tex, alphaTest: 0.5 });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.position.set(...at);
  mesh.onBeforeRender = (r, sc, cam) => {   // towards the camera and leaning with the vehicle; the picture that matches the angle between the vehicle's nose and the camera
    const par = mesh.parent; par.getWorldQuaternion(_q); _f.set(0, 0, 1).applyQuaternion(_q); _f.y = 0;
    mesh.getWorldPosition(_p); cam.getWorldPosition(_c); const dx = _c.x - _p.x, dz = _c.z - _p.z, a = Math.atan2(dx, dz);
    _q2.setFromAxisAngle(_y, a);
    const e = cam.matrixWorld.elements; _u.set(0, 1, 0).applyQuaternion(_q);   // the vehicle's up as the camera sees it: its angle from the screen's up is how far the cab is rolled, so the sprite turns in its own plane by that much
    _q3.setFromAxisAngle(_z, -Math.atan2(_u.x * e[0] + _u.y * e[1] + _u.z * e[2], _u.x * e[4] + _u.y * e[5] + _u.z * e[6]));
    mesh.quaternion.copy(_q).invert().multiply(_q2).multiply(_q3);
    const fl = Math.hypot(_f.x, _f.z) || 1, fx = _f.x / fl, fz = _f.z / fl, right = fx * Math.cos(a) - fz * Math.sin(a), toCam = fx * Math.sin(a) + fz * Math.cos(a), th = Math.atan2(right, toCam);
    let cell = 0, flip = false; if (Math.abs(th) < Math.PI / 4) cell = 0; else if (Math.abs(th) > Math.PI * 3 / 4) cell = 2; else { cell = 1; flip = th > 0; }
    const u0 = cell / 3, u1 = (cell + 1) / 3, l = flip ? u1 : u0, rr = flip ? u0 : u1;
    uv.setXY(0, l, 1); uv.setXY(1, rr, 1); uv.setXY(2, l, 0); uv.setXY(3, rr, 0); uv.needsUpdate = true;
    mesh.updateMatrixWorld();
  };
  rig.driver.add(mesh); rig.driverMesh = mesh;   // (src/online/remotes.js swaps its picture for another player's own Autista)
  const od = rig.dispose; rig.dispose = () => { mesh.parent && mesh.parent.remove(mesh); geo.dispose(); mat.dispose(); od(); };   // the textures are shared and stay
}

async function ensureStreetSprite() {
  if (spriteReady) return streetSprite.tex;
  if (spritePending) return spritePending;
  const version = ++spriteVersion;
  const task = (async () => {
    const composer = await import('./driver-compose.js');
    // A saved driver spec is restored by driver.js without opening the Garage.
    // In a fresh session the composer manifest is therefore still unloaded;
    // compose() expects its palettes/options/layers to be initialized first.
    await composer.loadManifest();
    const look = composer.cleanSpec(spec || composer.defaultSpec());
    const out = await composer.compose(look, { includeWalk: true });
    if (version !== spriteVersion) return ensureStreetSprite();
    paintStreetSprite(out.idle, out.walk);
    if (made) save();
    for (const f of listeners) f();
    return streetSprite.tex;
  })();
  spritePending = task;
  try { return await task; } finally { if (spritePending === task) spritePending = null; }
}

// the on-foot swing has its own small texture, composed the first time somebody walks: 3 poses x front, side, back
let slapTex = null, slapFor = -1, slapPending = false;
function ensureSlapSprite() {
  if (slapPending || slapFor === spriteVersion) return;
  slapPending = true; const version = spriteVersion;
  (async () => {
    const composer = await import('./driver-compose.js'); await composer.loadManifest();
    const out = await composer.composeSlap(spec || composer.defaultSpec());
    if (version !== spriteVersion) return;
    slapFor = version;
    if (!out) { slapTex?.dispose(); slapTex = null; return; }
    const canvas = slapTex ? slapTex.image : Object.assign(document.createElement('canvas'), { width: FRAME * 9, height: FRAME });
    const g = canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height);
    out.forEach((pose, p) => ['front', 'left', 'back'].forEach((d, k) => g.putImageData(new ImageData(new Uint8ClampedArray(pose[d]), FRAME, FRAME), (p * 3 + k) * FRAME, 0)));
    if (!slapTex) { slapTex = new THREE.CanvasTexture(canvas); slapTex.colorSpace = THREE.SRGBColorSpace; slapTex.magFilter = slapTex.minFilter = THREE.NearestFilter; slapTex.generateMipmaps = false; }
    slapTex.needsUpdate = true;
  })().catch(e => console.warn('[player] swing sprite failed', e)).finally(() => { slapPending = false; });
}

export const driver = {
  ensureSlapSprite,
  slapTexture: () => (slapFor === spriteVersion ? slapTex : null),
  has: () => made,
  spec: () => spec,
  streetTexture: () => streetSprite.tex,
  ensureStreetSprite,
  set(frames, s, idle, walk) {
    spec = s; made = true; paint(frames);
    spriteVersion++; spritePending = null;
    if (idle) paintStreetSprite(idle, walk || [], Array.isArray(walk) && walk.length === 4); else spriteReady = false;
    save(); for (const f of listeners) f();
  },
  clear() {
    spec = null; made = false; spriteVersion++; spritePending = null; spriteReady = false;
    streetSprite.canvas.getContext('2d').clearRect(0, 0, streetSprite.canvas.width, FRAME); streetSprite.tex.needsUpdate = true;
    try { localStorage.removeItem(KEY); } catch (e) { /* nothing saved */ } if (stockImg) draw(mine, stockImg); for (const f of listeners) f();
  },   // before the default has decoded, its onload fills mine
  seatTexture(idle) { const t = makeTexture(); paintInto(t, idle); return t.tex; },   // the seated pictures of any Autista (the idle frames compose() gives) as a texture of their own, for another player's vehicle: the caller disposes it
  dress(rig, own = false) { if (rig) dressTo(rig, own); },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
