// Police and the wanted system. Owned by the traffic work; driven by src/traffic/traffic.js (createPolice(env, T)).
//
// Chaos raises heat (0..5): yeeted cars, pedestrians knocked over, hitting police, driving fast over sidewalks with
// people on them, running the lapa through a market. While heat > 0 police cars (and now and then the comic "Polizia"
// lapino) are spawned out of view and chase the player: on the road graph while far, then off-graph in a "box in" mode
// with each car taking a slot (front, flanks, rear) once close with a line of sight. Break the line of sight and wait
// and the heat decays; stop with police around you and you are busted (card, fine from the garage wallet, carry on).
// Police are ordinary traffic vehicles (instanced, yeetable): this module only steers them, draws the light-bar glow,
// plays the siren and shows the rosanero HUD.
import * as THREE from 'three';
import { garage } from '../garage/garage.js';
import { fine as fineFor } from '../progress/economy.js';
import { onPress } from '../ui/press.js';
import { dangerAt, covered } from '../city/danger.js';
import { createDangerHud, popPips } from '../ui/danger-hud.js';   // the area and its level, above the police row in the same capsule
import { vp } from '../core/viewport.js';
import { zone } from '../ui/hud.js';
import { li as langIdx } from '../core/lang.js';   // one language at a time (src/core/lang.js)
import { sfx } from '../audio/sfx.js';
import { createCanotti } from './police-canotti.js';   // the police boats that go after a lapa on its floats (the cars stop at the shore)
import { memorialHush } from '../landmarks/albero-falcone.js';   // the siren goes quiet at the memorials, as the radio does
import { createHeli } from './police-heli.js';   // the helicopter that goes after a lapa flying away on its wings

const hyp = (a, b) => Math.sqrt(a * a + b * b);   // Math.hypot boxes a number per call (docs/PERF.md)
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const wrapPi = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// ---------- glow points: light bars, hazard lights. One draw call, additive, depth-tested ----------
export function createBeacons(scene, camera) {
  const MAXP = 96, pos = new Float32Array(MAXP * 3), colr = new Float32Array(MAXP * 3), size = new Float32Array(MAXP);
  const g = new THREE.BufferGeometry();
  const aP = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), aC = new THREE.BufferAttribute(colr, 3).setUsage(THREE.DynamicDrawUsage), aS = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', aP); g.setAttribute('color', aC); g.setAttribute('size', aS); g.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: { value: 600 } },
    vertexShader: `attribute float size; attribute vec3 color; uniform float uScale; varying vec3 vC;
      void main() { vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(110.0, size * uScale / max(0.5, -mv.z)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float a = pow(1.0 - d, 2.0) + smoothstep(0.3, 0.0, d) * 0.7; gl_FragColor = vec4(vC, a); }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  let n = 0, fixed = 0;
  return {
    begin() { n = 0; },
    // Reserve emergency beacons first, even on redraws between simulation steps.
    mark() { fixed = n; },
    resume() { n = fixed; },
    add(x, y, z, r, gr, b, s) {
      if (n >= MAXP) return;
      pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z; colr[n * 3] = r; colr[n * 3 + 1] = gr; colr[n * 3 + 2] = b; size[n] = s; n++;
    },
    end() {
      g.setDrawRange(0, n); pts.visible = n > 0;   // no light on: no draw of nothing, and the buffers stay as they are
      if (!n) return;
      aP.needsUpdate = aC.needsUpdate = aS.needsUpdate = true;
      mat.uniforms.uScale.value = camera.projectionMatrix.elements[5] * vp.h * 0.5 * Math.min(vp.dpr, 2);
    },
  };
}

const BUSTED_LINES = [
  ['Giovanotto favorisca documenti', 'Young man, your papers, please.'],
  ['I frecce chi ffa? I lassaisti a casa?', 'What about your indicators? Did you leave them at home?'],
  ['Il brigadiere dice che la lapa non è una macchina da corsa.', 'The sergeant says a lapa is not a racing car.'],
  ["Ma u viristi u semàforu russu? T’ai a canciari l’occhiali?", 'Did you see the red light? Do you need new glasses?'],
];

export function createPolice(env, T) {
  const { camera, car, walls2d, raisedMask } = env;
  const sea = env.sea, onWater = (x, z) => !!sea && sea.isWater(x, z);
  const MAXCOPS = 4;
  const vs = T.vs;
  let heat = 0, unseenT = 0, seen = false, startT = 0, time = 0, tickT = 0, nextSpawn = 0, nextPatrol = 12;
  const last = { x: 0, z: 0 };   // where the police think you are: where they last saw you, or heard a crash
  const spotted = () => { last.x = car.x; last.z = car.z; };
  let armed = false, bustT = 0, busted = 0, grace = 0, night = false, peds = null, toastT = 0, copId = 0;
  const lastAt = {};
  const PATROL = [1, 0.75, 0.45, 0.15, 0.03];   // chance that a calm-streets patrol check spawns a car, by danger level 1..5
  const PF = location.search.includes('policefast') ? 0.05 : 1, stat = { rolls: 0, passes: 0, spawns: 0 };   // test link: ?policefast checks 20x as often
  // A first small offence is let go (players, Dec 2026: knock one person over or hit one car and the police were all over you): under WANT the heat
  // is only a warning, no siren and no chase, and it fades away by itself after a few quiet seconds. Three cars sent flying or five people knocked over, and they come.
  const WANT = 0.2, LET_GO = 0.04, LET_GO_AFTER = 4;
  const level = () => heat < WANT ? 0 : Math.min(5, Math.ceil(heat - 1e-6));
  // THE ESCALATION (Manny's OK on the mockup, 7 Dec 2026): who chases you on the road at each level 1..5. On the water the canotti come by level (src/police/police-canotti.js),
  // in the air the helicopter from three sirens, and at five it is always up, on the ground too (src/police/police-heli.js). Roadblocks from four (roadblocks below).
  const ESCALATION = [
    { moped: 1 },                       // 1 Ti talìanu: the vigili's moped follows you and calls it in
    { scooter: 2, lapino: 1 },          // 2 Sbirri!: two police scooters and the lapino
    { car: 2, scooter: 1 },             // 3 Volanti: cars box you in, a scooter goes where they can't
    { car: 3, scooter: 2 },             // 4: and a roadblock ahead
    { car: 4, scooter: 2 },             // 5: roadblocks, and the helicopter always up
  ];
  const kindOf = v => v.ty.model === 'apePol' ? 'lapino' : v.name === 'vespaVig' ? 'moped' : v.name === 'vespaPol' ? 'scooter' : 'car';
  let calmT = 0;   // seconds since the last chaos, for the let-go above
  addEventListener('pd-time', e => { night = !!(e.detail && e.detail.isNight); });

  // ---------- chaos in ----------
  const GAIN = { yeet: 0.7, chain: 0.15, knock: 0.45, hitcop: 1.1, steal: 2, fence: 0.08, hedge: 0.06, wall: 0.2 }, LIMIT = { yeet: 0.3, chain: 0.3, knock: 0.12, hitcop: 0.5, fence: 0.4, hedge: 0.4, wall: 0.5 };   // fence, hedge and wall: smashed garden walls and fences (src/walls/fences.js, src/props/props.js)
  // shaking them off (4 Dec 2026, the owner: it almost never goes down): out of sight for HIDE_S seconds, then the heat falls by COOL_RATE a second (five sirens in 20 s)
  const HIDE_S = 3, COOL_RATE = 0.25;
  const MINOR = new Set(['market', 'sidewalk', 'fence', 'hedge', 'wall']);   // mess that adds heat but does not give you away
  const HEAT_RATE = 0.1;   // halved on 22 Nov 2026 (the owner: a little mess and the sirens were full) and halved again on 2 Dec 2026 (the owner: the bars fill up too quickly)
  function chaos(kind, amt) {
    if (busted > 0 || grace > 0) return;
    const lim = LIMIT[kind];
    if (lim) { if (time - (lastAt[kind] ?? -9) < lim) return; lastAt[kind] = time; }
    const was = level(), add = amt ?? GAIN[kind] ?? 0.3; calmT = 0;
    try { dispatchEvent(new CustomEvent('pd-chaos', { detail: { kind, amt: add } })); } catch (e) { /* no events */ }
    heat = clamp(heat + add * HEAT_RATE, 0, 5);   // the level climbs slower than the chaos happens (the owner, 4 Nov); the neighbourhood score above still gets the full event
    if (kind === 'hitcop') heat = Math.max(heat, 1.6);
    if (kind === 'steal') heat = Math.max(heat, 2.6);   // a patrol's own car taken from under it (src/traffic/traffic.js takeVehicle): three sirens at least
    if (!MINOR.has(kind)) { unseenT = 0; spotted(); }
    if (was <= 0 && level() > 0) { spotted(); startT = time + 4.5 + Math.random() * 3; }
    if (was < 3 && level() >= 3) engageAmbient();   // the patrol cars nearby join from three sirens (ESCALATION)
  }

  // ---------- line of sight against the building walls ----------
  const segX = (ax, az, bx, bz, cx, cz, dx, dz) => {
    const d1 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), d2 = (bx - ax) * (dz - az) - (bz - az) * (dx - ax);
    if (d1 * d2 >= 0) return false;
    const d3 = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx), d4 = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx);
    return d3 * d4 < 0;
  };
  function los(ax, az, bx, bz) {
    let hit = false;
    walls2d.query(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), s => { if (!hit && segX(ax, az, bx, bz, s[0], s[1], s[2], s[3])) hit = true; });
    return !hit;
  }

  // ---------- cops ----------
  const isCop = v => !!v.cop;
  function makeCop(v, pursue) {
    v.cop = { id: ++copId, pursue: false, mode: 'road', slot: 0, stuckT: 0, noLosT: 0, keep: false, tx: v.x, tz: v.z };
    if (pursue) engage(v);
    return v;
  }
  function engage(v) {
    const c = v.cop; c.pursue = true; c.keep = true; c.mode = 'road';
    v.boost = 1.35 + 0.07 * level(); v.drv = 1.05;
  }
  function disengage(v) {
    const c = v.cop; if (c.mode === 'direct') toRoad(v);
    c.pursue = false; c.keep = false; v.boost = 1; v.drv = 0.9 + Math.random() * 0.15;
  }
  function toRoad(v) {
    v.cop.mode = 'road'; v.cop.stuckT = 0;
    if (!T.snap(v)) v.hide = true;
  }
  function engageAmbient() {
    for (const v of vs) if (v.cop && !v.cop.pursue && !v.fly && hyp(v.x - car.x, v.z - car.z) < 120) engage(v);   // was 200 m: every patrol in the district joined at once
  }
  function pursuers() { const out = []; for (const v of vs) if (v.cop && v.cop.pursue) out.push(v); return out; }

  // and no car or scooter drives into the sea (a lapa on floats does, and the canotti, src/police/police-canotti.js, go after it): a step onto water is refused as a border is, unless it
  // is already on water (a quay, a bridge) and the step does not take it deeper
  function holdAtSea(v, nx, nz) { return onWater(nx, nz) && (!onWater(v.x, v.z) || sea.shoreAt(nx, nz) >= sea.shoreAt(v.x, v.z)); }

  // Off-graph "box in" driving, 30 Hz from traffic.integrate. Targets a slot around the player; never rams at speed.
  function slotTarget(c) {
    const sp = hyp(car.vx, car.vz), fx = sp > 2 ? car.vx / sp : Math.sin(car.th), fz = sp > 2 ? car.vz / sp : Math.cos(car.th), rx = -fz, rz = fx;
    const lead = clamp(sp * 0.9, 0, 18);
    switch (c.slot % 5) {
      case 0: c.tx = car.x + fx * (5 + lead * 0.5); c.tz = car.z + fz * (5 + lead * 0.5); break;   // closer than before (22 Nov 2026: the police box you in)
      case 1: c.tx = car.x + rx * 2.6 + fx * (0.8 + lead * 0.3); c.tz = car.z + rz * 2.6 + fz * (0.8 + lead * 0.3); break;
      case 2: c.tx = car.x - rx * 2.6 + fx * (0.8 + lead * 0.3); c.tz = car.z - rz * 2.6 + fz * (0.8 + lead * 0.3); break;
      case 3: c.tx = car.x - fx * 4.6; c.tz = car.z - fz * 4.6; break;
      default: c.tx = car.x + rx * 3 + fx * (6 + lead * 0.5); c.tz = car.z + rz * 3 + fz * (6 + lead * 0.5);
    }
  }
  function drive(v, dt) {
    const c = v.cop, ty = v.ty;
    if (v.fly) { T.stepFly(v, dt); return; }
    slotTarget(c);
    const dx = c.tx - v.x, dz = c.tz - v.z, d = hyp(dx, dz);
    const err = wrapPi(Math.atan2(dx, dz) - v.h), maxYaw = Math.max(v.v, 1.6) / ty.rmin;
    v.yaw = clamp(err * 3.2, -maxYaw, maxYaw); v.h += v.yaw * dt;
    const psp = hyp(car.vx, car.vz), pd = hyp(car.x - v.x, car.z - v.z);
    let vd = Math.min(d * 1.1, ty.copV);
    if (Math.abs(err) > 1.0) vd *= 0.5;
    if (pd < 14) vd = Math.min(vd, psp + 5.5);     // close in gently: ramming the lapa at speed just yeets the police car
    v.v += clamp(vd - v.v, -9 * dt, 4.5 * dt);
    if (v.stopT > 0) { v.stopT = Math.max(0, v.stopT - dt); v.v *= 0.9; }
    const nx = v.x + (Math.sin(v.h) * v.v + v.ex) * dt, nz = v.z + (Math.cos(v.h) * v.v + v.ez) * dt;
    if (holdAtSea(v, nx, nz)) { v.v *= 0.6; v.ex *= 0.5; v.ez *= 0.5; c.stuckT = 0; }   // the shore: they stop
    else { v.x = nx; v.z = nz; }
    const damp = Math.exp(-4 * dt); v.ex *= damp; v.ez *= damp;
    for (const o of vs) { // keep clear of the rest of the traffic
      if (o === v || o.fly) continue;
      const ox = v.x - o.x, oz = v.z - o.z; if (ox > 4.5 || ox < -4.5 || oz > 4.5 || oz < -4.5) continue;
      const od = hyp(ox, oz), min = (ty.L + o.ty.L) * 0.32;
      if (od < min && od > 1e-3) { const k = (min - od) * 0.5; v.x += ox / od * k; v.z += oz / od * k; if (!o.cop) { o.x -= ox / od * k; o.z -= oz / od * k; } v.v *= 0.97; }
    }
    T.wallPush(v);
    v.age += dt; v.stuck = 0;
    c.stuckT = v.v < 1 && d > 10 ? c.stuckT + dt : 0;
  }

  // ---------- the canotti (src/police/police-canotti.js) ----------
  const canotti = createCanotti({ scene: env.scene, camera: env.camera, car, sea, T, slotTarget, los, peds: () => peds });
  const heli = createHeli({ scene: env.scene, camera: env.camera, car, T, los, groundY: T.groundY, peds: () => peds });

  // ---------- HUD ----------
  const css = document.createElement('style');
  css.textContent = `
  /* the police line is a part of the map capsule, src/ui.css, under the area and its level (src/ui/danger-hud.js) */
  #pd-wanted { display: none; pointer-events: none; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 6px; margin-top: 5px;
    font-family: 'Racing Sans One','Barlow Condensed',Impact,sans-serif; color: #fff; }   /* the police line stands in the words column, right under the area and its diamonds, which it lines up with */
  #pd-wanted.on { display: flex; }
  #pd-wanted .pw-l { display: flex; align-items: center; gap: 4px; min-width: 0; flex: 1 1 0; }
  #pd-wanted .pw-ico { width: 15px; height: 15px; flex: 0 0 auto; }
  #pd-wanted .pw-ico .d { transform-origin: 12px 18px; }
  #pd-wanted.seen .pw-ico .b1 { animation: pw-b1 .34s steps(1) infinite; } #pd-wanted.seen .pw-ico .b2 { animation: pw-b2 .34s steps(1) infinite; }
  @keyframes pw-b1 { 0% { fill: #f08cb4; } 50% { fill: #1a1114; } } @keyframes pw-b2 { 0% { fill: #1a1114; } 50% { fill: #f08cb4; } }
  #pd-wanted .pw-t { font: 700 11px/1 'Barlow Condensed', system-ui, sans-serif; letter-spacing: .02em; color: #f5a9c9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }   /* the condensed face: RIESTA AMMUCCIATU… does not fit beside the diamonds in Racing Sans One */
  #pd-wanted .pw-pips { display: flex; gap: 2px; flex: 0 0 auto; }
  #pd-wanted .pw-pips i { width: 9px; height: 6px; border-radius: 5px 5px 1px 1px; background: rgba(255,255,255,.08); box-shadow: inset 0 0 0 1.5px rgba(245,169,201,.55); }   /* five sirens, the twin of the quarter's five eyes (src/ui/danger-hud.js) */
  #pd-wanted .pw-pips i.f { background: #e8559a; box-shadow: 0 0 6px #ff4fa3, inset 0 0 0 1.5px #ffd1e6; }
  #pd-wanted .pw-bar { flex: 0 0 100%; height: 2px; margin-top: 3px; border-radius: 1px; background: rgba(255,255,255,.14); overflow: hidden; }   /* how close the escape is, under the line */
  #pd-wanted .pw-bar b { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #f5a9c9, #e8559a); transition: width .3s linear; }
  #pd-wanted.clear .pw-t { color: #fff; text-shadow: 0 0 8px #e8559a; }
  #pd-busted { display: none; transform: skewX(-6deg); box-sizing: border-box; min-width: max(var(--obj), min(300px, 92vw)); max-width: var(--wide); padding: 10px 22px 12px; text-align: center; pointer-events: auto; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
    background: linear-gradient(90deg, rgba(11,7,9,.92), rgba(48,12,32,.9)); border-top: 4px solid #e8559a; border-bottom: 4px solid #1a1114; box-shadow: 0 6px 30px rgba(0,0,0,.55), 0 0 0 2px #e8559a; color: #fff;
    font-family: 'Racing Sans One','Barlow Condensed',Impact,sans-serif; }
  #pd-busted.on { display: block; animation: pd-busted-in .25s ease-out; }
  @keyframes pd-busted-in { from { opacity: 0; transform: skewX(-6deg) scale(.92); } }
  #pd-busted.on.off { animation: pd-busted-out .2s ease-in forwards; pointer-events: none; }   /* sent away: a tap, a click, Enter or A on a pad, or its time is up */
  @keyframes pd-busted-out { to { opacity: 0; scale: .92; } }
  #pd-busted button { display: inline-flex; align-items: center; justify-content: center; min-width: 140px; min-height: 40px; margin: 10px 0 0; padding: 0 18px; border: 0; border-radius: 14px; cursor: pointer; color: #fff; font: 700 15px/1 'Barlow Condensed','Arial Narrow',system-ui,sans-serif; letter-spacing: .08em; text-transform: uppercase; background: #f48fbc; color: #140c11; box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.5); }
  .hz-moment:has(#pd-busted.on) .ev-result { display: none; }   /* one moment at a time: src/ui/hud.js */
  #pd-busted > * { transform: skewX(6deg); }
  @media (max-width: 900px) {   /* a phone: the column it sits in is only as wide as the gap between the bars, so the card hangs centred under the top HUD instead, at its own width */
    #pd-busted { position: absolute; left: 50%; top: calc(var(--mini) + 64px); width: max-content; max-width: 92vw; min-width: 0; transform: translateX(-50%) skewX(-6deg); }
    #pd-busted.on { animation-name: pd-busted-in-n; }
  }
  @keyframes pd-busted-in-n { from { opacity: 0; transform: translateX(-50%) skewX(-6deg) scale(.92); } }
  #pd-busted h3 { margin: 0 0 6px; font-weight: 400; font-size: clamp(18px, min(6vh, 6vw), 42px); line-height: 1; letter-spacing: .06em; white-space: nowrap; text-shadow: 0 0 14px #e8559a, 0 3px 0 #1a1114; }
  #pd-busted p { margin: 0; font: 700 clamp(13px, 2.9vh, 18px)/1.25 system-ui, sans-serif; }
  #pd-busted small { display: block; margin-top: 2px; font: 600 clamp(11px, 2.3vh, 14px)/1.2 system-ui, sans-serif; opacity: .75; }
  #pd-busted .fine { margin-top: 9px; padding-top: 7px; border-top: 1px solid rgba(255,255,255,.3); font-size: clamp(16px, 3.6vh, 24px); letter-spacing: .1em; color: #f5a9c9; }`;
  document.head.appendChild(css);
  const hud = document.createElement('div');
  hud.id = 'pd-wanted';
  hud.innerHTML = `<div class="pw-l"><svg class="pw-ico" viewBox="0 0 24 24"><g class="d"><path class="b1" d="M5 18a7 7 0 0 1 7-9v9z" fill="#f08cb4"/><path class="b2" d="M19 18a7 7 0 0 0-7-9v9z" fill="#1a1114"/></g><rect x="3" y="18" width="18" height="3" rx="1" fill="#e8559a"/><path d="M12 2v3M4.5 5.5l2 2M19.5 5.5l-2 2" stroke="#f5a9c9" stroke-width="1.6" stroke-linecap="round"/></svg><div class="pw-t"></div></div><div class="pw-pips"><i></i><i></i><i></i><i></i><i></i></div><div class="pw-bar"><b></b></div>`;
  // the map capsule (src/ui.css, #pd-card): the area and its danger (src/ui/danger-hud.js) always in the words column (#pd-info), the police line across its bottom only when the police care
  const dangerHud = createDangerHud(car);
  document.getElementById('pd-info').append(...dangerHud.els, hud);
  // the words of the police line: the one place to change them
  const WANTED_TEXT = { escaped: 'SEMINATI!', seen: 'SBIRRI!', alert: 'ACCURA!', hidden: 'AMMÙCCIATI!' };   // short enough for the capsule's row on a phone
  const elT = hud.querySelector('.pw-t'), pips = [...hud.querySelectorAll('.pw-pips i')], elBar = hud.querySelector('.pw-bar b');
  let hLevel = -1, hSeen = null, hText = '', hBar = -1;
  function drawHud() {
    const lv = level(), shown = (lv > 0 || toastT > 0) && !covered();
    dangerHud.draw();
    if (hud.classList.contains('on') !== shown) hud.classList.toggle('on', shown);
    if (!shown) return;
    const txt = toastT > 0 && lv === 0 ? WANTED_TEXT.escaped : seen ? WANTED_TEXT.seen : startT > time && !pursuers().length ? WANTED_TEXT.alert : WANTED_TEXT.hidden;
    if (txt !== hText) { hText = txt; elT.textContent = txt; hud.classList.toggle('clear', toastT > 0 && lv === 0); }
    if (lv !== hLevel) { if (lv > hLevel && hLevel >= 0) { sfx('heat'); popPips(pips, hLevel, lv, 'rgba(232,85,154,.55)'); } hLevel = lv; pips.forEach((p, i) => p.classList.toggle('f', i < lv)); }
    const sn = seen && lv > 0;
    if (sn !== hSeen) { hSeen = sn; hud.classList.toggle('seen', sn); }
    const bar = Math.round(heat / 5 * 100);
    if (bar !== hBar) { hBar = bar; elBar.style.width = bar + '%'; }
  }

  // ---------- busted ----------
  const card = document.createElement('div');
  card.id = 'pd-busted';
  zone('moment').appendChild(card);
  const shut = () => { if (card.classList.contains('on')) card.classList.add('off'); };
  card.addEventListener('animationend', e => { if (e.animationName === 'pd-busted-out') card.classList.remove('on', 'off'); });
  // the player sends the card away and drives on at once; the fine is paid and the police leave you alone as long as before
  function dismiss() { if (busted > 0) { busted = 0; shut(); } }
  onPress(card, dismiss);
  addEventListener('keydown', e => { if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && busted > 0 && !covered()) { e.preventDefault(); dismiss(); } });
  function bust() {
    const lv = Math.max(1, level()), fine = garage.debit(fineFor(lv, garage.cash));
    const line = BUSTED_LINES[(Math.random() * BUSTED_LINES.length) | 0][langIdx()];   // the line in the language shown, no subtitle
    card.innerHTML = `<h3>T’INCUCCIARU!</h3><p>${line}</p><div class="fine">${fine > 0 ? 'MULTA −€' + fine : 'MULTA €0 · SEI AL VERDE'}</div><button type="button"><i class="pdk" data-k="A"></i><span>${langIdx() ? 'Let’s go' : 'Amunì'}</span></button>`;
    sfx('bust'); card.classList.remove('off'); card.classList.add('on'); busted = 4.2; grace = 9; heat = 0; armed = false; bustT = 0; seen = false; unseenT = 0;
    for (const v of pursuers()) disengage(v);
    canotti.release(); heli.release();
    for (const v of blocks) if (!v.dead) T.removeVehicle(v); blocks.length = 0;
    try { dispatchEvent(new CustomEvent('pd-busted', { detail: { fine } })); } catch (e) { /* no events */ }
  }

  // ---------- siren ----------
  const au = { ctx: null, osc: null, gain: null, pan: null, master: null, vol: 0.8 };
  function startAudio() {
    if (au.ctx) { if (au.ctx.state === 'suspended') au.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const c = au.ctx = new AC();
      au.master = c.createGain(); au.master.gain.value = au.vol * 0.16; au.master.connect(c.destination);
      au.pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); au.pan.connect(au.master);
      au.gain = c.createGain(); au.gain.gain.value = 0; au.gain.connect(au.pan);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2300; lp.connect(au.gain);
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320; hp.connect(lp);
      au.osc = c.createOscillator(); au.osc.type = 'sawtooth'; au.osc.frequency.value = 540; au.osc.connect(hp); au.osc.start();
    } catch (e) { au.ctx = null; }
  }
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, startAudio, { passive: true });
  // traffic.update stops being called while the game is paused (or the tab hidden): duck the siren then
  let lastUpd = performance.now();
  setInterval(() => { if (au.ctx && au.gain && performance.now() - lastUpd > 350) au.gain.gain.setTargetAtTime(0, au.ctx.currentTime, 0.05); }, 200);
  function sirenUpdate(near, pan) {
    lastUpd = performance.now();
    const c = au.ctx; if (!c || c.state !== 'running' || !au.osc) return;
    // at a memorial (the Albero Falcone, Via D'Amelio, the stelae) the siren falls silent like the radio, fading back in past HUSH_OUT (the owner, 8 Dec 2026: "very annoying" there)
    const hushK = 1 - memorialHush(camera.position.x, camera.position.z);
    const now = c.currentTime, g = au.vol > 0 && near < 1e8 ? Math.pow(clamp(1 - near / 170, 0, 1), 1.6) * hushK : 0;
    au.gain.gain.setTargetAtTime(g * 0.8, now, 0.1);
    au.osc.frequency.setTargetAtTime((time % 1.1) < 0.55 ? 740 : 560, now, 0.025); // the Italian two-tone "ni-no"
    if (au.pan.pan) au.pan.pan.setTargetAtTime(clamp(pan, -0.8, 0.8), now, 0.12);
  }

  // ---------- roadblocks (four and five sirens) ----------
  // Two cars parked across the road some 70-120 m ahead of where the lapa is going, out of view; they stand there and go once the lapa
  // is far past them, out of view, or the heat is gone. One at a time at four sirens, two at five.
  const blocks = []; let blockT = 3;
  function roadblocks(dt, lv) {
    for (let i = blocks.length - 1; i >= 0; i--) {
      const v = blocks[i], d = hyp(v.x - car.x, v.z - car.z);
      if (v.dead || ((lv < 4 || d > 170) && !T.inView(v.x, 1, v.z, 5)) || d > 320) { if (!v.dead) T.removeVehicle(v); blocks.splice(i, 1); }
    }
    if (lv < 4 || car.agl > 3 || (blockT -= dt) > 0 || blocks.length >= (lv >= 5 ? 4 : 2)) return;
    blockT = 1.5;   // tried again soon if there is no place for one now
    const sp = hyp(car.vx, car.vz); if (sp < 6) return;
    const fx = car.vx / sp, fz = car.vz / sp;
    const ahead = (x, z) => { const dx = x - car.x, dz = z - car.z, d = hyp(dx, dz); return d > 50 && d < 160 && (dx * fx + dz * fz) / d > 0.6; };
    const hid = (x, z) => !los(camera.position.x, camera.position.z, x, z);   // ahead is in view: round a corner, behind the buildings
    const a = T.spawnOn('polizia', 50, 160, ahead, hid); if (!a) return;
    blockT = 14;
    for (const [v, side] of [[a, 1], [T.spawnOn('carab', 50, 160, (x, z) => ahead(x, z) && hyp(x - a.x, z - a.z) < 25, hid), -1]]) {
      if (!v) continue;
      makeCop(v, false); const c = v.cop; c.mode = 'direct'; c.off = true; c.block = true;
      v.h += Math.PI / 2 * side; v.v = 0; blocks.push(v);
    }
  }

  // ---------- per frame ----------
  function tick(dt) {
    const lv = level(), sp = hyp(car.vx, car.vz);
    // chaos that comes from driving rather than from a single hit
    // The walker shares the vehicle's velocity fields and can sprint at 10 m/s.
    if (!car.onFoot && sp > 6.5 && peds && busted <= 0 && grace <= 0 && !(car.agl > 3)) {   // (not up in the air: wings, src/player/vehicle-air.js)
      if (peds.near(car.x, car.z, 11) >= 5) chaos('market', 0.45 * dt);   // a quarter of what it was (22 Nov 2026): a few seconds on a pavement filled the sirens
      if (raisedMask(car.x, car.z) && peds.near(car.x, car.z, 6) >= 2) chaos('sidewalk', 0.3 * dt);
    }
    const ps = pursuers();
    // who can see the lapa?
    let any = false;
    for (const v of ps) {
      const c = v.cop, d = hyp(v.x - car.x, v.z - car.z);
      c.los = d < 75 && !(lv < 3 && car.agl > 6) && los(v.x, v.z, car.x, car.z);   // under three sirens, a lapa that takes off is lost: only the helicopter (from three) looks up
      if (c.los) any = true;
      c.noLosT = c.los ? 0 : c.noLosT + dt;
      if (c.mode === 'road') { // heading away down a long road: turn round
        const da = hyp(v.x - last.x, v.z - last.z);
        c.awayT = da > (c.prevD ?? da) + 0.3 ? (c.awayT || 0) + dt : 0; c.prevD = da;
        if (c.awayT > 1.8 && d > 25 && time > (c.uCool || 0)) { c.awayT = 0; c.uCool = time + 6; T.uturn(v); }
      } else c.prevD = hyp(v.x - last.x, v.z - last.z);
    }
    if (canotti.look()) any = true;   // a canotto sees the lapa too
    if (heli.look()) any = true;   // so does the helicopter, from up there
    seen = any;
    if (any) spotted();
    calmT += dt;
    if (heat > 0 && level() === 0 && !armed) { if (calmT > LET_GO_AFTER) heat = Math.max(0, heat - dt * LET_GO); for (const v of ps) disengage(v); }   // the small offence fades: no 'SEMINATI!', nobody chased you
    else if (heat > 0) {
      if (seen) { unseenT = 0; armed = true; } else { unseenT += dt; if (unseenT > HIDE_S && (armed || time > startT + 15)) heat -= dt * COOL_RATE; } // cops that never found you let the heat go too
      if (heat <= 0) { const chased = armed; heat = 0; armed = false; toastT = 2.6; dispatchEvent(new CustomEvent('pd-escaped', { detail: { chased } }));   // chased: a patrol had you in sight at some point (src/progress/goals.js pays Seminati only then)
        sfx('cool'); for (const v of ps) disengage(v); }
    }
    // box in: close cops with a line of sight leave the road graph and take a slot around the lapa
    let slot = 0;
    for (const v of ps) {
      const c = v.cop, d = hyp(v.x - car.x, v.z - car.z);
      if (v.fly) continue;
      if (c.mode === 'road' && d < 42 && c.los && v.ty.copV) { c.mode = 'direct'; c.stuckT = 0; v.cop.slot = slot++; }
      else if (c.mode === 'direct') {
        if (d > 62 || c.noLosT > 2.5 || c.stuckT > 3) toRoad(v); else c.slot = slot++;
      }
    }
    // busted?
    if (busted <= 0 && grace <= 0 && lv > 0) {
      let n = 0; for (const v of ps) if (!v.fly && v.cop.los && hyp(v.x - car.x, v.z - car.z) < 9.5) n++;   // in sight: not through a wall from the next street
      n += canotti.near(9.5);   // stopped among the canotti on the water is the same
      const air = car.agl > 3 && heli.near(13) && sp < 9;   // up in the air: hovering slowly beside the helicopter is the same
      if ((n > 0 && sp < 3.5 && !(car.agl > 3)) || air) { bustT += dt * (1 + 0.4 * Math.max(0, n - 1)); if (bustT >= (air ? 3 : 2.2)) bust(); } else bustT = Math.max(0, bustT - dt * 0.5);
    }
    // reinforcements: who comes is set by the level (ESCALATION); the first kind short of its number is sent, one every 2.2 s
    if (lv > 0 && (seen || unseenT <= HIDE_S || (!armed && time < startT + 15)) && !canotti.active() && time >= startT && time >= nextSpawn) {   // once they have lost you no new cars come
      const want = ESCALATION[lv - 1], have = { moped: 0, scooter: 0, lapino: 0, car: 0 };
      for (const v of ps) have[kindOf(v)]++;
      const kind = ['car', 'scooter', 'lapino', 'moped'].find(k => have[k] < (want[k] || 0));
      if (kind) {
        const name = kind === 'car' ? (Math.random() < 0.5 ? 'polizia' : 'carab') : kind === 'scooter' ? 'vespaPol' : kind === 'moped' ? 'vespaVig' : 'apePol';
        const v = T.spawnCop(name, kind === 'car' ? 70 : 55, 135, true);
        if (v) { makeCop(v, true); nextSpawn = time + 2.2; } else nextSpawn = time + 0.5;
      }
    }
    roadblocks(dt, lv);
    for (const v of ps) { // lost far behind and out of sight: replace with a closer one
      if (hyp(v.x - car.x, v.z - car.z) > 280 && !T.inView(v.x, 1, v.z, 4)) T.removeVehicle(v);
    }
    // a couple of patrol cars in the normal traffic when all is calm
    if (lv === 0 && busted <= 0 && time >= nextPatrol) {
      nextPatrol = time + (25 + Math.random() * 30) * PF;
      let n = 0; for (const v of vs) if (v.cop) n++;
      stat.rolls++;
      if (Math.random() < PATROL[dangerAt(car.x, car.z) - 1]) {   // fewer patrols the more dangerous the area (src/city/danger.js)
        stat.passes++;
        if (n < 2) { const v = T.spawnCop(Math.random() < 0.5 ? 'polizia' : 'carab', 90, 200); if (v) { makeCop(v, false); stat.spawns++; } }
      }
    }
  }
  const LB = { polizia: [0, 1.62, 0.32], carab: [0, 1.62, 0.32], apePol: [0.42, 1.78, 0.3], vespa: [-0.65, 1.2, 0.1], vespaB: [-0.65, 1.2, 0.1] }; // [z, height, half width] of the light bar per model
  function glow(fx) {
    const pulse = night ? 1 : 0.65, size = night ? 2.6 : 1.9;
    for (const v of vs) {
      const c = v.cop; if (!c || !(c.pursue || c.block)) continue;   // (a roadblock flashes too)
      const lb = LB[v.ty.model]; if (!lb) continue;
      const ph = Math.floor((time * 6 + c.id * 0.37) % 2) === 0, sn = Math.sin(v.h), cs = Math.cos(v.h), y = T.groundY(v.x, v.z) + lb[1] + (v.fly ? v.fly.y : 0);
      if (v.fly) continue;
      const side = (ph ? 1 : -1) * lb[2], zo = lb[0];
      fx.add(v.x + sn * zo + cs * side, y, v.z + cs * zo - sn * side, ph ? 0.2 : 1, ph ? 0.4 : 0.15, ph ? 1 : 0.15, size * pulse * 1.15);
      fx.add(v.x + sn * zo - cs * side * 0.2, y - 0.02, v.z + cs * zo + sn * side * 0.2, ph ? 0.1 : 0.5, ph ? 0.15 : 0.1, ph ? 0.6 : 0.1, size * 0.45 * pulse);
    }
  }

  // a blessing at the shrine of Santa Rosalia (src/events/friend-stops.js): the chase is over and the neighbourhoods forget what you did
  // an on-foot job is on (src/jobs/job-civic.js 'pd-police-quiet' { on }): no chase while it runs, it would only confuse (the owner, 6 Dec 2026)
  let quiet = false;
  addEventListener('pd-police-quiet', e => { quiet = !!e.detail?.on; if (quiet) { heat = 0; armed = false; bustT = 0; seen = false; unseenT = 0; toastT = 0; for (const v of pursuers()) disengage(v); } });
  addEventListener('pd-blessed', () => { heat = 0; armed = false; bustT = 0; seen = false; unseenT = 0; toastT = 0; grace = Math.max(grace, 5); for (const v of pursuers()) disengage(v); });

  function update(dt, fx) {
    time += dt;
    // back on the menu the chase is over: no wanted line and no siren behind the title screen, and nothing waiting on the next drive
    if (heat > 0 && document.documentElement.classList.contains('pd-title')) { heat = 0; armed = false; bustT = 0; seen = false; unseenT = 0; toastT = 0; for (const v of pursuers()) disengage(v); }
    if (toastT > 0) toastT -= dt;
    if (busted > 0) { busted -= dt; if (busted <= 0) shut(); }
    if (quiet) { grace = Math.max(grace, 0.5); heat = 0; }
    if (grace > 0) grace -= dt;
    tickT += dt;
    if (tickT >= 0.25) { const d = tickT; tickT = 0; tick(d); }
    // siren: the nearest chasing car sets the volume and the pan
    let near = 1e9, pan = 0;
    if (heat > 0) for (const v of vs) {
      if (!v.cop || !v.cop.pursue || v.fly) continue;
      const d = hyp(v.x - camera.position.x, v.z - camera.position.z);
      if (d < near) { near = d; const rx = Math.cos(camera.rotation.y), rz = -Math.sin(camera.rotation.y); pan = ((v.x - camera.position.x) * rx + (v.z - camera.position.z) * rz) / (d + 8); }
    }
    sirenUpdate(near, pan);
    canotti.update(dt, level(), busted > 0 || time < startT);
    heli.update(dt, level(), busted > 0);
    glow(fx);
    canotti.glow(fx, night, time);
    heli.glow(fx, night, time);
    drawHud();
  }
  // the lapa is frozen while the busted card is up (120 Hz hook from traffic.collidePlayer)
  function collide(pc) { if (busted > 0) { pc.vx = pc.vz = pc.w = pc.vf = 0; } }

  if (location.search.includes('debug')) window.pdPolice = { stat, vs, chaos, level, canotti, heli, heat: () => heat, T, blocks, dbg: () => ({ time, startT, nextSpawn, seen, unseenT, armed, boats: canotti.active() }) };   // test hook
  return {
    update, drive, chaos, aim: () => last, collide, isCop, makeCop, engage,
    stat, heat: () => heat, level, isNight: () => night,
    bindPedestrians(api) { peds = api; api.onKnock?.(() => chaos('knock')); },
    setVolume(v) { au.vol = clamp(+v || 0, 0, 1); if (au.master) au.master.gain.value = au.vol * 0.16; },
  };
}
