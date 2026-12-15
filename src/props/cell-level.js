import { fadeStep } from '../render/lodfade.js';

const LOD_FADE = 8;   // m: hysteresis of a level of a tree (once on it stays on this much past its edge), and LOD_RAMP s: the time a level takes to dither in
const LOD_RAMP = 0.4;
const FADE_HY = 6;   // m: a prop cell that is on screen stays on this much past its distance (it dithers in and out over LOD_RAMP: src/render/lodfade.js fadeStep)
// Tree levels share a sphere. Make one decision for all of them so two
// adjacent levels cannot both claim the hysteresis band indefinitely.
function visibility(row, visible) {
  const im = row.mesh;
  if (im.visible === visible) return;
  im.visible = visible;
  if (row.words) {
    const slot = row.slot, bit = 1 << (slot & 31);
    if (visible) row.words[slot >>> 5] |= bit;
    else row.words[slot >>> 5] &= ~bit;
  }
}

function updateTree(row, levels, d, dt) {
  // Switch up immediately on approach. Only retreat gets a margin.
  let target = null;
  for (const im of levels) {
    const level = im._cellLevel;
    if (d >= level.min && d < level.max + (im.userData.want ? LOD_FADE : 0)) {
      target = im;
      break;
    }
  }
  // Keep the last solid model while the replacement dithers in. A quick
  // reversal can reuse that solid model without restarting its fade.
  if (target && target.userData.a < 1) {
    const u = target.userData;
    u.a = Math.min(1, u.a + dt / LOD_RAMP);
    lodSet(target,u);
  }
  const fading = !!target && target.userData.a < 1;
  row.lo = target ? target._cellLevel.min : levels[levels.length-1]._cellLevel.max;
  row.hi = target ? target._cellLevel.max + LOD_FADE : Infinity;
  for (const im of levels) {
    const u = im.userData;
    u.seen = true;
    u.want = im === target;
    const show = u.want || (fading && im.visible && u.a === 1);
    if (!show && u.a !== .001) {
      u.a = .001;
      if (u.base) { im.material.dispose(); im.material = u.base; u.base = null; }
    }
    visibility(im._cellLevel, show);
    if (u.shadowd) {
      im.castShadow = d < u.shadowd;
      if (im.castShadow) row.hi = Math.min(row.hi, u.shadowd);
      else row.lo = Math.max(row.lo, u.shadowd);
    }
  }
  if (fading) row.lo = row.hi = 0;
  row.fading = fading;
  return fading;
}
function lodSet(im, u) {
  if (u.a >= 1) { if (u.base) { im.material.dispose(); im.material = u.base; u.base = null; } return; }
  if (!u.base) { u.base = im.material; const c = u.base.clone(); c.onBeforeCompile = u.base.onBeforeCompile; c.customProgramCacheKey = u.base.customProgramCacheKey; c.userData = { lodA: { value: u.a } }; im.material = c; }
  im.material.userData.lodA.value = u.a;
}

export const transitioning = (im, u) => u.fs === 2 || u.fs === 3 || !!im._cellLevel?.fading;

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
  if (u.sib && !u.dith) return updateTree(row, u.sib, d, dt);
  u.seen = true;
  if (u.sib) {
    const margin = u.want ? LOD_FADE : 0;
    u.want = d >= min - margin && d < max + margin;
    visibility(row, fadeStep(im, u.want, dt, LOD_RAMP) !== 0);
  } else if (noFade) visibility(row, d >= min && d < max);
  else visibility(row, fadeStep(im, d >= min && d < max + (u.fs ? FADE_HY : 0), dt, LOD_RAMP) !== 0);
  if (u.shadowd) im.castShadow = d < u.shadowd;

  const active = transitioning(im, u);
  row.lo = row.hi = 0;
  if (active) return true;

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
