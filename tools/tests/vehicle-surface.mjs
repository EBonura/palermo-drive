// The surface bake of src/vehicles/surface.js: only a family with a `surface` block gains the `surf` attribute, no triangle is added, and the numbers stay in range.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) { return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, context); } });

const { buildParametricTrafficGeometry, VEHICLE_FAMILIES } = await import('../../src/vehicles/parametric-vehicles.js');
const { bakeOcclusion, bakeShade, SURF, setVehEnv, VEH_ENV, surfTraffic } = await import('../../src/vehicles/surface.js');

const { seatPeople, CREW } = await import('../../src/vehicles/cabin.js');
const seats=[[-.4,.5,.5],[.4,.5,.5],[-.4,.5,-.6],[.4,.5,-.6]];
const matrix=[1,0,0,0,0,1,0,0,0,0,1,0,12,0,30,1];
for(const crew of Object.values(CREW)) for(let id=0; id<128; id++) {
  const occupants=driverOut=>{
    const out=[];
    seatPeople({occupant(...args){out.push(args);}},seats,id,matrix,0,0,1,crew,driverOut);
    return out;
  };
  const aboard=occupants(false);
  assert.ok(aboard.length);
  assert.deepEqual(occupants(true),aboard.slice(1),'only the driver leaves the vehicle');
}

const TRIS = { 'city-micro': [652, 5692], 'modern-hatch': [840, 6296] };   // traffic shell, whole model: includes the current wheel and body revisions
for (const id of Object.keys(TRIS)) {
  const shell = buildParametricTrafficGeometry(id, { lodLevel: 1, shell: true, occupants: false }), whole = buildParametricTrafficGeometry(id, { lodLevel: 0 });
  // the cabin behind the glass (src/vehicles/cabin.js): only in the shell of a family that asks; its glass becomes the pane class, the whole car's does not.
  // Seat backs and floor only. Occupants are supplied separately by the crowd renderer.
  const full = buildParametricTrafficGeometry(id, { lodLevel: 1, shell: true }), asks = !!VEHICLE_FAMILIES[id].surface?.occupants, n = (full.attributes.position.count - shell.attributes.position.count) / 3;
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

// the street the vehicles mirror: no picture, five shared vectors set with the light (zenith + lamps, horizon, road, the sun's direction + strength, its colour)
{ const C = (r, g, b) => ({ r, g, b }), day = { skyZ: C(0.05, 0.2, 0.55), skyH: C(0.4, 0.6, 0.9), envZ: C(0.27, 0.38, 0.5), envH: C(0.68, 0.66, 0.6), envB: C(0.27, 0.21, 0.14), dome: C(0, 0, 0),
    dir: { x: 0.6, y: 0.8, z: 0 }, col: C(1, 0.9, 0.75), sunI: 2.9, lamps: 0 };
  const E = VEH_ENV.value; assert.equal(E.length, 5); assert.ok(!E.some(v => v.isTexture), 'no texture');
  assert.equal(setVehEnv(day), true);
  assert.ok(E[0].z > E[0].x * 1.5 && E[0].w === 0, 'a blue sky overhead, no lamps'); assert.ok(E[1].x + E[1].y + E[1].z > E[0].x + E[0].y + E[0].z, 'the horizon is the lighter');
  assert.ok(E[2].x > E[2].z && E[2].x < E[1].x, 'the road is dark and warm'); assert.deepEqual([E[3].x, E[3].y, E[3].z], [0.6, 0.8, 0]); assert.ok(E[3].w > 3, 'the sun glints');
  const night = { ...day, skyZ: C(0.003, 0.008, 0.04), skyH: C(0.01, 0.025, 0.12), envZ: C(0.01, 0.025, 0.12), envH: C(0.1, 0.05, 0.02), envB: C(0.03, 0.02, 0.012), dome: C(0.58, 0.17, 0.023), col: C(0.5, 0.6, 0.9), sunI: 0.5, lamps: 1 };
  setVehEnv(night); assert.equal(E[0].w, 1, 'the lamps are on'); assert.ok(E[1].x > E[1].z * 2, 'a sodium glow along the horizon'); assert.ok(E[3].w < 0.6, 'the moon is a tenth of the sun');
  // the shader lines go into the traffic's material once, and share the one uniform
  const sh = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: 'uniform float roughness;\nuniform float metalness;\n#include <lights_physical_pars_fragment>\nvoid main() {\n#include <color_fragment>\n#include <opaque_fragment>\n}' };
  surfTraffic(sh); assert.equal(sh.uniforms.uVehEnv, VEH_ENV); assert.ok(!/sampler2D|texture2D/.test(sh.fragmentShader), 'no texture read'); assert.ok(/vehLook\( normal \)/.test(sh.fragmentShader) && /vVehB =/.test(sh.vertexShader)); }
// every family has its cabin now; the delivery van's is the front seats only (no bench: 22 triangles, two seats)
for (const id of Object.keys(VEHICLE_FAMILIES)) assert.ok(VEHICLE_FAMILIES[id].surface?.occupants, id + ': a cabin');
{ const off = buildParametricTrafficGeometry('delivery-minivan', { lodLevel: 1, shell: true, occupants: false }), on = buildParametricTrafficGeometry('delivery-minivan', { lodLevel: 1, shell: true });
  assert.equal(on.attributes.position.count / 3 - off.attributes.position.count / 3, 22, 'the van: two seat backs and the floor'); assert.equal(on.userData.seats.length, 2, 'the van: two seats'); }
// the traffic's own cars (assets/traffic/models.js): a cabin only with withCabins, added after the bake so the outside is shaded as without it; never in the parked ones
globalThis.location ??= { search: '' };   // (src/core/mat-share.js reads the query string at import)
{ const M = await import('../../assets/traffic/models.js'), PM = await import('../../assets/traffic/police-models.js');
  const on = { ...M.withCabins(M.buildModels), ...M.withCabins(PM.buildPoliceModels) }, off = { ...M.buildModels(), ...PM.buildPoliceModels() }, parked = M.buildParkedModels();
  const want = { panda: [28, 4, 0], punto: [28, 4, 0], smart: [22, 2, 0], taxi: [28, 4, M.CREW.driver], van: [22, 2, 0], polizia: [28, 4, M.CREW.law], carab: [28, 4, M.CREW.law] };
  for (const [id, [tris, seats, crew]] of Object.entries(want)) {
    const a = on[id], b = off[id], n = b.attributes.position.count;
    assert.equal(a.attributes.position.count - n, tris * 3, id + ': cabin triangles'); assert.equal(a.userData.seats.length, seats, id + ': seats'); assert.equal(a.userData.crew, crew, id + ': crew');
    assert.ok(!b.userData.seats && !parked[id]?.userData.seats && !(M.buildModel(id) ?? PM.buildPoliceModel(id)).userData.seats, id + ': none without');
    assert.deepEqual(a.attributes.color.array.slice(0, n * 3), b.attributes.color.array, id + ': the outside shaded as before');
    const S = a.attributes.surf.array; let pane = 0; for (let i = 0; i < S.length; i += 2) { if (S[i] === SURF.glass) assert.fail(id + ': glass left'); if (S[i] === SURF.pane) pane++; }
    assert.ok(pane > 0, id + ': panes'); for (const p of a.userData.seats) assert.ok(p.every(Number.isFinite) && p[1] > 0.4 && p[1] < 1.2, id + ': a seat inside the car'); }
  for (const id of ['bus', 'apePick']) {
    assert.equal(on[id].userData.crew, M.CREW.driver);
    assert.ok(on[id].userData.seats.length > 0 && !off[id].userData.seats);
    assert.equal(on[id].attributes.surf.array.filter((v,i) => i % 2 === 0 && v === SURF.occ).length / 3, 22);
  }
  assert.ok(!on.vespa.userData.seats, 'vespa: no cabin'); }
console.log('vehicle-surface: ok');
