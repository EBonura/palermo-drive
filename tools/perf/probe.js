// Injected at document start by tools/perf/gpucost.mjs into the WKWebView of tools/perf/wk.swift (window.__PROBE, the run's plan, is prepended).
// It owns the frame loop: the game's animation callbacks run from here, and after each one a 1-pixel readPixels waits until the GPU has finished
// the frame, so `tot` is the whole frame (game code, WebKit's GPU process, the GPU itself). At a raised pixel ratio the GPU is what is left to wait for.
// Each variant is measured against the base in alternating blocks (A B A B ...) in the same page and at the same instant of the clock, so drift
// and the load of the machine cancel out as far as they can.
(() => {
  const P = window.__PROBE || {}, post = o => window.webkit.messageHandlers.probe.postMessage(typeof o === 'string' ? o : JSON.stringify(o));
  window.__probePost = post;
  // ---------- silence: no audio context ever runs, no media element ever plays
  for (const k of ['AudioContext', 'webkitAudioContext']) {
    const A = window[k]; if (!A) continue;
    window[k] = class extends A { constructor(...a) { super(...a); super.suspend(); } resume() { return Promise.resolve(); } };
  }
  HTMLMediaElement.prototype.play = function () { this.muted = true; return Promise.resolve(); };
  // ---------- the context: attribute overrides, GL call counting
  let gl = null;
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attr) {
    if (type === 'webgl2' && this.id === 'view') { attr = { ...(attr || {}), ...(P.attr || {}) }; const c = gc.call(this, type, attr); gl = c; window.__gl = c; return c; }
    return gc.call(this, type, attr);
  };
  const counts = {}; let counting = false, beforeDraw = null, onDraw = null;
  const GLP = WebGL2RenderingContext.prototype;
  for (const k of Object.getOwnPropertyNames(GLP)) {
    const d = Object.getOwnPropertyDescriptor(GLP, k); if (typeof d.value !== 'function') continue;
    const f = d.value, dr = k.startsWith('draw');
    GLP[k] = function (...a) { if (counting) counts[k] = (counts[k] || 0) + 1; if (dr && beforeDraw) beforeDraw(this); if (dr && onDraw) onDraw(k, a); return f.apply(this, a); };
  }
  // ---------- the frame loop
  const raf = window.requestAnimationFrame.bind(window);
  let cbs = [], id = 0, sync = false, last = null, waiters = [], rep = 1;   // rep: the frame drawn this many times over, so the GPU's share outgrows the CPU's (they overlap)
  window.requestAnimationFrame = cb => { cbs.push([++id, cb]); return id; };
  const caf = window.cancelAnimationFrame.bind(window);
  window.cancelAnimationFrame = h => { cbs = cbs.filter(c => c[0] !== h); };
  const px = new Uint8Array(4);
  function tick(t) {
    raf(tick);
    const run = cbs; cbs = [];
    const t0 = performance.now();
    for (const [, cb] of run) { try { cb(t0); } catch (e) { post({ error: String(e && e.stack || e).slice(0, 400) }); } }
    if (rep > 1 && G && G.renderer) for (let i = 1; i < rep; i++) G.renderer.render(G.scene, G.camera);
    const t1 = performance.now();
    if (sync && gl) {
      const fb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
    }
    const t2 = performance.now();
    last = { js: t1 - t0, wait: t2 - t1, tot: (t2 - t0) / rep, at: t0 };
    const w = waiters; waiters = []; for (const r of w) r(last);
  }
  raf(tick);
  const ce = console.error.bind(console); console.error = (...a) => { post({ error: 'console ' + a.map(String).join(' ').slice(0, 600) }); ce(...a); };
  addEventListener('webglcontextlost', e => post({ error: 'webgl context lost' }), true);
  addEventListener('error', e => post({ error: String(e.message).slice(0, 300) }));
  addEventListener('unhandledrejection', e => post({ error: 'rejection ' + String(e.reason && e.reason.stack || e.reason).slice(0, 300) }));
  const frame = () => new Promise(r => waiters.push(r));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  const q25 = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 2]; };
  // WebKit rounds performance.now() to whole milliseconds: a mean over many frames (the top and bottom 15 % dropped) resolves what a median cannot
  const tmean = a => { const s = [...a].sort((x, y) => x - y), c = Math.floor(s.length * 0.15), t = s.slice(c, s.length - c); return t.reduce((x, y) => x + y, 0) / t.length; };
  async function sample(n) { const a = []; for (let i = 0; i < n; i++) a.push(await frame()); return { tot: tmean(a.map(f => f.tot)), lo: q25(a.map(f => f.tot)), js: tmean(a.map(f => f.js)), wait: tmean(a.map(f => f.wait)) }; }

  // ---------- what can be switched off, one at a time (only for measuring: several of these change the picture)
  let G, THREE, R, S;
  const mats = () => { const m = new Set(); S.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(x => m.add(x)); }); return [...m]; };
  const recompile = () => mats().forEach(m => { m.needsUpdate = true; });
  // a shader variant for every material at once: the cache key gets a suffix and the shader text a patch, so switching back reuses the base programs
  function patchAll(tag, fn, only) {
    const undo = [];
    for (const m of mats()) {
      if (only && !only(m)) continue;
      const ob = m.onBeforeCompile, ck = m.customProgramCacheKey, own = Object.prototype.hasOwnProperty;
      const hadOb = own.call(m, 'onBeforeCompile'), hadCk = own.call(m, 'customProgramCacheKey');
      m.onBeforeCompile = function (sh, r) { ob.call(this, sh, r); fn(sh, m); }; m.onBeforeCompile.dnwash = ob.dnwash;   // (the night wash is in there already: src/environment/daynight.js must not add it again)
      m.customProgramCacheKey = function () { return ck.call(this) + '|' + tag; };
      m.needsUpdate = true;
      undo.push(() => { if (hadOb) m.onBeforeCompile = ob; else delete m.onBeforeCompile; if (hadCk) m.customProgramCacheKey = ck; else delete m.customProgramCacheKey; m.needsUpdate = true; });
    }
    return () => undo.forEach(f => f());
  }
  const setMat = (pred, key, val) => { const undo = []; for (const m of mats()) if (pred(m)) { const v = m[key]; m[key] = val; m.needsUpdate = true; undo.push(() => { m[key] = v; m.needsUpdate = true; }); } return () => undo.forEach(f => f()); };
  const hide = pred => { const hid = []; S.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible && pred(o)) { o.visible = false; hid.push(o); } }); return () => hid.forEach(o => { o.visible = true; }); };
  const hold = pred => { const hid = []; S.traverse(o => { if (o.visible && pred(o)) { Object.defineProperty(o, 'visible', { get() { return false; }, set() {}, configurable: true }); hid.push(o); } }); return () => hid.forEach(o => { delete o.visible; o.visible = true; }); };   // hide, for an object whose own update shows it again every frame
  const matOf = o => Array.isArray(o.material) ? o.material[0] : o.material;
  const VARIANTS = {
    unindexedScrub: () => {
      const original = new Map(), expanded = new Map();
      S.traverse(o => {
        if (o.name !== 'prop_spr' || !o.geometry?.index) return;
        const g = o.geometry;
        if (!expanded.has(g)) expanded.set(g, g.toNonIndexed());
        original.set(o, g);
        o.geometry = expanded.get(g);
      });
      return () => {
        for (const [o, g] of original) o.geometry = g;
        for (const g of expanded.values()) g.dispose();
      };
    },
    wholetraffic: () => {
      const models = [];
      S.traverse(o => {
        if (o.frustumCulled && o.name.startsWith('traffic_') && o.userData.viewMaterial) {
          models.push(o); o.frustumCulled = false;
        }
      });
      return () => { for (const o of models) o.frustumCulled = true; };
    },
    sh0: () => { R.shadowMap.enabled = false; recompile(); return () => { R.shadowMap.enabled = true; recompile(); }; },
    shpass0: () => { R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false; return () => { R.shadowMap.autoUpdate = true; }; },
    blit0: () => { const b = gl.blitFramebuffer; gl.blitFramebuffer = function (...a) { if (a[8] & gl.DEPTH_BUFFER_BIT) return; return b.apply(this, a); }; return () => { gl.blitFramebuffer = b; }; },   // the cached shadow map's copy into the live one (src/render/engine-lean.js), skipped
    shtap1: () => patchAll('tap1', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <shadowmap_pars_fragment>', THREE.ShaderChunk.shadowmap_pars_fragment.replace(/float getShadow\(([^)]*)\) \{/, 'float getShadow($1) { return texture( shadowMap, vec3( (shadowCoord.xyz / shadowCoord.w).xy, (shadowCoord.z / shadowCoord.w) + shadowBias ) ); }\nfloat getShadowFull($1) {')); }),
    gate: () => patchAll('gate', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', window.__gateChunk(THREE.ShaderChunk.lights_fragment_begin, true)); }),
    gatevis: () => patchAll('gatevis', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', window.__gateChunk(THREE.ShaderChunk.lights_fragment_begin, false)); }),
    vogel: () => patchAll('vogel', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <shadowmap_pars_fragment>', window.__vogelChunk(THREE.ShaderChunk.shadowmap_pars_fragment)); }),
    srgb: () => patchAll('srgb', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <colorspace_pars_fragment>', window.__srgbChunk(THREE.ShaderChunk.colorspace_pars_fragment)); }),
    out0: () => patchAll('out0', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <colorspace_fragment>', ''); }),
    sprite1: () => patchAll('sprite1', sh => { sh.fragmentShader = sh.fragmentShader.replace('vec4 cf = texture2D(mapFar, vUvF), cn = texture2D(mapNear, vUvN);\n        vec4 c = vNear > 0.5 ? cn : cf;', 'vec4 c = vNear > 0.5 ? texture2D(mapNear, vUvN) : texture2D(mapFar, vUvF);'); }, m => m.uniforms && m.uniforms.mapNear),
    unweld: () => { const U = []; S.traverse(o => { if (o.isMesh && o.geometry?.index && /^(street_|landmarks-|low_roofs)|:/.test(o.name) && o.geometry.attributes.position?.array) { const g = o.geometry; U.push([o, g]); o.geometry = g.toNonIndexed(); o.geometry.drawRange = g.drawRange; } }); return () => U.forEach(([o, g]) => { o.geometry.dispose(); o.geometry = g; }); },   // the shared vertices of src/core/core.js weld() undone
    farFaces: () => { G.world.wholeFarCity = true; return () => { G.world.wholeFarCity = false; }; },
    wholeCells: () => {
      const l = G.lean, trees = l.wholeTrees, vehicles = l.wholeVehicles;
      l.wholeTrees = l.wholeVehicles = true;
      return () => { l.wholeTrees = trees; l.wholeVehicles = vehicles; };
    },
    whole: () => { G.lean.wholeParts = true; return () => { G.lean.wholeParts = false; }; },
    order0: () => { R.setOpaqueSort(null); return () => R.setOpaqueSort(window.__lean.cutoutsLast); },   // three's own opaque order: the cut-outs among the solid draws by material id, as before src/render/engine-lean.js put them last (not with ?lean=...,sort)
    // the draw path's parts (src/render/engine-lean.js, ?draw=), one off or all three: the old path for the same instant
    tree0: () => { G.lean.draw.tree = false; return () => { G.lean.draw.tree = true; }; },
    quick0: () => { G.lean.draw.quick = false; return () => { G.lean.draw.quick = true; }; },
    first0: () => { G.lean.draw.first = false; return () => { G.lean.draw.first = true; }; },
    depth0: () => { const flip = v => { G.lean.draw.depth = v; S.traverse(o => { if (o.isInstancedMesh && o.castShadow) { if (!v && o.customDepthMaterial && o.customDepthMaterial.isMeshDepthMaterial) o.customDepthMaterial = undefined; } }); const l = G.lean.debug.leaves()[0]; if (l) l.matrixWorldNeedsUpdate = true; }; flip(false); return () => flip(true); },   // three's one depth material for instanced casters too; a leaf marked moved makes the cached shadow map be drawn again
    uni0: () => { G.lean.draw.uni = false; return () => { G.lean.draw.uni = true; }; },
    draw0: () => { const d = G.lean.draw; d.tree = d.quick = d.uni = d.first = false; return () => { d.tree = d.quick = d.uni = d.first = true; }; },
    same: () => () => {},   // nothing changed: what two draws of the same instant differ by on their own
    ibl1: () => patchAll('ibl1', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', 'vec3 iblRadiance; if ( material.roughness >= 0.8 ) iblRadiance = iblIrradiance / PI; else iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );')); }),
    envfit: () => { const L = []; S.traverse(o => { if (o.isLightProbe) { L.push(o); o.visible = false; } }); const u = patchAll('envfit', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', window.__shade.CHUNKS0.lights_fragment_maps); }); return () => { L.forEach(o => { o.visible = true; }); u(); }; },   // the sky reflection as cube map lookups again (src/render/shading.js)
    sprfull: () => { const U = []; S.traverse(o => { const u = o.material?.uniforms?.uBoxOn; if (u && !U.includes(u)) { U.push(u); u.value = 0; } }); return () => U.forEach(u => { u.value = 1; }); },   // the crowd's quads at the whole cell again
    lamps0: () => { const L = []; S.traverse(o => { if ((o.isPointLight || o.isSpotLight) && o.visible) { o.visible = false; L.push(o); } }); return () => L.forEach(o => { o.visible = true; }); },
    wash0: () => { let nk = null; for (const m of mats()) { const u = R.properties.get(m).uniforms; if (u && u.uNightK) { nk = u.uNightK; break; } } if (!nk) return () => {}; const v = nk.value, x0 = v.x; Object.defineProperty(v, 'x', { get() { return 0; }, set() {}, configurable: true }); return () => { delete v.x; v.x = x0; }; },   // the night wash of src/environment/daynight.js skipped by its uniform branch
    csh0: () => { let cl = null; for (const m of mats()) { const u = R.properties.get(m).uniforms; if (u && u.uCloudL) { cl = u.uCloudL; break; } } if (!cl) return () => {}; const v = cl.value, z0 = v.z; Object.defineProperty(v, 'z', { get() { return 0; }, set() {}, configurable: true }); return () => { delete v.z; v.z = z0; }; },   // the clouds' shadows (src/environment/clouds.js) skipped by their uniform branch
    clouds0: () => hold(o => o.name === 'clouds'),   // the cloud puffs (src/environment/clouds.js), their shadows left on
    rain0: () => hold(o => o.name === 'rain'),       // the rain streaks (src/environment/weather.js)
    skyfbm: () => { let u = null; S.traverse(o => { const c = o.material?.uniforms?.cloudCoverage; if (c && o.material.uniforms.uWx) u = c; }); if (!u) return () => {}; const v = u.value; u.value = 0.4; return () => { u.value = v; }; },   // the Sky addon's own painted clouds back on (what the dome cost before src/environment/clouds.js)
    wet0: () => { let w = null; for (const m of mats()) { const u = R.properties.get(m).uniforms; if (u && u.uWet) { w = u.uWet; break; } } if (!w) return () => {}; const v = w.value; Object.defineProperty(w, 'value', { get() { return 0; }, set() {}, configurable: true }); return () => { delete w.value; w.value = v; }; },   // the wet ground of src/environment/weather.js skipped by its uniform branch
    cloudcull0: () => { const c = G.clouds; if (!c || !c.setCull) return () => {}; c.setCull(false); c.update(0); return () => { c.setCull(true); c.update(0); }; },   // every cloud's puffs written, not only those in view (src/environment/clouds.js). The update in between also paints a little of the shadows' next picture: one diff in twenty or so catches the swap
    lhold0: () => { const d = G.dayNight; if (!d || !d.setLightHold) return () => {}; d.setLightHold(false); return () => d.setLightHold(true); },   // the dark lights' uniforms sent every frame again (src/environment/daynight.js)
    cloudquad: () => { const c = G.clouds; if (!c || !c.setTight) return () => {}; c.setTight(false); return () => c.setTight(true); },   // every cloud puff as its whole quad, not the octagon round its lobes cut at the base (src/environment/clouds.js)
    // the cuts of the 11 November pass put back as they were, for measuring them and for checking that they change no pixel
    darklights: () => patchAll('darklights', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin).replace(/(point|spot)Light\.color != vec3\( 0\.0 \)/g, 'true'); }),   // the lamp lights and headlight worked out for every pixel while they are dark, as three.js has them (src/render/shading.js)
    cshall: () => patchAll('cshall', sh => { sh.fragmentShader = sh.fragmentShader.replace(/if \( lightOn && uCloudL\.z > 0\.0 && sunSh > 0\.0 \)/, 'if ( uCloudL.z > 0.0 )'); }, m => R.properties.get(m).uniforms?.uCloudL),   // the clouds' shadow looked up on every lit pixel, also where the sun does not reach (src/environment/daynight.js)
    wash2: () => patchAll('wash2', sh => { sh.fragmentShader = sh.fragmentShader.replace(/vec3 lf;[^\n]*\n[^\n]*\n\s*else lf = texture2D\(uLampTex, cu\)\.rgb;/, 'vec3 lf = texture2D(uLampTex, cu).rgb, lw = texture2D(uLampWin, wpos.xz * uLampWinK.z).rgb;\n      if (any(lessThan(cu, vec2(0.0))) || any(greaterThan(cu, vec2(1.0)))) lf = lw * (1.0 - smoothstep(uLampWinK.w * 0.88, uLampWinK.w, max(wd.x, wd.y)));'); }, m => R.properties.get(m).uniforms?.uNightK),   // both lamp fields looked up on every pixel of the night wash (src/environment/daynight.js)
    washbox: () => {   // the flood loop of the night wash only on walls inside the box round the floodlights, and each disc only within its radius (exact; what src/environment/daynight.js does since this pass, so only for measuring the tree before it, which had uFlood as a uniform)
      let fl = null; for (const m of mats()) { const u = R.properties.get(m).uniforms; if (u && u.uFlood) { fl = u.uFlood.value; break; } } if (!fl) return () => {};
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const f of fl) if (f.w > 0) { x0 = Math.min(x0, f.x - f.z); z0 = Math.min(z0, f.y - f.z); x1 = Math.max(x1, f.x + f.z); z1 = Math.max(z1, f.y + f.z); }
      const box = `vec4(${x0.toFixed(1)}, ${z0.toFixed(1)}, ${x1.toFixed(1)}, ${z1.toFixed(1)})`;
      return patchAll('washbox', sh => { sh.fragmentShader = sh.fragmentShader.replace(/for \(int i = 0; i < 7; i\+\+\) \{[^\n]*\}/, `vec4 fb_ = ${box}; if (wall > 0.0 && wpos.x > fb_.x && wpos.z > fb_.y && wpos.x < fb_.z && wpos.z < fb_.w) for (int i = 0; i < 7; i++) { vec4 f = uFlood[i]; vec2 fd = wpos.xz - f.xy; float d2 = dot(fd, fd); if (d2 < f.z * f.z) fl += f.w * (1.0 - smoothstep(f.z * 0.35, f.z, sqrt(d2))); }`); }, m => R.properties.get(m).uniforms?.uNightK);
    },
    washloop0: () => patchAll('washloop0', sh => { sh.fragmentShader = sh.fragmentShader.replace(/for \(int i = 0; i < 7; i\+\+\) \{[^\n]*\}/, ''); }, m => R.properties.get(m).uniforms?.uNightK),   // only for the size of it: no floodlights
    washtex0: () => patchAll('washtex0', sh => { sh.fragmentShader = sh.fragmentShader.replace(/texture2D\(uLampTex, [^;]*\)\.rgb;/, 'vec3(0.0);'); }, m => R.properties.get(m).uniforms?.uNightK),   // only for the size of it: no lamp field
    washorig: () => patchAll('washorig', sh => { sh.fragmentShader = sh.fragmentShader.replace(/if \(wall > 0\.0 && wpos\.x > uFloodBox[^\n]*\n\s*for \(int i = 0; i < 7; i\+\+\) \{[^\n]*\}/, 'for (int i = 0; i < 7; i++) { vec4 f = uFlood[i]; fl += f.w * (1.0 - smoothstep(f.z * 0.35, f.z, length(wpos.xz - f.xy))); }'); }, m => R.properties.get(m).uniforms?.uNightK),   // the night wash's flood loop as it was before the gate: for checking that the gate changes no pixel
    fog0: () => setMat(m => m.fog, 'fog', false),
    tone0: () => { const t = R.toneMapping; R.toneMapping = THREE.NoToneMapping; recompile(); return () => { R.toneMapping = t; recompile(); }; },
    env0: () => { const e = S.environment; S.environment = null; recompile(); return () => { S.environment = e; recompile(); }; },
    mediump: () => { const u = setMat(() => true, 'precision', 'mediump'), v = patchAll('mp', sh => { sh.vertexShader = 'precision highp float;\nprecision highp int;\n' + sh.vertexShader; }); return () => { v(); u(); }; },   // fragments only: the vertex stage keeps highp for world positions
    nospec: () => patchAll('nospec', sh => {   // no direct or image-based specular (a different look: only for the size of it)
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(/reflectedLight\.directSpecular \+= [^;]*;/g, '').replace(/reflectedLight\.indirectSpecular \+= [^;]*;/g, ''))
        .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace(/\tradiance \+= iblRadiance;/, ''));
    }),
    flat: () => patchAll('flat', sh => { sh.fragmentShader = sh.fragmentShader.replace(/void main\(\) \{/, 'void main() { gl_FragColor = vec4(0.5); return;\n'); }),
    alpha0: () => setMat(m => m.alphaTest > 0, 'alphaTest', 0),
    transp0: () => hide(o => matOf(o)?.transparent),
    cutout0: () => hide(o => matOf(o)?.alphaTest > 0),
    // the ground and what grows on it, one kind at a time left out: what each costs
    ground0: () => hold(o => o.name === 'terrain'),
    hills0: () => hold(o => /^(hills|far)(_|$)/.test(o.name)),
    trees0: () => hold(o => /^prop_(ficus|orange|tree|pine|plane|holm|jacaranda|aleppo|cypress|palm|shrub|macchia)/.test(o.name) || o.name === 'trees_far'),
    farTrees: () => { G.lean.nearTrees = false; return () => { G.lean.nearTrees = true; }; },   // the trees in the map's order, not nearest first
    crown0: () => {   // the leaf cards in the order they were made, not from the outside of the crown inwards (page with --q treecheck)
      const done = new Map();
      S.traverse(o => { const g = o.geometry; if (g?.index && g.userData.treeOrder && !done.has(g)) done.set(g, g.index); });
      if (!done.size) throw new Error('crown0 needs --q treecheck');
      window.__plainCrown ||= new Map();
      for (const [g, ix] of done) {
        let plain = window.__plainCrown.get(g);
        if (!plain) { const a = ix.array, b = new a.constructor(a.length), o = g.userData.treeOrder; for (let t = 0; t < o.length; t++) for (let v = 0; v < 3; v++) b[o[t]*3+v] = a[t*3+v]; window.__plainCrown.set(g, plain = new THREE.BufferAttribute(b, 1)); }
        g.index = plain;
      }
      return () => { for (const [g, ix] of done) g.index = ix; };
    },
    asBefore: () => { const a = VARIANTS.crown0(), b = VARIANTS.farTrees(); return () => { a(); b(); }; },
    treesFlat: () => patchAll('treesflat', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n gl_FragColor = vec4(diffuseColor.rgb, 1.0); return;'); }, m => /treedetail3/.test(m.customProgramCacheKey?.() || '')),   // the leaves without their detail and light: what shading them costs
    scrub0: () => hold(o => o.name === 'prop_spr'),
    streets0: () => hold(o => /^street_/.test(o.name)),
  };
  // the light loops of three's lights_fragment_begin with the shadow lookup and the BRDF inside a branch: skipped where the light adds nothing
  window.__gateChunk = (src, nl) => (nl ? '#if defined( TOON ) || defined( USE_SHEEN ) || defined( USE_CLEARCOAT ) || defined( USE_IRIDESCENCE )\n#define LIGHT_FACES( d ) true\n#else\n#define LIGHT_FACES( d ) ( dot( geometryNormal, d ) > 0.0 )\n#endif\n' : '#define LIGHT_FACES( d ) true\n') + src
    .replace(/(get(?:Point|Spot|Sun|Directional)LightInfo\( [^;]*directLight \);)/g, '$1\n\t\tlightOn_ = directLight.visible && LIGHT_FACES( directLight.direction );')
    .replace('IncidentLight directLight;', 'IncidentLight directLight;\nbool lightOn_;')
    .replace(/\( directLight\.visible && receiveShadow \)/g, '( lightOn_ && receiveShadow )')
    .replace(/RE_Direct\( directLight,/g, 'if ( lightOn_ ) RE_Direct( directLight,');
  // the Vogel disk of three's PCF lookup without the 5 sqrt and the 5 sin and cos pairs: the sample positions are constants turned by one sin and cos of the noise angle
  const GOLD = 2.399963229728653;
  window.__vogelChunk = src => src.replace(/vec2 radius = shadowRadius \* texelSize;[\s\S]*?\) \* 0\.2;/, () => {
    const off = i => { const r = Math.sqrt((i + 0.5) / 5), a = i * GOLD; return `vec2( ${(r * Math.cos(a)).toFixed(9)}, ${(r * Math.sin(a)).toFixed(9)} )`; };
    return `vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				vec2 vd = vec2( cos( phi ), sin( phi ) );
				mat2 vr = mat2( vd.x, vd.y, - vd.y, vd.x );
				shadow = (
					${[0, 1, 2, 3, 4].map(i => `texture( shadowMap, vec3( shadowCoord.xy + vr * ${off(i)} * radius, shadowCoord.z ) )`).join(' +\n\t\t\t\t\t')}
				) * 0.2;`;
  });
  window.__srgbChunk = src => src.replace(/vec4 sRGBTransferOETF\( in vec4 value \) \{[\s\S]*?\n\}/, `vec4 sRGBTransferOETF( in vec4 value ) {
	vec3 a = sqrt( max( value.rgb, vec3( 0.0 ) ) ), b = sqrt( a );
	return vec4( mix( 0.585122381 * a + 0.783140355 * b - 0.368262736 * sqrt( b ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`);
  // categories by what draws them: material type and the program key are the most stable handle there is
  function drawTriangles(k,a) {
    const el = k === 'drawElements' || k === 'drawElementsInstanced', n = k === 'drawRangeElements' ? a[3] : el ? a[1] : a[2], inst = k === 'drawElementsInstanced' ? a[4] : k === 'drawArraysInstanced' ? a[3] : 1;
    return (a[0] === 4 ? n / 3 : a[0] === 5 || a[0] === 6 ? Math.max(0, n - 2) : 0) * inst;
  }
  let defaultProgramKey;
  const catOf = o => { const m = matOf(o); if (!m) return '?'; const k = (m.customProgramCacheKey && m.customProgramCacheKey !== defaultProgramKey ? m.customProgramCacheKey() : '') || ''; return m.type.replace('Material', '') + (k ? ':' + String(k).replace(/\s+/g, ' ').slice(0, 24) : '') + (m.transparent ? ':T' : '') + (m.alphaTest > 0 ? ':A' : ''); };

  async function census(n = 1) {   // n frames, the counts as a mean per frame (the cached shadow map of src/render/engine-lean.js redraws a slice of the static casters on some frames only)
    const out = {}, tot = { draws: 0, tris: 0, shadowDraws: 0, shadowTris: 0, glDraws: 0, glTris: 0, glShadowDraws: 0, glShadowTris: 0 };
    const rbd = R.renderBufferDirect;
    // what reaches GL: src/render/engine-lean.js turns a mesh sorted by part into a few draws of the runs in view, so three's own count (tris, whole meshes) is too high
    let cur = null, curShadow = false;
    onDraw = (k, a) => {
      const t = drawTriangles(k,a);
      if (curShadow) { tot.glShadowDraws++; tot.glShadowTris += t; } else { tot.glDraws++; tot.glTris += t; }
      if (cur) { cur.glDraws++; cur.glTris += t; }
    };
    R.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) {
      const shadow = !!(mat.isMeshDepthMaterial || mat.isMeshDistanceMaterial);
      const n = geo.index ? geo.index.count : (geo.attributes.position ? geo.attributes.position.count : 0);
      let c = geo.drawRange ? Math.min(n, geo.drawRange.count) : n; if (grp) c = Math.min(c, grp.count);
      const inst = obj.isInstancedMesh ? obj.count : (geo.isInstancedBufferGeometry ? geo.instanceCount : 1);
      const tris = (obj.isMesh ? c / 3 : c) * (inst === Infinity ? 1 : inst);
      const k = shadow ? 'shadow' : catOf(obj);
      const e = out[k] || (out[k] = { draws: 0, tris: 0, glDraws: 0, glTris: 0, names: new Set() }); e.draws++; e.tris += tris; if (e.names.size < 4) e.names.add((obj.name || obj.parent?.name || obj.type).slice(0, 24));
      if (shadow) { tot.shadowDraws++; tot.shadowTris += tris; } else { tot.draws++; tot.tris += tris; }
      cur = e; curShadow = shadow;
      const r = rbd.apply(this, arguments);
      cur = null; curShadow = false;
      return r;
    };
    for (const k in counts) delete counts[k];
    let shMin = Infinity, shMax = 0, last = 0;
    counting = true; for (let i = 0; i < n; i++) { await frame(); const d = tot.glShadowTris - last; last = tot.glShadowTris; if (d < shMin) shMin = d; if (d > shMax) shMax = d; } counting = false;
    R.renderBufferDirect = rbd; onDraw = null;
    const per = v => Math.round(v / n * 10) / 10;
    for (const k in tot) tot[k] = per(tot[k]);
    tot.frames = n; tot.shadowTrisMin = Math.round(shMin); tot.shadowTrisMax = Math.round(shMax);
    const gls = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([k, v]) => [k, per(v)]);
    const rows = Object.entries(out).map(([k, e]) => [k, per(e.draws), per(e.tris), [...e.names].join('/'), per(e.glDraws), per(e.glTris)]).sort((a, b) => b[5] - a[5]);
    tot.programs = R.info.programs.length; tot.geometries = R.info.memory.geometries; tot.textures = R.info.memory.textures;
    return { tot, gl: Object.fromEntries(gls), rows };
  }

  // Every object drawn once in its own flat colour, opaque, no multisampling: which draws reach the screen, and how many pixels each kind of material covers.
  // The vertex stage, discards and depth state stay the object's own. Objects under the same name and material are one row.
  async function idpass() {
    await frame();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, rt = new THREE.WebGLRenderTarget(w, h, { samples: 0, depthBuffer: true });
    const uId = { value: new THREE.Color() }, undo = [], cats = new Map();
    S.traverse(o => { if (o.material) cats.set(o, catOf(o)); });   // before the materials' keys change
    const lin = THREE.ColorManagement.enabled; THREE.ColorManagement.enabled = false;
    for (const m of mats()) {
      if (m.isMeshDepthMaterial || m.isMeshDistanceMaterial) continue;
      const ob = m.onBeforeCompile, ck = m.customProgramCacheKey, own = Object.prototype.hasOwnProperty, hadOb = own.call(m, 'onBeforeCompile'), hadCk = own.call(m, 'customProgramCacheKey'), bl = m.blending, tr = m.transparent;
      m.onBeforeCompile = function (sh, r) { ob.call(this, sh, r); sh.uniforms.uProbeId = uId; const f = sh.fragmentShader, i = f.lastIndexOf('}'); sh.fragmentShader = 'uniform vec3 uProbeId;\n' + f.slice(0, i) + ' gl_FragColor = vec4(uProbeId, 1.0); }'; };
      m.customProgramCacheKey = function () { return ck.call(this) + '|id'; };
      m.blending = THREE.NoBlending; m.transparent = false; m.needsUpdate = true;
      undo.push(() => { if (hadOb) m.onBeforeCompile = ob; else delete m.onBeforeCompile; if (hadCk) m.customProgramCacheKey = ck; else delete m.customProgramCacheKey; m.blending = bl; m.transparent = tr; m.needsUpdate = true; });
    }
    const rows = new Map(), byId = [], kinds = new Map(), byKind = [], seq = [];
    const rbd = R.renderBufferDirect;
    R.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) {
      if (!(mat.isMeshDepthMaterial || mat.isMeshDistanceMaterial)) {
        const n = geo.index ? geo.index.count : (geo.attributes.position ? geo.attributes.position.count : 0);
        let c = geo.drawRange ? Math.min(n, geo.drawRange.count) : n; if (grp) c = Math.min(c, grp.count);
        const inst = obj.isInstancedMesh ? obj.count : (geo.isInstancedBufferGeometry ? geo.instanceCount : 1);
        const verts = c * (inst === Infinity ? 1 : inst), tris = obj.isMesh ? verts / 3 : 0;
        const pn = obj.parent && obj.parent !== S ? (obj.parent.name || '') : '';
        const key = (obj.name || pn || obj.geometry?.type || obj.type).slice(0, 26).replace(/_-?\d+_-?\d+$/, '') + ' | ' + (cats.get(obj) || catOf(obj));
        let row = rows.get(key); if (!row) { row = { key, draws: 0, tris: 0, submitted: 0, submittedCalls: 0, shaded: 0, indexed: !!geo.index, px: 0, drawsHit: 0 }; rows.set(key, row); }
        row.draws++; row.tris += tris; row.shaded += geo.index ? Math.min(c, geo.attributes.position.count) * (inst === Infinity ? 1 : inst) : verts;
        let top = obj, depth = 0; while (top.parent && top.parent !== S && top.parent.name !== 'world') { top = top.parent; depth++; }
        const u = obj.userData, kk = (top.parent && top.parent.name === 'world' ? 'world/' : '') + (top.name || top.type).replace(/[-_]?-?\d+([_,]-?\d+)*$/, '') + (depth ? '/' + (obj.name || obj.parent.name || '').slice(0, 18).replace(/_-?\d+_-?\d+$/, '') : '') + (obj.isInstancedMesh ? ' [inst' + (u.leanSub ? ', parts' : '') + ']' : u.leanRuns ? ' [runs]' : u.leanSub ? ' [parts]' : '') + (obj.matrixAutoUpdate ? ' (moves)' : '') + (depth && obj.matrixAutoUpdate ? ' ' + [obj.parent.name, obj.geometry.type, mat.name || mat.type, mat.color ? mat.color.getHexString() : '', mat.transparent ? 'T' : '', Math.round(tris) + 't', obj.visible ? '' : 'hidden'].join(',') : '');
        let kr = kinds.get(kk); if (!kr) { kr = { key: kk, draws: 0, drawsHit: 0, px: 0 }; kinds.set(kk, kr); } kr.draws++; byKind.push(kr);
        seq.push([mat.id, kk]);
        byId.push(row); curId = byId.length;
      } else curId = 0;
      return rbd.apply(this, arguments);
    };
    // three only uploads a material's uniforms when the material changes, so the id goes straight to GL at each draw
    let curId = 0; const locs = new Map();
    // A single renderer call can expand into several clipped index runs.
    // Count native submissions while the object ID is still current.
    onDraw = (k,a) => {
      if (!curId) return;
      const row = byId[curId-1];
      row.submitted += drawTriangles(k,a);
      row.submittedCalls++;
    };
    beforeDraw = c => { if (!curId) return; const pr = c.getParameter(c.CURRENT_PROGRAM); if (!pr) return; let l = locs.get(pr); if (l === undefined) { l = c.getUniformLocation(pr, 'uProbeId'); locs.set(pr, l); } if (l) c.uniform3f(l, (curId & 255) / 255, ((curId >> 8) & 255) / 255, ((curId >> 16) & 255) / 255); };
    R.setRenderTarget(rt); R.clear(); R.render(S, G.camera);
    const px = new Uint8Array(w * h * 4); R.readRenderTargetPixels(rt, 0, 0, w, h, px);
    onDraw = beforeDraw = null; R.renderBufferDirect = rbd; R.setRenderTarget(null); rt.dispose();
    undo.forEach(f => f()); THREE.ColorManagement.enabled = lin;
    const hit = new Uint32Array(byId.length + 2);
    for (let i = 0; i < px.length; i += 4) { const id = px[i] | (px[i + 1] << 8) | (px[i + 2] << 16); if (id > 0 && id <= byId.length) hit[id]++; else hit[byId.length + 1]++; }
    for (let i = 1; i <= byId.length; i++) { const r = byId[i - 1]; r.px += hit[i]; if (hit[i]) r.drawsHit++; }
    for (let i = 1; i <= byKind.length; i++) if (hit[i]) byKind[i - 1].drawsHit++;
    const runs = []; for (let i = 0; i < seq.length; i++) { let r = runs[runs.length - 1]; if (!r || r.mat !== seq[i][0]) runs.push(r = { mat: seq[i][0], n: 0, hit: 0, kinds: {} }); r.n++; if (hit[i + 1]) r.hit++; r.kinds[seq[i][1]] = (r.kinds[seq[i][1]] || 0) + 1; }
    const T = w * h, list = [...rows.values()].map(r => ({ ...r, tris: Math.round(r.tris), shaded: Math.round(r.shaded), pxPct: +(r.px / T * 100).toFixed(2) })).sort((a, b) => b.tris - a.tris);
    return { runs, kinds: [...kinds.values()].sort((a, b) => (b.draws - b.drawsHit) - (a.draws - a.drawsHit)), runTris: G.lean?.stats().runTris, runWhole: G.lean?.stats().runWhole, idpass: list, w, h, drawn: byId.length, trisAll: list.reduce((a, r) => a + r.tris, 0), trisHit: 0, background: +(hit[byId.length + 1] / T * 100).toFixed(2) };
  }

  async function ab(name, on, rounds, n, warm) {
    const A = [], B = [];
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < warm; i++) await frame();
      A.push(await sample(n));
      const off = on();
      for (let i = 0; i < warm; i++) await frame();
      B.push(await sample(n));
      off();
    }
    for (let i = 0; i < warm; i++) await frame();
    const a = med(A.map(x => x.tot)), b = med(B.map(x => x.tot));
    return { name, base: +a.toFixed(2), with: +b.toFixed(2), d: +(b - a).toFixed(2), pct: +((b - a) / a * 100).toFixed(1), js: +med(B.map(x => x.js)).toFixed(2), baseRounds: A.map(x => +x.tot.toFixed(1)), withRounds: B.map(x => +x.tot.toFixed(1)) };
  }

  // The same instant drawn both ways inside one task, with the clock held (what moves on its own, the mission ring or the cached shadow map's refresh, stays put between the two):
  // how many pixels differ, and by how much. At the iPhone's pixel ratio. With points, at that many random places on the roads round the spot instead of where the car stands.
  function grab(w, h) { const a = new Uint8Array(w * h * 4), fb = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); return a; }
  async function diff(v, shots, points) {
    const on = VARIANTS[v]; if (!on) return { error: 'no variant ' + v };
    await frame();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const off = on(); R.render(S, G.camera); off();                 // compiles the variant's programs first, so that the pair below sits in one task with no hitch in between
    let n0 = 0, n1 = 0, n4 = 0, n8 = 0, n32 = 0, mx = 0, ja = '', jb = '', views = 0, differ = 0;
    const next = points ? roadPlaces() : null, where = [];
    for (let q = 0; q < (points || 1); q++) {
      const at = next ? next() : [G.car.x, G.car.z]; if (!at) continue;
      for (let i = 0; i < (next ? 20 : 1); i++) await frame();
      const pn = performance.now, t0 = pn.call(performance); performance.now = () => t0;
      try {
        for (let i = 0; i < 8; i++) R.render(S, G.camera);          // a cached shadow map on its way is finished first
        R.render(S, G.camera); const a = grab(w, h); if (shots && !next) ja = R.domElement.toDataURL('image/jpeg', 0.8);
        const off2 = on(); R.render(S, G.camera); const b = grab(w, h); if (shots && !next) jb = R.domElement.toDataURL('image/jpeg', 0.8); off2();
        let n = 0;
        for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) n++; if (d > 1) n1++; if (d > 4) n4++; if (d > 8) n8++; if (d > 32) n32++; if (d > mx) mx = d; }
        views++; n0 += n; if (n) { differ++; if (where.length < 12) where.push([Math.round(at[0]), Math.round(at[1]), n]); }
      } finally { performance.now = pn; }
    }
    const T = w * h * views, pc = n => +(n / T * 100).toFixed(4);
    return { diff: v, w, h, views, differ, pixels: n0, where, over1: pc(n1), over4: pc(n4), over8: pc(n8), over32: pc(n32), max: mx, ja, jb };
  }

  // How often a pixel of a tree is coloured: every leaf fragment that passes its depth and cut-out tests adds one to its pixel, nothing else draws colour. A count, so a busy machine does not change it.
  async function leaves(vs, points) {
    const count = () => patchAll('leafcount', sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'gl_FragColor = vec4(0.0039215687); return;\n#include <normal_fragment_begin>'); }, m => /treedetail3/.test(m.customProgramCacheKey?.() || ''));
    const isLeaf = new WeakMap(), out = {}, next = roadPlaces();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; let views = 0;
    await frame();
    for (let q = 0; q < points; q++) {
      if (!next()) continue;
      for (let i = 0; i < 20; i++) await frame();
      const pn = performance.now, t0 = pn.call(performance); performance.now = () => t0; views++;
      let un = () => {};   // (patched only while no frame of the game runs: src/environment/daynight.js would wrap the patched material again)
      try {
        un = count();
        for (let i = 0; i < 8; i++) R.render(S, G.camera);
        for (const v of vs) {
          const off = VARIANTS[v]();
          R.render(S, G.camera);   // the batches settle on the variant
          let began = false;
          beforeDraw = () => {
            if (gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)) return;
            if (!began) { began = true; gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
            const p = gl.getParameter(gl.CURRENT_PROGRAM); let leaf = isLeaf.get(p);
            if (leaf === undefined) isLeaf.set(p, leaf = gl.getAttachedShaders(p).some(x => gl.getShaderSource(x).includes('vec4(0.0039215687)')));
            if (leaf) { gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); } else gl.colorMask(false, false, false, false);
          };
          R.render(S, G.camera); beforeDraw = null;
          const a = grab(w, h), o = out[v] ||= { shaded: 0, seen: 0, most: 0 };
          for (let i = 0; i < a.length; i += 4) if (a[i]) { o.shaded += a[i]; o.seen++; if (a[i] > o.most) o.most = a[i]; }
          gl.colorMask(true, true, true, true); gl.disable(gl.BLEND); R.resetState(); off();
        }
      } finally { performance.now = pn; beforeDraw = null; un(); }
    }
    return { leaves: out, views, w, h };
  }

  // Random places on the roads of the full detail tiles, the same ones every run: each call puts the car at the next (null where it cannot stand).
  function roadPlaces() {
    const seed = []; for (const t of G.world.fullTiles()) { const d = t.data; if (d && d.roads) for (const o of d.roads) if (o.p && o.p.length >= 4 && !o.tn && !o.br) seed.push(o.p); }
    const rnd = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    return () => {
      const p = seed[(rnd() * seed.length) | 0], k = ((rnd() * (p.length / 2 - 1)) | 0) * 2, u = rnd(), x = p[k] + (p[k + 2] - p[k]) * u, z = p[k + 1] + (p[k + 3] - p[k + 1]) * u;
      try { G.placeAt(x, z, Math.atan2(p[k + 2] - p[k], p[k + 3] - p[k + 1]) + (rnd() < 0.5 ? Math.PI : 0) + (rnd() - 0.5) * 0.6); } catch (e) { return null; }
      return [x, z];
    };
  }

  // Random places on the roads: the frame with only the parts in view against the same instant with every part of every mesh. A pixel that differs is a part that should have been drawn.
  async function partcheck(points, terrainOnly) {
    const next = roadPlaces();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; let bad = 0, worst = 0, pts = 0, unstable = 0, where = [];
    for (let q = 0; q < points; q++) {
      const at = next(); if (!at) continue; const [x, z] = at;
      for (let i = 0; i < 14; i++) await frame();
      // A readback can take several milliseconds. Hold the same time
      // for prop fades and animation uniforms throughout the three draws.
      const now = performance.now(), date = Date.now, wall = date();
      const ownClock = Object.getOwnPropertyDescriptor(performance, 'now');
      let a, b, c, ja, jb;
      try {
        Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
        Date.now = () => wall;
        R.render(S, G.camera);
        R.render(S, G.camera); a = grab(w, h); ja = P.partShots ? R.domElement.toDataURL('image/jpeg', 0.7) : '';
        const savedRuns = [];
        if (terrainOnly) {
          S.traverse(o => {
            if (!o.name.startsWith('terrain_') || !o.userData.leanRuns) return;
            savedRuns.push([o, o.userData.leanRuns]);
            o.userData.leanRuns = null;
          });
        } else G.lean.wholeParts = true;
        try {
          R.render(S, G.camera);
          b = grab(w, h);
          jb = P.partShots ? R.domElement.toDataURL('image/jpeg', 0.7) : '';
        } finally {
          G.lean.wholeParts = false;
          for (const [o, runs] of savedRuns) o.userData.leanRuns = runs;
        }
        if (terrainOnly && !savedRuns.length) throw new Error('No terrain runs found');
        // Re-render the original settings as a control for effects that
        // advance between draws even when the camera has not moved.
        R.render(S, G.camera);
        c = grab(w, h);
      } finally {
        Date.now = date;
        if (ownClock) Object.defineProperty(performance, 'now', ownClock);
        else delete performance.now;
      }
      let n = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - c[i]) > 8 || Math.abs(a[i+1] - c[i+1]) > 8 || Math.abs(a[i+2] - c[i+2]) > 8) unstable++;
        if (Math.abs(a[i] - b[i]) > 8 || Math.abs(a[i+1] - b[i+1]) > 8 || Math.abs(a[i+2] - b[i+2]) > 8) n++;
      }
      pts++; bad += n; if (n > worst) worst = n; if (n) where.push([Math.round(x), Math.round(z), n]);
      if (n > 100 && P.partShots) post({ partshot: [Math.round(x), Math.round(z), n], ja, jb, cam: G.camera.position.toArray().map(v => +v.toFixed(1)) });
    }
    return { partcheck: { pts, w, h, unstable, badPixels: bad, worst, where: where.slice(0, 12) } };
  }

  async function main() {
    while (!(window.game && window.game.renderer && !document.querySelector('#loading:not(.gone)'))) await sleep(250);
    G = window.game; R = G.renderer; S = G.scene;
    // Built releases inline Three and omit the raw modules. A census
    // only needs the base material method to distinguish custom shaders.
    // Part comparisons use the game's renderer directly.
    if (P.plan.every(step => ['census','partcheck','idpass','shot','fps','time'].includes(step.do))) {
      // For bundled builds the local benchmark server still serves the
      // matching Three package. Only import helpers for commands needing them.
      if (P.plan.some(step => step.do === 'idpass'))
        THREE = await import('three').catch(() => import(location.origin + '/__cdn/three/build/three.module.js'));
      S.traverse(o => {
        if (defaultProgramKey) return;
        for (let proto = matOf(o); proto; proto = Object.getPrototypeOf(proto)) {
          if (Object.hasOwn(proto, 'customProgramCacheKey')) defaultProgramKey = proto.customProgramCacheKey;
        }
      });
    } else {
      THREE = await import('three');
      defaultProgramKey = THREE.Material.prototype.customProgramCacheKey;
      window.__shade = await import(location.origin + '/src/render/shading.js');
      window.__lean = await import(location.origin + '/src/render/engine-lean.js').catch(() => ({}));
    }
    post({ phase: 'loaded', t: Math.round(performance.now()), dpr: devicePixelRatio, size: [innerWidth, innerHeight], renderer: (() => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })(), attr: gl.getContextAttributes(), timer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2') });
    // the world around the car first: the tile under it at full detail and nothing in view still on its way (a minute at most on a busy machine)
    for (const t0 = performance.now(); performance.now() - t0 < 60000; await sleep(250)) {
      const w = G.world, c = G.car, t = w && c ? [...w.tiles.values()].find(q => q.i === Math.floor(c.x / 500) && q.j === Math.floor(c.z / 500)) : null;
      if (!w || (t && t.lod === 2 && w.visiblePending() === 0)) break;
    }
    await sleep(P.settle || 8000);
    const pr0 = R.getPixelRatio();
    sync = true;
    for (const step of P.plan || []) {
      if (step.pr) { R.setPixelRatio(step.pr); for (let i = 0; i < 20; i++) await frame(); }
      if (step.rep) rep = step.rep;
      if (step.do === 'census') post({ census: await census(step.n || 1), pr: R.getPixelRatio(), buf: [gl.drawingBufferWidth, gl.drawingBufferHeight] });
      if (step.do === 'fps') { sync = !!step.sync; const t0 = performance.now(); let n = 0; while (performance.now() - t0 < (step.ms || 4000)) { await frame(); n++; } sync = true; post({ fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1), pr: R.getPixelRatio() }); }
      if (step.do === 'time') post({ time: await sample(step.n || 40), pr: R.getPixelRatio(), buf: [gl.drawingBufferWidth, gl.drawingBufferHeight], tag: step.tag || '' });
      if (step.do === 'ab') {
        let on = VARIANTS[step.v];
        if (!on && step.v.startsWith('flat=')) { const pat = step.v.slice(5), re = pat[0] === '=' ? { test: c => c === pat.slice(1) } : new RegExp(pat), C = new Set(); S.traverse(o => { const m = matOf(o); if (m && re.test(catOf(o))) C.add(m); }); on = () => patchAll('flatc', sh => { sh.fragmentShader = sh.fragmentShader.replace(/void main\(\) \{/, 'void main() { gl_FragColor = vec4(0.5); return;\n'); }, m => C.has(m)); }   // flat==Name: that category exactly
        if (!on && step.v.startsWith('wx=')) { const name = step.v.slice(3); on = () => { G.weather.set(name, 0); return () => G.weather.set(null); }; }   // another weather (src/environment/weather.js) against the page's own: give it --warm 40 or more, the clouds' shadows and the wet ground take a second to follow
        if (!on && step.v.startsWith('cat=')) { const re = new RegExp(step.v.slice(4)); on = () => hide(o => re.test(catOf(o))); }
        if (!on) { post({ error: 'no variant ' + step.v }); continue; }
        post({ ab: await ab(step.v, on, step.rounds || 3, step.n || 16, step.warm || 10), pr: R.getPixelRatio() });
      }
      if (step.do === 'partcheck') post(await partcheck(step.points || 40, step.terrainOnly));
      if (step.do === 'idpass') {
        if (!P.scene) post(await idpass());
        else {
          window.__installDrive();
          try {
            sync = false;
            window.__drv.start(P.scene.line, P.scene.v, P.scene.altitude);
            const deadline = performance.now() + 60000;
            while (window.__drv.status().dist < P.metres) {
              if (performance.now() > deadline) throw Error('Route did not reach ' + P.metres + ' m');
              await frame();
            }
            sync = true;
            post({ pose: window.__drv.status(), ...await idpass() });
          } finally { window.__drv.stop(); }
        }
      }
      if (step.do === 'eval') { await frame(); post({ eval: await (new Function('G', 'R', 'S', 'THREE', 'gl', 'return (async () => {' + step.js + '})()'))(G, R, S, THREE, gl) }); }
      if (step.do === 'leaves') post(await leaves(step.v, step.points));
      if (step.do === 'diff') post(await diff(step.v, step.shots, step.points));
      if (step.do === 'shot') { R.setPixelRatio(step.spr || pr0); for (let i = 0; i < 6; i++) await frame(); post({ shot: R.domElement.toDataURL('image/jpeg', 0.85) }); }
    }
    post('done');
  }
  main().catch(e => { post({ error: String(e && e.stack || e).slice(0, 500) }); post('done'); });
})();
