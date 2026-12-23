// Shader programs made before anything needs them (docs/PERF.md, "Shader programs compiled during play").
// three.js links a program the first time a material is drawn with a new combination of things (the material, instancing, what the geometry carries, the lights, fog, the shadow receive), and the frame
// waits for it: 70 ms on a laptop in a recording, far more on a phone. The loading screen's renderer.compile(scene) covers what exists then; this covers what arrives later:
//   prepare(obj)   called when a group of meshes is about to join the world (a tile's part, src/city/world.js setPart) or the scene (the scene's add, at once and again a microtask later for the children the builder adds right after):
//                  every material not yet seen on this kind of object gets renderer.compile(mesh, camera, scene) now, which issues the link (in the background with KHR_parallel_shader_compile) instead of at the first draw,
//                  and the same for the shadow pass's depth program of a caster (three makes a MeshDepthMaterial of its own for each combination of side, map, alpha test and instancing)
//   warmDepth()    the depth programs the street always needs, once, while the loading screen is up
// Nothing here changes what is drawn: the programs are the ones the first draw would have made (same material, same object, same scene for the lights and fog; the depth ones with a render target set, as the shadow pass has).
// A material is looked at once per kind of object (a WeakMap of sets), so a tile whose materials are all known costs one walk over its meshes.
import * as THREE from 'three';
import { prepareBuildingFade, twinOf } from './lodfade.js';
import { raisedMaterial } from '../roads/streets.js';
import { pedaloMaterial } from '../jobs/pedalo-material.js';
import { surfStreet } from './city-surface.js';
import { concreteStandIn, wallStandIn } from '../walls/wall-tex.js';

export function createWarm({ renderer, scene, camera, prewash, programs }) {   // prewash(mesh): src/environment/daynight.js, what a material gets at its first draw before its program is chosen
  let seen = new WeakMap();
  const depthMats = new Map(), keep = [];   // material > the kinds of object already compiled with it; depth variant key > its MeshDepthMaterial (kept, so the programs stay cached)
  const stats = { main: 0, depth: 0, ms: 0, busy: 0 };   // busy: inside a compile of ours (tools/perf/shaders.mjs reads it to tell a program linked ahead from one linked at its first draw)
  globalThis.__pdWarm = stats;
  let rt = null, on = true;
  const SHADOW_SIDE = [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide];   // three: shadowSide[FrontSide] = BackSide, and so on
  const kind = o => {
    const g = o.geometry, a = g && g.attributes;
    return (o.isInstancedMesh ? 1 : 0) | (o.instanceColor ? 2 : 0) | (o.receiveShadow ? 4 : 0) | (o.isSkinnedMesh ? 8 : 0) | (a && a.normal ? 16 : 0) | (a && a.color ? 32 : 0) | (a && a.uv ? 64 : 0) | (a && a.uv1 ? 128 : 0) | (a && a.tangent ? 256 : 0)
      | (g && g.morphAttributes && g.morphAttributes.position ? 512 : 0) | (o.isPoints ? 1024 : 0) | (o.isLine ? 2048 : 0) | (o.isSprite ? 4096 : 0) | (o.isBatchedMesh ? 8192 : 0);
  };
  const ok = o => o.isMesh || o.isPoints || o.isLine || o.isSprite;

  // the shadow pass renders to a target and without the scene (so without its fog), and both are part of a program's key (colour space, tone mapping, fogExp2, fog bit): the depth ones are compiled the same way
  function inShadowPass(fn) {
    const prev = renderer.getRenderTarget(), fog = scene.fog;
    if (!rt) rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    renderer.setRenderTarget(rt); scene.fog = null;
    try { fn(); } finally { scene.fog = fog; renderer.setRenderTarget(prev); }
  }
  function compile(o) { stats.busy++; try { renderer.compile(o, camera, scene); } finally { stats.busy--; } }
  // The programs asked for ahead of time are kept apart (programs.behind): a draw does not wait for them, until something that is drawn needs one.
  const behind = programs.behind;
  let ahead_ = false;   // inside drip: what is linked now is for later
  const claim = m => { if (behind.size && !ahead_ && m) for (const p of renderer.properties.get(m).programs?.values() || []) behind.delete(p); };
  const claimAll = o => { for (const m of [].concat(o.material || [])) { claim(m); if (behind.size && o.castShadow) claim(o.customDepthMaterial || depthMats.get(depthKey(o, m))); } };
  function depthKey(o, m) {
    if (m.displacementMap || m.alphaMap || m.alphaToCoverage || (m.clippingPlanes && m.clippingPlanes.length) || o.isBatchedMesh || o.isPoints || o.isLine || o.isSprite) return -1;
    const side = m.shadowSide !== null && m.shadowSide !== undefined ? m.shadowSide : SHADOW_SIDE[m.side];
    return side | (m.map ? 4 : 0) | (m.map && m.alphaTest > 0 ? 8 : 0) | (o.isInstancedMesh ? 16 : 0) | (o.instanceColor ? 32 : 0) | (o.isSkinnedMesh ? 64 : 0);
  }
  function depth(o, m) {
    if (!renderer.shadowMap.enabled || !o.castShadow || !m.visible) return;
    const k = depthKey(o, m); if (k < 0) return;
    // A caster with a shadow material of its own (turning wheels, a horse's legs, instanced ones): that material, set up as three's shadow pass will set it.
    const own = o.customDepthMaterial;
    if (own) {
      let set = seen.get(own); if (!set) seen.set(own, set = new Set());
      if (set.has(k)) return; set.add(k);
      own.side = k & 3; own.map = m.map; own.alphaMap = m.alphaMap; own.alphaTest = m.alphaTest;
      const mat = o.material; o.material = own;
      try { inShadowPass(() => compile(o)); stats.depth++; } catch (e) { /* the first draw will do it */ } finally { o.material = mat; }
      return;
    }
    if (depthMats.has(k)) return;
    const d = new THREE.MeshDepthMaterial(); depthMats.set(k, d);
    d.side = k & 3; d.map = m.map; d.alphaTest = m.alphaTest;
    const mat = o.material; o.material = d;
    try { inShadowPass(() => compile(o)); stats.depth++; } catch (e) { /* the first draw will do it */ } finally { o.material = mat; }
  }

  // Is any material of this mesh new as this kind of object? Then it is noted as seen, given its last touches (prewash), and its programs are to be asked for.
  function isFresh(o) {
    if (!on || !ok(o) || !o.material) return false;
    claimAll(o);
    const k = kind(o); let fresh = false;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) { let set = seen.get(m); if (!set) seen.set(m, set = new Set()); if (!set.has(k)) { set.add(k); fresh = true; } }
    if (fresh && prewash) prewash(o);
    return fresh;
  }
  const depths = o => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) depth(o, m); claimAll(o); };
  function prepareOne(o) {   // one node of what prepare walks (src/city/world.js place() calls it a slice at a time, so a tile's part is not prepared in one frame)
    const t0 = performance.now();
    if (!isFresh(o)) return;   // every material of this mesh has been through here as this kind of object
    try { compile(o); stats.main++; } catch (e) { /* the first draw will do it */ }
    depths(o);
    stats.ms += performance.now() - t0;
  }
  // Many meshes at once, in the order given. renderer.compile walks the whole scene for its lights each time it is called, so all of them go in one call: it is handed something whose walk visits these
  // meshes and nothing else, and none of them changes parent. Always finished before it returns: what a mission adds can be drawn in that very frame.
  function compileAll(list) {
    if (!list.length) return;
    const t0 = performance.now();
    try { compile({ traverse(f) { for (const o of list) f(o); }, traverseVisible() {} }); stats.main += list.length; }
    catch (e) { for (const o of list) try { compile(o); stats.main++; } catch (e) { /* the first draw will do it */ } }   // one of them cannot be compiled: each by itself, so the others still are
    for (const o of list) depths(o);
    stats.ms += performance.now() - t0;
  }
  function prepare(root) {
    if (!on || !root) return;
    const list = [];
    root.traverse(o => { if (holding && hidden(o)) putOff(o); else if (isFresh(o)) list.push(o); });
    compileAll(list);
  }

  // What the first picture cannot show waits for its turn: the loading screen lifts on the programs of what is visible, and the others (the cockpit, the player on foot, the rain, the places reached later) are
  // asked for from the moment the driver has room, and are kept apart (programs.behind), so nothing that is drawn waits for them (src/render/programs-ready.js).
  // Play starts behind a transition, and that waits for the last of them (hooks.programsReady). docs/PERF.md "Shaders the first picture does not need".
  // The dithered twins of the buildings' and the props' materials come first (fades), and first of all the one a fade is waiting for (twinMissing).
  const later = [], fades = [], soonest = [];
  let holding = false;
  const unseen = o => !o.visible && !o.userData.showsInDraw;   // showsInDraw: what decides inside the draw whether it shows (src/vehicles/shell.js)
  const hidden = o => { for (let q = o; q; q = q.parent) if (unseen(q)) return true; return false; };
// What waits may be thrown away before its turn. Not being in the scene says nothing: the props are drawn by shared batches, and the meshes they come from never join it.
  const thrown = new WeakSet(), throwAway = e => { thrown.add(e.target); };
  const wait = o => { for (const m of [].concat(o.material || [])) m.addEventListener('dispose', throwAway); return o; };
  const alive = o => ![].concat(o.material || []).some(m => thrown.has(m));
  // true when it asked the driver for something: a material may have been through here meanwhile, or share its program with one that has
  function prepareNow(o) {
    if (!isFresh(o)) return false;
    const n = renderer.info.programs.length;
    try { compile(o); stats.main++; } catch (e) { /* the first draw will do it */ }
    depths(o);
    return renderer.info.programs.length !== n;
  }
  const queued = new WeakSet();
  function putOff(o) { if (!queued.has(o) && ok(o) && o.material) { queued.add(o); later.push({ o: wait(o), ask: () => prepareNow(o) }); } }
  function fadeNow(o) { let asked = false; prepareBuildingFade(o, x => { asked = prepareNow(x); }); return asked; }
  function twinMissing(o) {
    if (!o.isMesh || o.userData.noFade) return false;
    const k = kind(o);
    for (const m of [].concat(o.material)) {
      const twin = twinOf(m);
      if (!seen.get(twin)?.has(k)) { if (fades[0] !== o) fades.unshift(wait(o)); return true; }
      for (const p of renderer.properties.get(twin).programs?.values() || []) if (!p.isReady()) return true;
    }
    return false;
  }
  function prepareFade(o) { if (holding) fades.push(wait(o)); else fadeNow(o); }
  function first() {   // instead of renderer.compile(scene), with ahead() for whatever becomes visible before the screen lifts
    holding = true;
    prepare(scene);
  }
  // After the lift, once a frame and before its draw: the next ones, a few at a time (ATONCE: one by one the driver has nothing to do in parallel, and a player who taps at once waited longer than before);
  // all of them behind a cover (covered). What becomes visible before its program is there is claimed, and the answer is true: the frame must not be drawn before the driver has finished.
  // A job with draw set draws by itself: only behind a cover, and only when every program is there.
  const ATONCE = 12, DRIVING = 4;
  let asked = [];   // what is being linked for later: { o, programs }
  function ask(o, fn) {
    const n = new Set(renderer.info.programs);
    ahead_ = true;
    try { fn(); } finally { ahead_ = false; }
    const made = renderer.info.programs.filter(p => !n.has(p));
    for (const p of made) behind.add(p);
    if (made.length) asked.push({ o, made });
  }
  function drip(covered, driving, loading = false) {   // loading: the screen is still up, and what is asked for here does not keep it there
    holding = loading;
    let shown = false;
    for (let i = later.length; i--;) { const { o } = later[i]; if (o && !hidden(o)) { const [job] = later.splice(i, 1); if (alive(o) && job.ask()) shown = true; } }
    asked = asked.filter(({ o, made }) => {
      if (made.every(p => !renderer.info.programs.includes(p) || p.isReady())) { for (const p of made) behind.delete(p); return false; }
      if (!o || hidden(o)) return true;
      for (const p of made) behind.delete(p);
      shown = true;
      return false;
    });
    const limit = covered ? 1 : driving ? DRIVING : ATONCE, room = () => programs.unfinished() < limit;   // the driver always has something to do, never a long queue in front of what is wanted next
    while (soonest.length) {   // the cockpit: a drive may start in it, so the cover waits for it
      if (soonest[0].draw && !(covered && programs.allReady())) break;
      ask(null, soonest.shift().ask);
    }
    while (fades.length && room()) { const o = fades.shift(); if (alive(o)) ask(null, () => fadeNow(o)); }
    while (later.length && room()) {
      const { o, ask: fn } = later.shift();
      if (!o || alive(o)) ask(o, fn);
    }
    return shown;
  }

  // The programs that only a few places need, linked while the loading screen is up instead of in the middle of a drive: a phone without KHR_parallel_shader_compile stops for a third of a second at each
  // (24 Nov 2026: every phone of a Device Farm run froze 270 to 390 ms 30 m into a drive from the Quattro Canti, where a pub's sign first joins the scene). A program is shared by every material with the same
  // parameters on the same kind of mesh, so a stand-in with those parameters makes it: nothing of these is ever drawn. The list is what tools/perf/shaders.mjs still finds linked after loading on a tour of
  // the city; a material with a shader of its own (the sea boats' tint) is its module's to warm and is not here.
  function warmLate() {
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1, 1), geoC = new THREE.PlaneGeometry(1, 1); geoC.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3));
    // The club's sign supplies positions and UVs only. Three includes
    // the presence of normals in the program key even for unlit meshes.
    const sign = geo.clone();
    sign.deleteAttribute('normal');
    const boat = geoC.clone();
    boat.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(4), 1));
    const concrete = geoC.clone();
    concrete.setAttribute('aConc', new THREE.BufferAttribute(new Float32Array(16), 4));
    const S = THREE.MeshStandardMaterial, B = THREE.MeshBasicMaterial;
    const median = new S({ map: tex, vertexColors: true, roughness: 0.95 });
    surfStreet(median, 'median', 2);
    const list = [
      // The club frontage streams in on Viale Regione. Its railing is
      // alpha tested and Three links both faces of the transparent sign.
      [new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.3, side: THREE.DoubleSide }), geo, false],
      [new B({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), sign, false],
      [concreteStandIn(), concrete, true],
      [median, geoC, true],
      [new S({ map: tex, vertexColors: true, alphaTest: 0.5 }), geoC, true],  // Crispi monument
      // Cross into or out of Mondello without linking the other pavement shader.
      [raisedMaterial(false), geoC, true],
      [raisedMaterial(true), geoC, true],
      [new S({ map: tex, transparent: true, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0 }), geo, false],
      [pedaloMaterial(), boat, false, true],  // Mondello boats and buoys, always drawn with instance colours
      [new S({ map: tex, vertexColors: true, side: THREE.DoubleSide }), geoC, true],                                   // a landmark's tiled or painted surface (Porta Nuova's majolica)
      [new S({ map: tex, transparent: true }), geo, false],                                                          // a pub front's painted sign
      [new S({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0 }), geo, false],                 // and its lit one
      [new B({ map: tex, transparent: true, opacity: 0, fog: false, blending: THREE.AdditiveBlending, depthWrite: false }), geo, false],   // its pool of light on the pavement
      [new B({ map: tex, side: THREE.DoubleSide, toneMapped: false }), geo, false],                                  // a banner that keeps its own colours
      [new S({ transparent: true, opacity: 0.82 }), geoC, false],                                                    // the glass of a bridge's or tunnel's fittings
      [new B({ vertexColors: true, side: THREE.DoubleSide }), geoC, false],                                          // and their unlit parts
    ];
    // the walls' own program (src/walls/wall-tex.js wallMaterial): a tile mesh (it receives shadows) and the flying chunks (instanced, with colours), first drawn 17 to 20 s into a drive with the first tile that has a wall
    const geoW = new THREE.PlaneGeometry(1, 1); geoW.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3)); geoW.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(8), 2)); geoW.setAttribute('aLayer', new THREE.BufferAttribute(new Float32Array(4), 1)); geoW.deleteAttribute('uv');
    const wm = wallStandIn(); list.push([wm, geoW, true]); list.push([wm, geoW, false, true]);
    const t0 = performance.now();
    for (const [m, g, rs, inst] of list) later.push({ ask: () => { const n = renderer.info.programs.length, o = inst ? new THREE.InstancedMesh(g, m, 1) : new THREE.Mesh(g, m); if (inst) o.setColorAt(0, new THREE.Color(1, 1, 1)); o.receiveShadow = rs; if (prewash) prewash(o); try { compile(o); stats.late = (stats.late || 0) + 1; } catch (e) { /* the first draw will do it */ } keep.push(m); return renderer.info.programs.length !== n; } });
    keep.push(tex, geo, geoC, geoW, boat, concrete, sign); stats.ms += performance.now() - t0;
  }

  // the depth programs every street needs: a caster with a map and with a cut-out map, one-sided and two-sided
  function warmDepth() {
    const geo = new THREE.PlaneGeometry(1, 1), tex = new THREE.Texture(), mats = [];
    for (const side of [THREE.FrontSide, THREE.DoubleSide]) for (const inst of [false]) for (const mode of ['map', 'cutout']) {   // the ones the recordings showed first; instanced and map-less casters are warmed as they arrive (prepare)
      const m = new THREE.MeshStandardMaterial({ side, map: mode === 'plain' ? null : tex, alphaTest: mode === 'cutout' ? 0.5 : 0 });
      const o = inst ? new THREE.InstancedMesh(geo, m, 1) : new THREE.Mesh(geo, m);
      o.castShadow = true; depth(o, m); mats.push(m);
    }
    // The first tram brings an untextured instanced shadow caster.
    const plain = new THREE.MeshStandardMaterial();
    const tram = new THREE.InstancedMesh(geo, plain, 1);
    tram.castShadow = true; depth(tram, plain); mats.push(plain);
    // Custom depth shaders are excluded from the generic depth cache.
    // One representative per shared motion shader covers every tier.
    if (renderer.shadowMap.enabled) for (const name of ['traffic_carrozzaTour','traffic_panda']) {
      const mesh=scene.getObjectByName(name);
      if (!mesh?.customDepthMaterial) continue;
      const paint=mesh.material;
      mesh.material=mesh.customDepthMaterial;
      mesh.material.side=SHADOW_SIDE[paint.side];
      try { inShadowPass(() => compile(mesh)); stats.depth++; }
      finally { mesh.material=paint; }
    }
    keep.push(geo, tex, ...mats);
  }

  // the scene's add: what is added is looked at at once (a mission that adds its meshes inside the frame is drawn in that very frame) and again in a microtask, for the children a builder adds to a group right after adding the group
  const add = scene.add;
  scene.add = function (...objs) {
    const r = add.apply(this, objs);
    for (const o of objs) prepare(o);
    queueMicrotask(() => { for (const o of objs) prepare(o); });
    return r;
  };
  // What the next draw of the scene would link in the middle of itself: a mesh that got its material, its instance colours or a new version of its material after it joined. Asked for here,
  // behind the loading screen, so that the draw can wait for all of them (src/render/programs-ready.js).
  function ahead() {
    if (!on) return;
    const list = [], checked = new Set();   // checked: a material's version is put right by the compile at the end, so it is asked about once
    const look = (o, off) => {
      off ||= holding && unseen(o);
      for (const c of o.children) look(c, off);
      if (!ok(o) || !o.material) return;
      if (off) return putOff(o);   // it may have joined a group, hidden, after the first look
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (checked.has(m)) continue;
        checked.add(m);
        const p = renderer.properties.get(m);
        if (p.currentProgram && p.__version !== m.version) seen.delete(m);
      }
      if (isFresh(o)) list.push(o);
    };
    look(scene, false);
    compileAll(list);
  }
  // after a lost context every program is gone: look at everything again
  function again() {
    seen = new WeakMap(); depthMats.clear(); keep.length = 0; rt = null;
    later.length = 0; holding = false; for (const o of fades.splice(0)) fadeNow(o);
    prepare(scene); warmDepth(); warmLate(); for (const j of [...later.splice(0), ...soonest.splice(0)]) j.ask();
  }
  return { prepare, prepareOne, warmDepth, warmLate, first, drip, twinMissing, askAhead: fn => ask(null, fn), claim: root => root.traverse(o => { if (o.material) claimAll(o); }), soon: job => soonest.push(job), prepareFade, get soonLeft() { return soonest.length; }, get fadesLeft() { return fades.length; }, ahead, again, stats, get seen() { return seen; }, kind, off() { on = false; } };
}
