// The surface bake of src/vehicles/surface.js: only a family with a `surface` block gains the `surf` attribute, no triangle is added, and the numbers stay in range.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) { return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, context); } });

const { buildParametricTrafficGeometry, VEHICLE_FAMILIES } = await import('../../src/vehicles/parametric-vehicles.js');
const { bakeOcclusion, bakeShade, SURF, setVehEnv, VEH_ENV, ENV_W, ENV_H, envU } = await import('../../src/vehicles/surface.js');

const TRIS = { 'city-micro': [640, 5680], 'modern-hatch': [706, 6162] };   // traffic shell, whole model: as before the surfaces
for (const id of Object.keys(TRIS)) {
  const shell = buildParametricTrafficGeometry(id, { lodLevel: 1, shell: true, occupants: false }), whole = buildParametricTrafficGeometry(id, { lodLevel: 0 });
  // the cabin behind the glass (src/vehicles/cabin.js): only in the shell of a family that asks; its glass becomes the pane class, the whole car's does not.
  // Seat backs and a floor and NOBODY: the people are sprites (src/pedestrians.js occupant) at geometry.userData.seats, never triangles.
  const full = buildParametricTrafficGeometry(id, { lodLevel: 1, shell: true }), asks = !!VEHICLE_FAMILIES[id].surface?.occupants, n = full.attributes.position.count / 3 - TRIS[id][0];
  assert.equal(n, asks ? 28 : 0, id + ': ' + n + ' triangles of cabin');
  assert.equal(!!full.userData.seats, asks, id + ': seats only with a cabin'); assert.ok(!shell.userData.seats && !whole.userData.seats);
  if (asks) { const S = full.attributes.surf.array, T = full.attributes.tint.array, C = full.attributes.color.array, by = {};
    for (let i = 0; i < T.length; i++) { const c = S[i * 2]; by[c] = (by[c] || 0) + 1; if (c >= SURF.occ) { assert.equal(c, SURF.occ, 'no class beyond the seats: nobody is modelled'); assert.equal(T[i], 0); assert.equal(S[i * 2 + 1], 0); assert.ok(Math.max(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]) < 0.2, 'dark: seats and floor, no skin'); } }
    assert.ok(!by[SURF.glass] && by[SURF.pane] > 0 && by[SURF.occ] === 28 * 3, id + ': panes, seats and floor');
    assert.equal(Object.keys(SURF).length, SURF.occ + 1);
    assert.equal(full.userData.seats.length, 4); for (const p of full.userData.seats) assert.ok(p.length === 3 && p.every(Number.isFinite) && p[1] > 0.4 && p[1] < 0.9, 'a seat inside the car');
    assert.ok(![...whole.attributes.surf.array].some((c, i) => i % 2 === 0 && c >= SURF.pane), id + ': the whole car has neither'); }
  assert.deepEqual([shell.attributes.position.count / 3, whole.attributes.position.count / 3], TRIS[id], id + ': triangles');
  assert.equal(!!shell.attributes.surf, !!VEHICLE_FAMILIES[id].surface, id + ': surf only with a surface block');
  for (const g of [shell, whole]) {
    for (const v of g.attributes.color.array) assert.ok(v >= 0 && v <= 1.0001, id + ': colour in range');
    if (!g.attributes.surf) continue;
    const S = g.attributes.surf.array, T = g.attributes.tint.array, seen = new Set();
    for (let i = 0; i < T.length; i++) {
      const c = S[i * 2]; seen.add(c);
      assert.ok(Number.isInteger(c) && c > 0 && c < SURF.pane, 'a class of SURF');
      assert.equal(c === SURF.paint, T[i] === 1, 'the tinted vertices are the paint');
      assert.ok(S[i * 2 + 1] <= 1 && Number.isFinite(S[i * 2 + 1]), 'wear at most 1');
    }
    for (const k of ['paint', 'glass', 'plastic', 'head', 'tail', 'amber', 'steel', 'sidewall']) assert.ok(seen.has(SURF[k]), id + ': has ' + k);
  }
}

// a floor under a lid: the floor's middle is shut in, the lid's top is open
const quad = (y, s, up) => { const a = [-s, y, -s], b = [s, y, -s], c = [s, y, s], d = [-s, y, s], t = up ? [a, c, b, a, d, c] : [a, b, c, a, c, d]; return t.flat(); };
const pos = new Float32Array([...quad(0.5, 0.05, true), ...quad(0.62, 0.5, true)]), nor = new Float32Array(36); for (let i = 1; i < 36; i += 3) nor[i] = 1;
const occ = bakeOcclusion(pos, nor, { cell: 0.05 });
assert.ok(occ[0] > 0.5, 'under the lid: occluded (' + occ[0] + ')'); assert.ok(occ[6] < 0.05, 'on the lid: open (' + occ[6] + ')');
const { dark, wear } = bakeShade(pos, nor, { ao: 0.5, grad: 0, dust: 0.4, dustTop: 0.55, fade: 0 });
assert.ok(dark[0] > 0.25 && dark[6] < 0.03 && wear[6] < 0 && wear[0] > 0, 'dark and wear follow');

// the family's bright trim is the chrome class, and none of it is paint
{ const g = buildParametricTrafficGeometry('city-micro', { lodLevel: 1, shell: true, occupants: false }), S = g.attributes.surf.array, T = g.attributes.tint.array; let n = 0;
  for (let i = 0; i < T.length; i++) if (S[i * 2] === SURF.chrome) { n++; assert.equal(T[i], 0); }
  assert.ok(n > 0 && VEHICLE_FAMILIES['city-micro'].surface.chrome.length, 'chrome trim'); }
// age: more wear on the paint, never beyond 1; what faces the sky is the lightest
{ const a = bakeShade(pos, nor, { ao: 0, grad: 0, dust: 0, fade: 0, age: 0 }), b = bakeShade(pos, nor, { ao: 0, grad: 0, dust: 0, fade: 0, age: 1 });
  assert.ok(b.wear.every((w, i) => w >= Math.max(a.wear[i], 0) && w <= 1) && b.wear.some(w => w > 0.1), 'age wears'); assert.ok(a.dark.every(d => d === 0), 'a face to the sky is not darkened');
  const side = new Float32Array(36); for (let i = 0; i < 36; i += 3) side[i] = 1;
  assert.ok(bakeShade(pos, side, { ao: 0, grad: 0, dust: 0, top: 0.2 }).dark.every(d => Math.abs(d - 0.2) < 1e-6), 'a flank is'); }

// the street the vehicles mirror: 64 by 32 texels, repainted only when the hour has changed enough to see
{ const C = (r, g, b) => ({ r, g, b }), day = { skyZ: C(0.05, 0.2, 0.55), skyH: C(0.4, 0.6, 0.9), envZ: C(0.27, 0.38, 0.5), envH: C(0.68, 0.66, 0.6), envB: C(0.27, 0.21, 0.14), dome: C(0, 0, 0),
    dir: { x: 0.6, y: 0.8, z: 0, dot(o) { return this.x * o.x + this.y * o.y + this.z * o.z; } }, col: C(1, 0.9, 0.75), sunI: 2.9, lamps: 0 };
  const D = VEH_ENV.value.image.data, at = (x, y) => [...D.slice((x + y * ENV_W) * 4, (x + y * ENV_W) * 4 + 4)];
  assert.equal(D.length, ENV_W * ENV_H * 4); assert.equal(VEH_ENV.value.generateMipmaps, false);
  assert.equal(setVehEnv(day, 10), true); const v = VEH_ENV.value.version;
  assert.equal(setVehEnv(day, 20), false, 'nothing changed: not repainted'); assert.equal(VEH_ENV.value.version, v);
  const sx = Math.floor(envU(0.6, 0) * ENV_W), sy = Math.floor((0.8 * 0.5 + 0.5) * ENV_H);
  assert.equal(at(sx, sy)[3], 255, 'the sun shines over white'); assert.ok(at(5, ENV_H - 1)[2] > at(5, ENV_H - 1)[0] * 1.5, 'a blue sky overhead'); assert.ok(at(5, 2)[3] === 0 && at(5, 2)[0] > at(5, 2)[2], 'the road underneath');
  let lit = 0; for (let i = 3; i < D.length; i += 4) if (D[i] > 200) lit++; assert.equal(lit, 4, 'by day only the sun');
  const night = { ...day, skyZ: C(0.003, 0.008, 0.04), skyH: C(0.01, 0.025, 0.12), envZ: C(0.01, 0.025, 0.12), envH: C(0.1, 0.05, 0.02), envB: C(0.03, 0.02, 0.012), dome: C(0.58, 0.17, 0.023), col: C(0.5, 0.6, 0.9), sunI: 0.5, lamps: 1 };
  assert.equal(setVehEnv(night, 10.1), false, 'not twice in a moment'); assert.equal(setVehEnv(night, 21), true);
  let lamps = 0; for (let i = 0; i < D.length; i += 4) if (D[i + 3] > 200 && D[i] > 200 && D[i + 2] < 120) lamps++; assert.ok(lamps >= 3, 'sodium lamps after dark: ' + lamps);
  const cols = new Set(); for (let i = 0; i < D.length; i += 4) cols.add(D[i] << 16 | D[i + 1] << 8 | D[i + 2]); assert.ok(cols.size < 64, 'few colours: ' + cols.size); }
console.log('vehicle-surface: ok');
