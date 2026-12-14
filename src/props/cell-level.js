import { fadeStep } from '../render/lodfade.js';

const LOD_FADE = 8;   // m: hysteresis of a level of a tree (once on it stays on this much past its edge), and LOD_RAMP s: the time a level takes to dither in
const LOD_RAMP = 0.4;
const FADE_HY = 6;   // m: a prop cell that is on screen stays on this much past its distance (it dithers in and out over LOD_RAMP: src/render/lodfade.js fadeStep)
// The levels of a tree cell (full, lo, lo2: the meshes of u.sib) change by distance with a margin (LOD_FADE) so a camera that hovers on an edge does not flicker, and the one that comes in is
// dithered in over LOD_RAMP seconds (its material is a clone with its own uLodA while it fades, src/props/tree-detail.js) while the one that goes out stays solid until it is done: a parked camera never sees
// a half faded tree.
function lodStep(im, u, w, dt) {
  u.want = w;
  if (u.dith) { im.visible = fadeStep(im, w, dt, LOD_RAMP) !== 0; return; }   // the props' levels dither into each other (src/render/lodfade.js: the same fade the cells use); the trees' materials do their own (tree-detail.js)
  let hold = false;
  if (w) { if (u.a < 1) { u.a = Math.min(1, u.a + dt / LOD_RAMP); lodSet(im, u); } }
  else { for (const s of u.sib) if (s !== im && s.userData.want && s.userData.a < 1) hold = true; if (!hold && u.a !== 0.001) { u.a = 0.001; if (u.base) { im.material.dispose(); im.material = u.base; u.base = null; } } }
  im.visible = w || hold;
}
function lodSet(im, u) {
  if (u.a >= 1) { if (u.base) { im.material.dispose(); im.material = u.base; u.base = null; } return; }
  if (!u.base) { u.base = im.material; const c = u.base.clone(); c.onBeforeCompile = u.base.onBeforeCompile; c.customProgramCacheKey = u.base.customProgramCacheKey; c.userData = { lodA: { value: u.a } }; im.material = c; }
  im.material.userData.lodA.value = u.a;
}

export const transitioning = (im, u) => u.fs === 2 || u.fs === 3 ||
    (u.sib && !u.dith && ((u.a > 0.001 && u.a < 1) || (im.visible && !u.want)));

// Limits are fixed at installation. Store the interval in which the next
// visit would keep the same level and shadow state. Empty during fades.
export function cellLevel(mesh) {
  const u = mesh.userData;
  const row = { mesh, min: u.mind ?? -Infinity, max: u.maxd, lo: 0, hi: 0, words: null, slot: 0 };
  mesh._cellLevel = row;
  return row;
}

export function updateLevel(row, d, dt, noFade) {
  const { mesh: im, min, max } = row, u = im.userData;
  const wasVisible = im.visible;
  u.seen = true;
  if (u.sib) {
    const margin = u.want ? LOD_FADE : 0;
    lodStep(im, u, d >= min - margin && d < max + margin, dt);
  } else if (noFade) im.visible = d >= min && d < max;
  else im.visible = fadeStep(im, d >= min && d < max + (u.fs ? FADE_HY : 0), dt, LOD_RAMP) !== 0;
  // The main view assigns slots during each scene rebuild. Keep a fading
  // level in the list until its last visible frame, including sibling holds.
  if (row.words && im.visible !== wasVisible) {
    const slot = row.slot, bit = 1 << (slot & 31);
    if (im.visible) row.words[slot >>> 5] |= bit;
    else row.words[slot >>> 5] &= ~bit;
  }
  if (u.shadowd) im.castShadow = d < u.shadowd;

  const active = transitioning(im, u);
  row.lo = row.hi = 0;
  // Even a hidden tree level can be held on as its sibling fades in.
  if (active || (u.sib && !u.dith && (!u.want || u.a < 1))) return active;

  const margin = im.visible ? (u.sib ? LOD_FADE : noFade ? 0 : FADE_HY) : 0;
  if (im.visible) {
    row.lo = min - (u.sib ? margin : 0);
    row.hi = max + margin;
  } else if (d < min) {
    row.lo = -Infinity;
    row.hi = min;
  } else {
    row.lo = max;
    row.hi = Infinity;
  }
  if (u.shadowd) {
    if (im.castShadow) row.hi = Math.min(row.hi, u.shadowd);
    else row.lo = Math.max(row.lo, u.shadowd);
  }
  return false;
}
