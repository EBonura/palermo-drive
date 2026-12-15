// All the frames (direction x pose, 64x64) of one person: LPC layers composed, then our painted extras on top.
// Poses: 0 idle, 1-4 walk (run for the runners), 5 a drink held, 6 sitting on the ground, 7 sitting and sipping (for the riders of the monopattini and the vespas, who cannot sit on the ground, 7 is the ride pose).
// The dancers (DANCE_CAST of assets/peds/sprites.js) have three more poses, 5, 6 and 7, each a frame of the source's own animations (DANCE_FRAME): emote 3 (both arms up, a leap), spellcast 5 (both arms out) and spellcast 6 (both arms raised).
import { composeAnim, frameOf, ramp, plainFile, loadSheet, FRAME, ROW } from './lib.mjs';
import * as X from './extras.mjs';
const DIRS = ['back', 'left', 'front'], WALKF = [1, 3, 5, 7], DANCE_FRAME = [['emote', 2], ['spellcast', 4], ['spellcast', 5]], RIDE_FRAME = { front: ['spellcast', 6], back: ['spellcast', 6], left: ['thrust', 5] };   // the ride pose, as the owner chose it per direction, each a frame of the source's own animations (frames are counted from 1 in talk, from 0 here): front and back spellcast 7, the side thrust 6
const isHead = id => /heads\/human/.test(id), isTorso = id => /torso\/(shirts|aprons)/.test(id) && !/sleeves\/torso_clothes_shortsleeves2/.test(id);
const rgbKey = c => (c[0] << 16) | (c[1] << 8) | c[2];
async function chairFrame(variant, dir, idx, part) {
  const file = await plainFile(`body/wheelchair/adult/${part}/${variant}.png`); if (!file) return null; const sh = await loadSheet(file); return frameOf(sh, 'wheelchair', dir, idx % (sh.w / FRAME));
}
const under = (f, bg) => { if (!bg) return; for (let i = 0; i < FRAME * FRAME; i++) if (!f[i * 4 + 3] && bg[i * 4 + 3]) { f[i * 4] = bg[i * 4]; f[i * 4 + 1] = bg[i * 4 + 1]; f[i * 4 + 2] = bg[i * 4 + 2]; f[i * 4 + 3] = 255; } };
const over = (f, fg) => { if (!fg) return; for (let i = 0; i < FRAME * FRAME; i++) if (fg[i * 4 + 3]) { f[i * 4] = fg[i * 4]; f[i * 4 + 1] = fg[i * 4 + 1]; f[i * 4 + 2] = fg[i * 4 + 2]; f[i * 4 + 3] = 255; } };

export async function personFrames(P, want) {   // want: { drink, sit, ride } which optional poses to make
  const used = [], frames = {}, sheets = {}, filming = P.extras.some(e => e[0] === 'filming'), anims = ['walk', 'idle', 'sit'].concat(P.run ? ['run'] : []).concat(filming ? ['thrust'] : []).concat(want.ride ? ['spellcast', 'thrust'] : []).concat(want.dance ? ['spellcast', 'emote'] : []).concat(want.extra && !filming ? ['thrust'] : []);   // filming: he stands in a frame of the source's own thrust animation, where one arm is drawn reaching forward with the hand closed (assets/peds/lpc/extras.js filming)
  const subs = { head: P.layers.filter(l => isHead(l.id)), torso: P.layers.filter(l => isTorso(l.id)) }, subSheets = {};
  if (P.layers.length) for (const a of anims) { sheets[a] = await composeAnim(P, a); if (sheets[a]) used.push(...sheets[a].used); for (const k of ['head', 'torso']) subSheets[k + a] = subs[k].length ? await composeAnim({ body: P.body, layers: subs[k] }, a) : null; }
  const eyeKeys = new Set(['blue', 'green', 'brown', 'gray'].flatMap(n => ramp('eye', n).map(rgbKey)));   // every colour an eye can have in the head layer (an elderly head keeps the generator's blue): the glasses are placed from them
  const skinRamp = P.layers.length ? ramp('body', P.skinName).map(rgbKey) : [], skinSet = new Set(skinRamp), skinRGB = P.layers.length ? ramp('body', P.skinName) : [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const poses = [0, 1, 2, 3, 4].concat(want.drink || want.extra ? [5] : []).concat(want.sit ? (want.drink ? [6, 7] : [6]) : []).concat(want.ride ? [7] : []).concat(want.dance ? [5, 6, 7] : []);   // pose 7 (sitting and sipping) only for those who hold a drink
  for (const dir of DIRS) for (const pose of poses) {
    let anim, idx;
    if (P.chair) { anim = 'sit'; idx = 2; } else if (want.ride && pose === 7) { [anim, idx] = RIDE_FRAME[dir]; } else if (want.dance && pose >= 5) { [anim, idx] = DANCE_FRAME[pose - 5]; } else if (pose === 0) { anim = filming ? 'thrust' : 'idle'; idx = filming ? 5 : 0; } else if (pose <= 4) { anim = P.run ? 'run' : 'walk'; idx = WALKF[pose - 1]; } else if (pose === 5 && want.extra) { anim = 'thrust'; idx = want.extra === 'film' ? 5 : 3; } else if (pose === 5) { anim = 'idle'; idx = 1; } else if (pose === 6) { anim = 'sit'; idx = 1; } else { anim = 'sit'; idx = 0; }
    const f = P.layers.length ? frameOf(sheets[anim], anim, dir, idx) : new Uint8ClampedArray(FRAME * FRAME * 4);
    const headF = P.layers.length ? frameOf(subSheets['head' + anim], anim, dir, idx) : null, hd = headF ? X.bbox(headF) : null;
    if (hd) {
      const A = { hd, dir, eyes: X.eyesOf(headF, hd, dir, eyeKeys), sit: pose === 7 && !want.ride && !want.dance, torso: subSheets['torso' + anim] ? X.maskOf(frameOf(subSheets['torso' + anim], anim, dir, idx)) : new Uint8Array(FRAME * FRAME), skinAt: (x, y) => { if (x < 0 || y < 0 || x >= FRAME || y >= FRAME) return false; const i = (y * FRAME + x) * 4; return f[i + 3] && skinSet.has((f[i] << 16) | (f[i + 1] << 8) | f[i + 2]); }, bodyMask: X.maskOf(f) };
      const hands = X.handsOf(f, A, hd.y1 + 6, hd.y1 + 34), sipPose = pose === 5 || pose === 7;
      if (want.extra === 'film' && pose === 5) X.filming(f, A, skinRGB);   // the phone of the street's FILM reaction; point is the arm out mid-thrust (sprites.js EXTRA_POSE)
      for (const [kind, ...a] of P.extras) {
        switch (kind) {
          case 'stubble': X.stubble(f, A, skinRGB); break; case 'roundGlasses': X.roundGlasses(f, A, a[1]); break; case 'rectGlasses': X.rectGlasses(f, A); break;
          case 'print': X.bandPrint(f, A, a[0], a[1], a[2]); break; case 'suit': X.suitFront(f, A, a[0]); break; case 'leather': X.leatherJacket(f, A, a[0], a[1], a[2]); break; case 'patches': X.patches(f, A); break;
          case 'rosaScarf': X.rosaScarf(f, A, a[0] || 'rosanero', a[1] || 'black'); break; case 'bandolier': X.bandolier(f, A, a[0]); break; case 'chain': X.chain(f, A); break; case 'stripe': X.stripe(f, A); break;
          case 'tattoo': X.tattoo(f, A, a[0], a[1]); break; case 'rip': X.ripKnees(f, A, skinRGB); break; case 'earring': X.earring(f, A); break; case 'hoops': X.hoops(f, A); break; case 'chestInk': X.chestInk(f, A); break; case 'wandererFace': X.wandererFace(f, A, skinRGB); break; case 'filming': if (pose === 0) X.filming(f, A, skinRGB); break;
          case 'backpack': X.backpack(f, A, a[0]); break; case 'bib': X.bib(f, A, a[0]); break; case 'rag': X.rag(f, A, a[0]); break;
          case 'wrench': { const w = hands.l; X.wrench(f, w.x, w.y, (dir === 'left' ? -1 : 1) * (pose === 5 ? 2.3 : 1)); break; }
          case 'hold': { const hd2 = a[2] === 'r' ? hands.r : hands.l; if (pose >= 6) break; const x = hd2.x, y = hd2.y; if (a[0] === 'bag') X.bag(f, x, y + 1, a[1]); else if (a[0] === 'purse') X.purse(f, x, y + 1, a[1]); else if (a[0] === 'briefcase') X.briefcase(f, x, y + 1, a[1]); else if (a[0] === 'helmet') X.helmetHand(f, x, y - 2, a[1]); else if (a[0] === 'phone') X.phone(f, x, y - 2); break; }
          case 'drink': { const hnd = dir === 'left' || dir === 'right' ? hands.l : hands.r; if (sipPose) X.sip(f, A, hnd, skinRGB, a[0], a[1], want.glass); else if (a[0] === 'glass') (want.glass || X.glass)(f, hnd.x, hnd.y, a[1]); else X.bottle(f, hnd.x, hnd.y, a[1]); break; }
          case 'dog': X.dog(f, A, a[0], pose); break; case 'stroller': X.stroller(f, A, a[0], a[1]); break;
          case 'shades': X.shades(f, A); break; case 'trilby': X.trilby(f, A, a[0], a[1]); break; case 'beanie': X.beanie(f, A, a[0], a[1]); break; case 'varsity': X.varsity(f, A, a[0]); break; case 'trackTop': X.trackTop(f, A); break; case 'hoodie': X.hoodie(f, A, a[0]); break; case 'greyStreaks': X.greyStreaks(f, A, a[0], a[1]); break;   // the Shakalab crew
          case 'fazzoletto': X.fazzoletto(f, A, a[0]); break; case 'flatCap': X.flatCap(f, A, a[0]); break; case 'topHat': X.topHat(f, A, a[0]); break; case 'cheer': X.cheer(f, A, skinRGB); break; case 'peakedCap': X.peakedCap(f, A, a[0], a[1]); break; case 'strawHat': X.strawHat(f, A, a[0], a[1]); break; case 'towel': if (pose >= 6) X.towel(f, A, a[0], a[1]); break; case 'helmet': X.helmet(f, A, a[0]); break; case 'cap': X.dark_cap(f, A, a[0], !a[1]); break;
          default: break;
        }
      }
    }
    for (const [kind, ...a] of P.extras) if (kind === 'wheelchair') { const ci = pose >= 1 && pose <= 4 ? pose & 1 : 0; under(f, await chairFrame(a[0], dir, ci, 'background')); over(f, await chairFrame(a[0], dir, ci, 'foreground')); }
    if (pose >= 6 && !want.ride && !want.dance) { f.copyWithin(0, FRAME * 2 * 4); f.fill(0, FRAME * (FRAME - 2) * 4); }   // sitting figures are drawn 2 pixels low in the LPC sheets: lift them to the same ground line
    frames[dir + pose] = f;
  }
  return { frames, used };
}
// two people in one cell (the couples): the second walks out of step
export function mergePair(fa, fb, dx = 6) {
  const out = {};
  for (const k of Object.keys(fa)) { const a = fa[k], b = fb[k] || fb[k.replace(/\d$/, '0')], o = new Uint8ClampedArray(a.length); for (const [src, sh] of [[a, -dx], [b, dx]]) for (let y = 0; y < FRAME; y++) for (let x = 0; x < FRAME; x++) { const sx = x - sh; if (sx < 0 || sx >= FRAME) continue; const i = (y * FRAME + sx) * 4; if (src[i + 3]) { const j = (y * FRAME + x) * 4; o[j] = src[i]; o[j + 1] = src[i + 1]; o[j + 2] = src[i + 2]; o[j + 3] = 255; } } out[k] = o; }
  return out;
}
export const swapPose = p => (p === 1 ? 3 : p === 2 ? 4 : p === 3 ? 1 : p === 4 ? 2 : p);
