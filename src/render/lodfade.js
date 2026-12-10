// Time-based dither crossfade between two draws of the same place (a low and a full building, and so on), for materials that were not written for it.
//   Every standard, lambert, phong and basic fragment shader (and the depth ones) gets two uniforms from the alphatest chunks: uFadeM (0 off, 1 in: a pixel stays when uFadeA reaches its Bayer threshold, 2 out: the
//   pixels the other one leaves) and uFadeA. A material that never heard of them has both at 0, which is "off", so nothing changes for it and its program is the one it always had.
//   beginFade(obj, mode) puts a clone of each material of obj in play with the uniforms wired to one shared pair of values (h.a.value, h.m.value) and endFade(h) puts the originals back. The clones carry the same
//   program key as their originals, so no program is compiled for a fade. A fade in (mode 1) and a fade out (mode 2) driven with the same a are exact complements: no pixel is drawn by both, none by neither,
//   so there is no z fighting between the two and no transparency sorting. Three frames of a 0.4 s ramp are enough to read as a dissolve; a parked camera never sees one (the ramp ends and the originals return).
import * as THREE from 'three';

const BAYER = `
uniform float uFadeA; uniform float uFadeM;
float fadeBayer(vec2 p) { vec2 q = mod(floor(p), 4.0); float x0 = mod(q.x, 2.0), y0 = mod(q.y, 2.0), x1 = floor(q.x * 0.5), y1 = floor(q.y * 0.5); return (8.0 * y0 + 4.0 * abs(x0 - y0) + 2.0 * y1 + abs(x1 - y1) + 0.5) / 16.0; }
`;
const TEST = `
if (uFadeM > 0.5) { float fb = fadeBayer(gl_FragCoord.xy); if (uFadeM < 1.5 ? uFadeA < fb : uFadeA >= fb) discard; }
`;
if (!THREE.ShaderChunk.alphatest_pars_fragment.includes('uFadeA')) {
  THREE.ShaderChunk.alphatest_pars_fragment += BAYER;
  THREE.ShaderChunk.alphatest_fragment += TEST;
}

export function beginFade(obj, mode, a = { value: 0.001 }) {   // a: the ramp, shared by the two sides of a crossfade
  const h = { a, m: { value: mode }, swaps: [], clones: new Map() };
  obj.traverse(o => {
    if (!o.isMesh || o.userData.noFade) return;
    const one = base => {
      let c = h.clones.get(base);
      if (!c) {
        c = base.clone();
        const prev = base.onBeforeCompile, key = base.customProgramCacheKey.bind(base);
        c.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); sh.uniforms.uFadeA = h.a; sh.uniforms.uFadeM = h.m; };
        if (prev.dnwash) c.onBeforeCompile.dnwash = true;   // already washed (src/environment/daynight.js): not again at its first draw
        c.customProgramCacheKey = key;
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
