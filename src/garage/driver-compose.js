// The driver creator's engine ("Il tuo autista", the screen is in src/garage/garage-ui.js): turns a small spec (body, skin, hair, clothes...) into the pixel-art person of the street crowd, in the
// browser. The same recipe as tools/lpc/frames.mjs, which builds the crowd's atlas: stack the Universal LPC Spritesheet layers of the choices (recoloured with the generator's palettes),
// then paint our own details on top (assets/peds/lpc/extras.js: caps, glasses, stubble, scarf...). The layers and the options are in assets/peds/lpc/driver/ (made by tools/lpc/driver.mjs):
// a layer sheet is fetched when a choice first needs it, so opening the Garage's driver screen costs the manifest (21 KB) and about a dozen small sheets, and driving costs nothing
// (src/garage/driver.js keeps the three seated pictures).
//   const M = await loadManifest();            M.options.hair ...: what the screen offers
//   spec = cleanSpec(saved or {})              fills in and corrects every field; defaultSpec(), randomSpec()
//   const out = await compose(spec);           { sit, idle, walk[4] }: front/side/back 64x64 RGBA frames for the seat, idle portrait and walk cycle
import { POSES } from './driver-poses.js';
import * as X from '../../assets/peds/lpc/extras.js';
import { setPalettes, ramp } from '../../assets/peds/lpc/ramps.js';
import { assetUrl } from '../core/asset-url.js';

const BASE = assetUrl('peds/lpc/driver/'), FRAME = 64, ROW = { back: 0, left: 1, front: 2 }, DIRS = ['front', 'left', 'back'];
let manifest = null, loading = null;
const sheets = new Map();   // one promise per decoded layer and animation

export function loadManifest() {
  if (manifest) return Promise.resolve(manifest);
  if (!loading) loading = fetch(BASE + 'driver.json').then(r => {
    if (!r.ok) throw new Error('Driver manifest HTTP ' + r.status);
    return r.json();
  }).then(m => {
    if (m.pages) {
      m.pageFor = new Map();
      for (const page of m.pages) for (const index of page.indices) m.pageFor.set(m.files[index],page);
    }
    m.fileSet = new Set(m.files); setPalettes(m.pal); manifest = m;
    return m;
  }).catch(err => { loading = null; throw err; });
  return loading;
}
// Across the full wardrobe the uncompressed source sheets used to hold
// 69 MiB. Keep only the nontransparent pixels of the poses we actually
// draw. In a 64x64 frame the low 12 bits are the pixel, the rest index
// that sheet's original colour table. Recolouring stays lossless.
function decode(img, anim, page) {
  const canvas = document.createElement('canvas');
  const width = img.naturalWidth;
  const height = page ? page.h * DIRS.length * POSES[anim].length : FRAME * DIRS.length;
  if ((page ? width !== page.w * page.indices.length : width < (1 + Math.max(...POSES[anim])) * FRAME) ||
      img.naturalHeight < height) throw new Error('Incomplete driver sheet');
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const src = g.getImageData(0, 0, width, height).data;
  canvas.width = canvas.height = 0;
  if (!page) return unpack(src,width,anim);
  return page.indices.map((_,slot)=>unpack(src,width,anim,page,slot));
}
function unpack(src,width,anim,page,slot) {
  const {left,top,w,h} = page || {left:0,top:0,w:FRAME,h:FRAME};
  const cells = [], codes = new Map(), temp = new Uint32Array(FRAME * FRAME);
  for (const [frame,idx] of POSES[anim].entries()) for (const row of Object.values(ROW)) {
    let n = 0;
    const ox = page ? slot*w : idx*FRAME, oy = page ? (frame*DIRS.length+row)*h : row*FRAME;
    for (let y = 0; y < h; y++) {
      let i = ((oy+y)*width+ox)*4;
      for (let x = 0; x < w; x++, i += 4) {
        if (!src[i+3]) continue;
        const rgb = (src[i] << 16) | (src[i+1] << 8) | src[i+2];
        let code = codes.get(rgb);
        if (code === undefined) { code = codes.size; codes.set(rgb, code); }
        temp[n++] = (code << 12) | ((y+top)*FRAME + x+left);
      }
    }
    cells[idx * DIRS.length + row] = temp.slice(0,n);
  }
  return { cells, colors: Uint32Array.from(codes.keys()) };
}
function sheet(rel, anim) {
  const key = rel + anim;
  if (!manifest.fileSet.has(key)) return null;
  let p = sheets.get(key);
  if (!p) {
    // Never persist an incomplete look after a transient network failure.
    // A missing sheet in the manifest is optional, a failed download isn't.
    const page = manifest.pageFor?.get(key);
    if (page?.pending) return page.pending.then(()=>sheet(rel, anim));
    const load = new Promise((resolve,reject) => {
      const img = new Image();
      img.onload = () => { try { resolve(decode(img, anim, page)); } catch (err) { reject(err); } };
      img.onerror = () => reject(new Error('Could not load driver layer ' + key));
      img.src = BASE + (page ? page.file : key + '.png');
    });
    if (page) {
      // Concurrent requests for this page share one image decode.
      // Publish the other layers after success, retaining no decoded image.
      page.pending = load.then(layers=>{
        for (const [i,index] of page.indices.entries()) sheets.set(manifest.files[index],Promise.resolve(layers[i]));
      }).catch(()=>{
        // A cached manifest may outlive its hashed page. Retry just the
        // requested layers using the original, stable PNG paths.
        for (const index of page.indices) manifest.pageFor.delete(manifest.files[index]);
      }).finally(()=>{ page.pending=null; });
      return page.pending.then(()=>sheet(rel, anim));
    }
    p = load.catch(err => { sheets.delete(key); throw err; });
    sheets.set(key, p);
  }
  return p;
}

// ---- the spec
const pick = (list, id, d) => (list.some(o => o.id === id) ? id : d);
export function defaultSpec() {   // an ordinary man in everyday clothes: the driver every vehicle has until the player makes their own (baked into src/garage/driver-default.js by tools/lpc/default-driver.mjs, run it again after a change here) and where the creator starts
  return { v: 1, body: 'male', old: false, skin: 'olive', eye: 'brown', hair: 'short', hairCol: 'black', beard: 'none', glasses: 'none', hat: 'none', hatCol: 'brown',
    top: 'tshirt', topCol: 'tan', bottom: 'pants', botCol: 'navy', shoes: 'shoes', shoeCol: 'white', scarf: false, chain: false, earring: false, tattoo: false, leather: false };
}
export function cleanSpec(s) {
  const o = manifest.options, d = defaultSpec(); s = s && typeof s === 'object' ? s : {};
  const body = manifest.bodies.includes(s.body) ? s.body : d.body, ok = list => list.filter(x => x.bodies.includes(body)), id = (list, v, def) => pick(ok(list), v, def);
  return { v: 1, body, old: !!s.old, skin: pick(o.skin, s.skin, d.skin), eye: pick(o.eye, s.eye, d.eye), hair: id(o.hair, s.hair, d.hair), hairCol: pick(o.hairCol, s.hairCol, d.hairCol), beard: id(o.beard, s.beard, d.beard),
    glasses: pick(o.glasses, s.glasses, d.glasses), hat: pick(o.hat, s.hat, d.hat), hatCol: pick(o.cloth, s.hatCol, d.hatCol), top: id(o.top, s.top, d.top), topCol: pick(o.cloth, s.topCol, d.topCol),
    bottom: id(o.bottom, s.bottom, d.bottom), botCol: pick(o.cloth, s.botCol, d.botCol), shoes: id(o.shoes, s.shoes, d.shoes), shoeCol: pick(o.cloth, s.shoeCol, d.shoeCol),
    scarf: !!s.scarf, chain: !!s.chain, earring: !!s.earring, tattoo: !!s.tattoo, leather: !!s.leather && /^(long|longpolo)$/.test(id(o.top, s.top, d.top)) };
}
export function randomSpec(rnd = Math.random) {
  const o = manifest.options, one = list => list[Math.floor(rnd() * list.length)], body = rnd() < 0.5 ? 'male' : 'female', ok = list => list.filter(x => x.bodies.includes(body));
  const s = { body, old: rnd() < 0.2, skin: one(o.skin).id, eye: one(o.eye).id, hair: one(ok(o.hair)).id, hairCol: one(o.hairCol).id, beard: body === 'male' && rnd() < 0.4 ? one(ok(o.beard)).id : 'none',
    glasses: rnd() < 0.3 ? one(o.glasses).id : 'none', hat: rnd() < 0.3 ? one(o.hat).id : 'none', hatCol: one(o.cloth).id, top: one(ok(o.top)).id, topCol: one(o.cloth).id, bottom: one(ok(o.bottom)).id, botCol: one(o.cloth).id,
    shoes: one(ok(o.shoes)).id, shoeCol: one(o.cloth).id, scarf: rnd() < 0.12, chain: rnd() < 0.2, earring: rnd() < 0.2, tattoo: rnd() < 0.15, leather: rnd() < 0.15 };
  return cleanSpec(s);
}

// ---- the stack of layers of a spec (the recipe of tools/lpc/cast.mjs, for the options the creator has)
function stackOf(sp) {
  const M = manifest, L = [{ id: 'body/body', mat: { body: sp.skin } }, { id: M.heads[sp.old ? 'old' : 'young'][sp.body], mat: { body: sp.skin, eye: sp.eye } }];
  const opt = (list, id) => manifest.options[list].find(o => o.id === id), X_ = [], push = (list, id, mat) => { for (const l of opt(list, id).layers) L.push({ id: l, mat }); };
  push('bottom', sp.bottom, { cloth: sp.botCol }); push('shoes', sp.shoes, { cloth: sp.shoeCol }); push('top', sp.top, { cloth: sp.topCol });
  if (sp.bottom === 'skirt') for (const l of L) if (l.id.startsWith('feet/boots/')) l.z = 19;   // the generator tucks trousers into boots (boots 25 over legs 20): a skirt goes over them (the owner, 6 December 2026)
  if (sp.hat !== 'fazzoletto') push('hair', sp.hair, { hair: sp.hairCol });
  if (sp.beard !== 'none') push('beard', sp.beard, { hair: sp.hairCol });
  if (sp.beard === 'stubble') X_.push(['stubble']);
  if (sp.scarf) X_.push(['rosaScarf']);
  if (sp.chain) X_.push(['chain']);
  if (sp.leather && /^(long|longpolo)$/.test(sp.top)) X_.push(['leather', 'black']);
  if (sp.tattoo) X_.push(['tattoo', 'arms']);
  if (sp.glasses === 'round') X_.push(['roundGlasses', false]); else if (sp.glasses === 'tortoise') X_.push(['roundGlasses', true]); else if (sp.glasses === 'rect') X_.push(['rectGlasses']);
  if (sp.earring) X_.push(['earring']);
  if (sp.hat === 'coppola') X_.push(['flatCap', sp.hatCol]); else if (sp.hat === 'straw') X_.push(['strawHat', 'tan', 'red']); else if (sp.hat === 'cap') X_.push(['cap', sp.hatCol]);
  else if (sp.hat === 'vigile') X_.push(['peakedCap', 'white', 'navy']); else if (sp.hat === 'fazzoletto') X_.push(['fazzoletto', 'black']);
  return { layers: L, extras: X_ };
}

// ---- compositing, as lib.mjs's composeAnim: parts sorted by their z, recoloured by exact colour match of the base ramp to the chosen one, laid over each other
function recolor(mats, mat) {
  const m = new Map();
  for (const material of mats) {
    const target = mat[material], base = manifest.base[material]; if (!target || !base) continue;
    const src = manifest.pal[material][base].map(h => parseInt(h.slice(1), 16)), dst = manifest.pal[material][target].map(h => parseInt(h.slice(1), 16));
    src.forEach((c, k) => m.set(c, dst[Math.min(k, dst.length - 1)]));
  }
  return m.size ? m : null;
}
// Sort and recolour once per animation, even for a four-step walk.
// The head image and shirt mask used by the accessory painters come from
// the same sorted stack, without rescanning a second and third sheet.
async function partsFor(sp, st, anim) {
  const parts = [], loads = [];
  for (const [order,L] of st.layers.entries()) {
    for (const [n,ly] of manifest.layers[L.id].entries()) {
      const rel = ly.rel[sp.body], load = rel && sheet(rel,anim);
      if (!load) continue;
      loads.push(load.then(({cells,colors}) => {
        const map = recolor(ly.mats,L.mat);
        parts.push({ z: L.z ?? ly.z, n, order, cells,
          colors: map ? colors.map(c => map.get(c) ?? c) : colors,
          head: L.id.includes('heads/human'), shirt: L.id.includes('torso/shirts') });
      }));
    }
  }
  await Promise.all(loads);
  return parts.sort((a,b) => a.z-b.z || a.order-b.order || a.n-b.n);
}
function paint(parts, cell, f, hf, torso) {
  for (const p of parts) {
    const pixels = p.cells[cell];
    for (let i = 0; i < pixels.length; i++) {
      const packed = pixels[i], pixel = packed & 4095, rgb = p.colors[packed >>> 12], j = pixel * 4;
      f[j] = rgb >>> 16; f[j+1] = rgb >>> 8 & 255; f[j+2] = rgb & 255; f[j+3] = 255;
      if (p.head && hf) { hf[j] = f[j]; hf[j+1] = f[j+1]; hf[j+2] = f[j+2]; hf[j+3] = 255; }
      if (p.shirt && torso) torso[pixel] = 1;
    }
  }
}
const rgbKey = c => (c[0] << 16) | (c[1] << 8) | c[2];

// the three directions of one animation frame, with the painted extras on top
function frames(sp, st, parts, idx, dirs = DIRS) {
  const skin = ramp('body', sp.skin), skinSet = new Set(skin.map(rgbKey)), res = {};
  const eyeKeys = new Set(['blue', 'green', 'brown', 'gray'].flatMap(n => ramp('eye', n).map(rgbKey)));   // the glasses are placed from the eyes in the head layer, as on the people of the street (tools/lpc/frames.mjs)
  const extras = st.extras.length > 0;
  const hf = extras && new Uint8ClampedArray(FRAME * FRAME * 4);
  const torso = extras && new Uint8Array(FRAME * FRAME);
  for (const dir of dirs) {
    const f = new Uint8ClampedArray(FRAME * FRAME * 4);
    if (extras) { hf.fill(0); torso.fill(0); }
    paint(parts, idx * DIRS.length + ROW[dir], f, hf, torso);
    const hd = extras && X.bbox(hf);
    if (hd) {
      // the eye row of this head: its topmost white of the eye (the head's middle is too high on the LPC heads, the glasses sat on the fringe)
      let ey;
      for (let y = hd.y0 + Math.round(hd.h * 0.3); y <= hd.y1 && ey === undefined; y++) for (let x = hd.x0; x <= hd.x1; x++) { const i = (y * FRAME + x) * 4; if (hf[i + 3] && hf[i] > 230 && hf[i + 1] > 230 && hf[i + 2] > 230) { ey = y; break; } }
      const A = { hd, dir, ey, eyes: X.eyesOf(hf, hd, dir, eyeKeys), sit: false, torso,
        skinAt: (x, y) => { if (x < 0 || y < 0 || x >= FRAME || y >= FRAME) return false; const i = (y * FRAME + x) * 4; return !!f[i + 3] && skinSet.has((f[i] << 16) | (f[i + 1] << 8) | f[i + 2]); } };
      for (const [kind, ...a] of st.extras) {
        switch (kind) {
          case 'stubble': X.stubble(f, A, skin); break; case 'roundGlasses': X.roundGlasses(f, A, a[0]); break; case 'rectGlasses': X.rectGlasses(f, A); break;
          case 'leather': X.leatherJacket(f, A, a[0]); break; case 'rosaScarf': X.rosaScarf(f, A, 'rosanero', 'black'); break; case 'chain': X.chain(f, A); break;
          case 'tattoo': X.tattoo(f, A, a[0]); break; case 'earring': X.earring(f, A); break;
          case 'flatCap': X.flatCap(f, A, a[0]); break; case 'peakedCap': X.peakedCap(f, A, a[0], a[1]); break; case 'strawHat': X.strawHat(f, A, a[0], a[1]); break; case 'cap': X.dark_cap(f, A, a[0]); break;
          case 'fazzoletto': X.fazzoletto(f, A, a[0]); break;
          default: break;
        }
      }
    }
    res[dir] = f;
  }
  return res;
}

// the CAFUḌḌA swing (src/sciarra/slap.js): wind-up, reach and recovery of the generator's thrust sheet. null when a layer of this person has no such sheet, so nobody swings half dressed
export async function composeSlap(spec) {
  const sp = cleanSpec(spec), st = stackOf(sp);
  if (!st.layers.every(L => manifest.layers[L.id].every(ly => !ly.rel[sp.body] || manifest.fileSet.has(ly.rel[sp.body] + 'thrust')))) return null;
  const parts = await partsFor(sp, st, 'thrust');
  return POSES.thrust.map(i => frames(sp, st, parts, i));
}

// Option tiles and the main menu display only the front-facing portrait.
export async function portrait(spec) {
  const sp = cleanSpec(spec), st = stackOf(sp);
  return frames(sp, st, await partsFor(sp, st, 'idle'), 0, ['front']).front;
}

// everything the screen needs for a spec: the seated person for the lapa (sit sheet, frame 2), and the standing one for the portrait (idle sheet, frame 0)
export async function compose(spec, { includeWalk = false, includeSeat = true } = {}) {
  const sp = cleanSpec(spec), st = stackOf(sp);
  const [seated, standing] = await Promise.all([includeSeat ? partsFor(sp, st, 'sit') : null, partsFor(sp, st, 'idle')]);
  const sit = seated && frames(sp, st, seated, 2), idle = frames(sp, st, standing, 0);
  if (!includeWalk) return { spec: sp, sit, idle };
  // The walk is only asked for when the player gets out on foot, so mid drive: one frame at a time, giving the screen back in between, instead of
  // twelve sheets laid over one another in one go (a frame of 120 ms on the phone test)
  const walk = [], parts = await partsFor(sp, st, 'walk');
  for (const i of POSES.walk) { await new Promise(r => setTimeout(r, 0)); walk.push(frames(sp, st, parts, i)); }
  return { spec: sp, sit, idle, walk };
}
