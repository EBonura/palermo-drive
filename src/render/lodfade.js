// Time-based dither crossfade between two draws of the same place (a low and a full building, and so on), for materials that were not written for it.
//   Every standard, lambert, phong and basic fragment shader (and the depth ones) gets two uniforms from the alphatest chunks: uFadeM (0 off, 1 in: a pixel stays when uFadeA reaches its Bayer threshold, 2 out: the
//   pixels the other one leaves) and uFadeA. Every material has both at 0, "off" (the ShaderLib patch below), unless it is a clone in play.
//   beginFade(obj, mode) puts a clone of each material of obj in play with the uniforms wired to one shared pair of values (h.a.value, h.m.value) and endFade(h) puts the originals back. Only fading clones compile a discard instruction. Building variants are
//   prepared alongside the solids so disposing a temporary clone does not evict the program. A fade in (mode 1) and a fade out (mode 2) driven with the same a are exact complements: no pixel is drawn by both, none by neither,
//   so there is no z fighting between the two and no transparency sorting. Three frames of a 0.4 s ramp are enough to read as a dissolve; a parked camera never sees one (the ramp ends and the originals return).
import * as THREE from 'three';

const BAYER = `
uniform float uFadeA; uniform float uFadeM;
float fadeBayer(vec2 p) { vec2 q = mod(floor(p), 4.0); float x0 = mod(q.x, 2.0), y0 = mod(q.y, 2.0), x1 = floor(q.x * 0.5), y1 = floor(q.y * 0.5); return (8.0 * y0 + 4.0 * abs(x0 - y0) + 2.0 * y1 + abs(x1 - y1) + 0.5) / 16.0; }
`;
const TEST = `
#ifdef PD_DITHER_LOD
if (uFadeM > 0.5) { float fb = fadeBayer(gl_FragCoord.xy); if (uFadeM < 1.5 ? uFadeA < fb : uFadeA >= fb) discard; }
#endif
`;
if (!THREE.ShaderChunk.alphatest_pars_fragment.includes('uFadeA')) {
  THREE.ShaderChunk.alphatest_pars_fragment += BAYER;
  THREE.ShaderChunk.alphatest_fragment += TEST;
  // A program is shared by every material of the same kind, and three uploads only the uniforms a material has: a material that did not have these two kept drawing with the values the last fading
  // clone had left in the program (a fade's last frame is 'out, 0.9 gone'): the owner's phone saw buildings gone and vans dotted for good. So every built-in shader has both, at 0 (off), for every material
  // that is not a fading clone (the clones swap in their own, shared with their pair).
  for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && !u.uFadeA) { u.uFadeA = { value: 0 }; u.uFadeM = { value: 0 }; } }
}

// Behind the first loading screen nobody sees a fade: everything goes straight to where its fade would end (src/main.js sets it). The dithering clones would ask the driver for programs of their own, and
// throwing one of those away while the driver works through its queue makes WebKit wait for all of it, and lose the context (docs/PERF.md "Shaders nobody waits for").
// hold: after it, until the last clone's program is there, (mesh) => true while the program of this mesh's clones is not (src/render/warm.js twinMissing): its fade starts a moment later, and what is on the
// screen stays until then.
export const UNSEEN = { on: false, hold: null };
export const twinOf = base => pairOf(base).m[0];

export function beginFade(obj, mode, a = { value: 0.001 }) {   // a: the ramp, shared by the two sides of a crossfade
  const h = { a, m: { value: mode }, swaps: [], clones: new Map() };
  if (UNSEEN.on) return h;
  obj.traverse(o => {
    if (!o.isMesh || o.userData.noFade) return;
    const one = base => {
      let c = h.clones.get(base);
      if (!c) {
        c = base.clone();
        const prev = base.onBeforeCompile, key = base.customProgramCacheKey.bind(base);
        c.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); sh.fragmentShader = "#define PD_DITHER_LOD\n" + sh.fragmentShader; sh.uniforms.uFadeA = h.a; sh.uniforms.uFadeM = h.m; };
        if (prev.dnwash) c.onBeforeCompile.dnwash = true;   // already washed (src/environment/daynight.js): not again at its first draw
        c.customProgramCacheKey = () => key() + '|pdDither';
        h.clones.set(base, c);
      }
      return c;
    };
    const was = o.material; h.swaps.push([o, was]);
    o.material = Array.isArray(was) ? was.map(one) : one(was);
  });
  return h;
}
export function endFade(h) {
  if (!h) return;
  for (const [o, was] of h.swaps) o.material = was;
  for (const c of h.clones.values()) c.dispose();
  h.swaps.length = 0; h.clones.clear();
}

// For many small meshes that fade one at a time (the prop cells of src/props/props.js): per material two shared clones, one that dithers in and one that dithers out, whose
// ramp is written by the mesh just before it draws (see fadeStep), so a cell that fades costs a material swap and not a new material.
const pairs = new WeakMap();
function pairOf(base) {
  let p = pairs.get(base);
  if (p) return p;
  p = { a: [{ value: 0.001 }, { value: 0.001 }], m: [null, null] };
  const prev = base.onBeforeCompile, key = base.customProgramCacheKey.bind(base);
  for (let k = 0; k < 2; k++) {
    const c = base.clone(), a = p.a[k], mode = { value: k + 1 };
    c.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); sh.fragmentShader = "#define PD_DITHER_LOD\n" + sh.fragmentShader; sh.uniforms.uFadeA = a; sh.uniforms.uFadeM = mode; };
    if (prev.dnwash) c.onBeforeCompile.dnwash = true;
    c.customProgramCacheKey = () => key() + '|pdDither';
    p.m[k] = c;
  }
  pairs.set(base, p);
  return p;
}
// Keep a linked program alive for building fades between tile swaps.
// Use the same material hook and key as beginFade, without changing the scene.
const prepared = new WeakMap();
export function prepareBuildingFade(o, prepare) {
  if (!o.isMesh || o.userData.noFade) return;
  const was = o.material;
  const one = base => {
    let m = prepared.get(base);
    if (!m) {
      m = pairOf(base).m[0];
      prepared.set(base, m);
      base.addEventListener('dispose', () => m.dispose());
    }
    return m;
  };
  o.material = Array.isArray(was) ? was.map(one) : one(was);
  try { prepare(o); } finally { o.material = was; }
}
// Only a draw using a shared fade material needs a uniform update.
// Leaving this callback installed on a solid mesh prevents the renderer
// from reusing the preceding draw's material setup.
function applyFade(r, sc, cam, g, mat) {
  const u = this.userData, q = pairs.get(u.fbase);
  if (!q) return;
  const k = mat === q.m[0] ? 0 : mat === q.m[1] ? 1 : -1;
  if (k >= 0) { q.a[k].value = u.fa; mat.uniformsNeedUpdate = true; }
}

// Dedicated main-view pools never return to solid draws. Keep their
// material pair shared and update the phase just before each draw.
export function setViewFade(mesh, incoming, amount) {
  const u = mesh.userData;
  u.fbase ||= mesh.material;
  mesh.material = pairOf(u.fbase).m[incoming ? 0 : 1];
  mesh.onBeforeRender = applyFade;
  u.fa = amount;
}

export function settleFade(im) {
  const u = im.userData;
  if (u.fs === undefined) return;
  im.material = u.fbase;
  u.fs = im.visible ? 1 : 0;
  u.fa = 0.001;
  if (im.onBeforeRender === applyFade) im.onBeforeRender = u.fhook;
}

// Moves a mesh through gone (0) / coming in (2) / solid (1) / going out (3), im.userData.fs, with the ramp in fa. `want` is whether it should be on screen. The caller sets im.visible = (fs !== 0).
export const FREEZE = { a: undefined };
export function fadeStep(im, want, dt, ramp) {
  const u = im.userData;
  if (u.fs === undefined) { u.fs = 0; u.fa = 0.001; u.fbase = im.material; }
  if (u.fs === (want ? 1 : 0) && im.material === u.fbase) return u.fs;
  if (UNSEEN.hold && u.fs < 2 && UNSEEN.hold(im)) return u.fs;
  if (UNSEEN.on) { u.fs = want ? 1 : 0; u.fa = 0.001; im.material = u.fbase; if (im.onBeforeRender === applyFade) im.onBeforeRender = u.fhook; return u.fs; }
  if (want) {
    if (u.fs === 0) { u.fs = 2; u.fa = 0.001; }
    else if (u.fs === 3) { u.fs = 2; u.fa = Math.max(0.001, 1 - u.fa); }
  } else if (u.fs === 2) { u.fs = 3; u.fa = Math.max(0.001, 1 - u.fa); }
  else if (u.fs === 1) { u.fs = 3; u.fa = 0.001; }
  if (u.fs === 2 || u.fs === 3) {
    if (FREEZE.a !== undefined) { u.fa = FREEZE.a; if (u.fs === 3) u.fa = Math.max(0.001, FREEZE.a); }   // (bench stills: tools/bench/fadedemo.mjs holds every cell at one ramp value)
    else u.fa += dt / ramp;
    if (u.fa >= 1) { u.fs = u.fs === 2 ? 1 : 0; u.fa = 0.001; }
  }
  const p = u.fs === 2 || u.fs === 3 ? pairOf(u.fbase) : null;
  im.material = p ? p.m[u.fs === 2 ? 0 : 1] : u.fbase;
  if (p) {
    if (im.onBeforeRender !== applyFade) {
      u.fhook = im.onBeforeRender;
      im.onBeforeRender = applyFade;
    }
  } else if (im.onBeforeRender === applyFade) im.onBeforeRender = u.fhook;
  return u.fs;
}
