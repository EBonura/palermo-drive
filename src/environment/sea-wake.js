// The wake of a swimmer or a lapa on floats (src/player/vehicle-water.js): a narrow V opening behind the hull, thin foam lines on both sides that fade out and a little fine white churn right
// behind the stern. Owned by the sea work. createWake({ scene, seaY, uniforms }) -> { step(dt, car | null), clear(), count() }; src/environment/sea.js calls step with the car while it is wet
// and with null otherwise (the rows left behind go on fading), and does the small spray and the ripple of a landing itself.
//
// One flat mesh on the water (a draw call, a fixed buffer, nothing allocated per frame, hidden when there is nothing left): rows across the track, one every STEP seconds of the
// stern's passing (newest first, shifted along in fixed arrays) plus a live row on the stern and a tip of the bow (BOWL ahead along the same track, where the two arms meet). Each row lies across the path actually travelled (from its neighbours, not the heading of the
// hull), so the wake curves smoothly in a turn. A row is two vertices, wide enough for the arm of its age (the varyings are linear across it); the fragment shader draws the two broken,
// uneven foam lines that taper to nothing and the churn from the distance across the track (in metres) and the age, with noise on the world position so the foam stays where it was left. The colour is the sea's own foam colour times its day/night light (uniforms.uAmb of
// src/environment/sea.js), with the same fog. A jump of the hull (a teleport) clears the rows, so there is never a wake across the map.
import * as THREE from 'three';

const R = 56;                 // rows (slot 0 is the live stern row, 1.. the history)
const STEP = 0.09;            // seconds between two history rows
const LIFE = (R - 1) * STEP - 0.1;   // seconds a row lives (4.85 s: 80 m of V at 17 m/s)
const U = [-1, 1], K = U.length;
const RR = R + 1;             // vertex rows: the bow tip, then slots 0..R-1
const W0 = 1.15, WMAX = 4.5, JUMP = 20, BOWL = 2.9, BOWAGE = -0.14;   // the bow tip is BOWL metres ahead of the stern along the track, a BOWAGE of spread behind it (the arms meet there)   // metres: half the width of the hull with its floats, and the jump of the stern that means a teleport
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const VERT = [
  'attribute vec4 aA; attribute vec2 aB; varying vec4 vA; varying vec2 vB; varying vec2 vP;',   // aA: across (-1..1), extent (m), arm (m), age (s); aB: strength, churn
  '#include <fog_pars_vertex>',
  'void main(){ vA = aA; vB = aB; vP = position.xz; vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;',
  '#include <fog_vertex>',
  '}',
].join('\n');
const FRAG = [
  'uniform sampler2D uNrm; uniform vec3 uAmb; uniform float uLife; uniform float uTime; varying vec4 vA; varying vec2 vB; varying vec2 vP;',
  '#include <fog_pars_fragment>',
  // a foam line at distance d (m) from its centre: soft edged, width w, broken into dashes by g, with ragged bubbles round it
  'float foam(float d, float w, float fw, float g, float sp){',
  '  float lp = max(w, fw * 0.8), q = d / lp;',
  '  float line = exp(-q * q * 1.6) * min(1.0, w / lp) * g;',
  '  float r = d / (lp * 3.0 + 0.05);',
  '  return clamp(line + exp(-r * r * 1.5) * sp * 0.8 * min(1.0, w / lp), 0.0, 1.0);',
  '}',
  'void main(){',
  '  float x = vA.x * vA.y, ax = abs(x), W = vA.z, age = vA.w, t = clamp(age / uLife, 0.0, 1.0);',
  '  float fade = pow(1.0 - t, 1.2) * vB.x;',
  // Sample the existing sea field in world space. Its coarse alpha patches
  // and fine slope channels break the arms into foam and individual bubbles.
  // Collect derivatives before any discard (including in partially faded rows).
  '  float fw = fwidth(x);',
  '  vec2 dx = dFdx(vP), dy = dFdy(vP);',
  '  if (fade < 0.01) discard;',
  '  vec4 swell = textureGrad(uNrm, vP / 8.7, dx / 8.7, dy / 8.7);',
  '  vec4 grain = textureGrad(uNrm, vP / 2.9, dx / 2.9, dy / 2.9);',
  '  float n1 = swell.a, n2 = grain.a, n3 = grain.g, n4 = swell.r, n5 = swell.g;',
  '  float taper = 1.0 - smoothstep(0.3, 1.0, t), grow = 0.1 + 0.085 * clamp(age, 0.0, 3.0), start = smoothstep(-0.14, -0.02, age);',
  // the outer arm: width varies along it, it breaks into dashes and thins out to nothing at the far end
  '  float wv = 0.3 + 1.5 * n1, wob = (n2 - 0.5) * 0.3 + (n3 - 0.5) * 0.14;',
  '  float arm = foam(abs(ax - W - wob), grow * wv * taper, fw, mix(smoothstep(0.3, 0.58, n4 * 0.5 + n5 * 0.5), 1.0, 0.45 * (1.0 - smoothstep(0.3, 2.0, age))), smoothstep(0.5, 0.75, n3)) * start;',
  // the inner arm: fainter, shorter, more broken
  '  float inner = foam(abs(ax - W * 0.55 - wob * 0.6), grow * 0.7 * (0.4 + 1.0 * n4) * taper * (1.0 - t), fw, smoothstep(0.35, 0.6, n2 * 0.5 + n1 * 0.5), smoothstep(0.62, 0.85, n3)) * 0.5 * start;',
  // fine churn behind the stern, soft at the edges and gone after two seconds
  '  float cw = 0.6 + 0.6 * age, g = exp(-ax * ax / (cw * cw) * 1.5);',
  '  float churn = 0.;',
  '  if (age < 2.2 && ax < cw * 2.) {',
  '    float spray = textureGrad(uNrm, vP * .31 + uTime * vec2(.055, -.04), dx * .31, dy * .31).r;',
  '    churn = smoothstep(.38,.62, spray * .65 + n3 * .35) * g * (1. - smoothstep(0., 2.2, age)) * vB.y;',
  '  }',
  '  float a = clamp(max(max(arm, inner), churn), 0.0, 1.0) * fade;',
  '  if (a < 0.01) discard;',
  '  gl_FragColor = vec4(vec3(0.96, 0.98, 1.0) * 0.9 * uAmb, a);',
  '  #include <fog_fragment>',
  '}',
].join('\n');

export function createWake({ scene, seaY, uniforms }) {
  // Each visible row changes as it ages. Send its position, spread and
  // strength together in one contiguous upload, even when the wake shrinks.
  const stride = 9, data = new Float32Array(RR * K * stride), idx = [];
  const stream = new THREE.InterleavedBuffer(data, stride).setUsage(THREE.DynamicDrawUsage);
  const dirty = { start: 0, count: 0 };
  for (let j = 0; j < RR - 1; j++) for (let c = 0; c < K - 1; c++) { const a = j * K + c, b = a + K; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(stream, 3, 0));
  g.setAttribute('aA', new THREE.InterleavedBufferAttribute(stream, 4, 3));
  g.setAttribute('aB', new THREE.InterleavedBufferAttribute(stream, 2, 7));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLife: { value: LIFE } }]), vertexShader: VERT, fragmentShader: FRAG, fog: true,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  });
  mat.uniforms.uAmb = uniforms.uAmb; mat.uniforms.uTime = uniforms.uTime;   // the sea's own, so the day and night light and the clock are shared
  mat.uniforms.uNrm = uniforms.uNrm;
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false; scene.add(mesh);

  // A small patch around the hull, independent of the travelling wake.
  // Distance from a capsule keeps the ripples parallel to long bus floats.
  const idle = new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.ShaderMaterial({
    uniforms:{uAmb:uniforms.uAmb,uTime:uniforms.uTime,uNrm:uniforms.uNrm,
      hull:{value:new THREE.Vector2()},strength:{value:0}},
    vertexShader:`
      varying vec2 localXZ, waterXZ;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        localXZ=position.xz*vec2(length(modelMatrix[0].xyz),length(modelMatrix[2].xyz));
        waterXZ=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 localXZ, waterXZ;
      uniform vec2 hull;
      uniform vec3 uAmb;
      uniform float strength, uTime;
      uniform sampler2D uNrm;
      void main(){
        vec2 p=abs(localXZ);
        p.y=max(0.,p.y-hull.y);
        float d=length(p)-hull.x;
        float noise=texture2D(uNrm,waterXZ*.18+vec2(.028,-.043)*uTime).r;
        float a=d*5.4-uTime*3.2+noise*1.6+sin(waterXZ.x*1.9+uTime)*.23;
        float crest=smoothstep(.53,1.,cos(a));
        float light=crest*.32-smoothstep(.38,1.,cos(a+.95))*.15;
        float fade=smoothstep(-.35,.18,d)*(1.-smoothstep(.35,3.35,d));
        gl_FragColor=vec4(mix(vec3(.025,.17,.22),vec3(.76,.95,1.),step(0.,light))*uAmb,
          abs(light)*fade*strength*(.46+.7*noise));
      }`,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8
  }));
  idle.visible=false; idle.renderOrder=2; scene.add(idle);
  function ripple(car,size,sp) {
    const strength = car && !car.swimmer && !car.flying ? sstep(.35,.95,car.wet||0)*(1-sstep(1,5,sp)) : 0;
    idle.visible=strength>.01;
    if (!idle.visible) return;
    const radius=(size?.width||1.6)*.5+.25, half=Math.max(radius,(size?.length||3.2)*.5);
    idle.material.uniforms.hull.value.set(radius,half-radius);
    idle.material.uniforms.strength.value=strength;
    idle.position.set(car.x,seaY+.036,car.z);
    idle.rotation.y=car.th;
    idle.scale.set(2*radius+7,1,2*half+7);
  }

  // the rows: position, heading, strength, spread rate (m/s of arm per second of age), age
  const X = new Float32Array(R), Z = new Float32Array(R), SN = new Float32Array(R), CS = new Float32Array(R), S = new Float32Array(R), RT = new Float32Array(R), AG = new Float32Array(R);
  let count = 0, acc = 0, live = false, swimmer = false;

  function clear() { count = 0; acc = 0; live = false; mesh.visible = false; }
  function setRow(i, x, z, sn, cs, s, rt, age) { X[i] = x; Z[i] = z; SN[i] = sn; CS[i] = cs; S[i] = s; RT[i] = rt; AG[i] = age; }

  // the direction of the track at slot s (from its neighbours: the path actually travelled; the hull's heading where the lapa has hardly moved), into _dx, _dz
  let _dx = 0, _dz = 1;
  function dirAt(s, first) {
    const nw = Math.max(first, s - 2), od = Math.min(count, s + 2);   // two rows each way: a baseline of metres, so the direction does not jitter with the moment of the last row
    let dx = X[nw] - X[od], dz = Z[nw] - Z[od]; const l = Math.hypot(dx, dz);
    if (l > 0.3) { _dx = dx / l; _dz = dz / l; } else { _dx = SN[s]; _dz = CS[s]; }
  }
  function build() {
    const first = live ? 0 : 1, y = seaY + 0.035;
    // main.js positions the swimmer's proxy stern 30 cm behind the head.
    // Keep the front of its wave at the shoulders and its spread near the arms.
    const scale = swimmer ? .28 : 1, tip = swimmer ? .48 : BOWL;
    const start = live ? 0 : 2;
    for (let j = start; j < count + 2; j++) {
      const bow = j === 0, s = bow ? 0 : j - 1;
      dirAt(s, first);
      let px = X[s], pz = Z[s], age = AG[s];
      if (bow) { px += _dx * tip; pz += _dz * tip; age = BOWAGE; }   // the tip of the bow: the lines start here, along the floats, on the same smooth track as the rest
      const w = W0 + WMAX * (1 - Math.exp(-RT[s] * age / WMAX)), E = w + 0.9, rx = _dz, rz = -_dx, st = S[s];
      for (let c = 0; c < K; c++) {
        const u = U[c], o = (j * K + c) * stride;
        data[o] = px + rx * u * E * scale; data[o + 1] = y; data[o + 2] = pz + rz * u * E * scale;
        data[o + 3] = u; data[o + 4] = E; data[o + 5] = w; data[o + 6] = age;
        data[o + 7] = st; data[o + 8] = bow ? 0 : 1;
      }
    }
    // Exclude duplicate rows, both on launch and while old foam dissipates.
    g.setDrawRange(start * 6, (count + 1 - start) * 6);
    dirty.start = start * K * stride;
    dirty.count = (count + 2 - start) * K * stride;
    // Three clears ranges after each upload. Reuse the same descriptor
    // and overwrite the pending range if simulation outruns rendering.
    stream.updateRanges[0] = dirty;
    stream.needsUpdate = true;
  }

  return {
    clear() { clear(); idle.visible=false; },
    count: () => count,
    // once per frame; car: the lapa while it is wet (x, z, th, vf, wet), null to let the rows left behind fade
    step(dt, car, size) {
      ripple(car,size,car ? Math.max(Math.hypot(car.vx||0,car.vz||0),Math.abs(car.vf||0)) : 0);
      // With no visible foam, age the existing trail but never manufacture
      // new zero-strength rows (or draw a full invisible mesh at rest).
      if (!car && !count) { mesh.visible = false; return; }
      const sp = car ? Math.abs(car.vf || 0) : 0;
      const s = car ? sstep(1.5, 9, sp) * clamp((car.wet || 0) * 1.6, 0, 1) : 0;
      if (s < .01) car = null;  // same cutoff as fade in the fragment shader
      if (car && swimmer !== !!car.swimmer) { clear(); swimmer = !!car.swimmer; }
      const limit = live ? JUMP : 2;
      live = !!car;
      if (car) {
        const sn = Math.sin(car.th), cs = Math.cos(car.th), rt = 0.5 + 0.07 * sp;
        const sx = car.x - sn * 1.4, sz = car.z - cs * 1.4;
        if (count && (Math.abs(sx - X[1]) > limit || Math.abs(sz - Z[1]) > limit)) clear();   // teleported
        live = true;
        setRow(0, sx, sz, sn, cs, s, rt, 0);
        if ((acc += dt) >= STEP || !count) {
          acc = clamp(acc - STEP, 0, STEP);
          X.copyWithin(2, 1, R - 1); Z.copyWithin(2, 1, R - 1); SN.copyWithin(2, 1, R - 1); CS.copyWithin(2, 1, R - 1); S.copyWithin(2, 1, R - 1); RT.copyWithin(2, 1, R - 1); AG.copyWithin(2, 1, R - 1);
          setRow(1, sx, sz, sn, cs, s, rt, 0);
          if (count < R - 1) count++;
        }
      } else acc = 0;
      const aging = swimmer ? dt * 3 : dt;
      for (let i = 1; i <= count; i++) AG[i] += aging;
      while (count && AG[count] >= LIFE) count--;
      if (!count || (!live && count < 2)) { clear(); return; }
      build(); mesh.visible = true;
    },
  };
}
