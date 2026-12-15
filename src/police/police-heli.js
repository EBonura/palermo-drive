import { airframe, airframeMaterial } from './airframe.js';
import { vehicleTier, vehicleSpan } from '../vehicles/detail.js';
// The police helicopter: it goes after a lapa that flies away from a chase on its wings (src/player/vehicle-air.js). Owned by the traffic work; driven by src/police/police.js.
//
// Escalation (7 Dec 2026): it comes from three sirens when the lapa flies, and at five sirens it is always up, watching the streets too.
// Players, Dec 2026: "the police should have a helicopter, so we can have chases when flying too". While the police want you (heat level 1+) and the lapa is up in the air,
// one helicopter comes in from out of view and holds station a little behind and above the lapa, at a top speed a touch under the wings' cap, so a straight run at full
// throttle slowly loses it but a slow or turning lapa does not. It sees the lapa within SEE metres while it flies (nothing up there to hide behind), so the heat does not
// fade; landed, it sees it only within SEE_LOW (and a wall between them hides it, the same line of sight as the cars). Hovering slowly next to it in the air is a bust,
// as stopping among the cars is on the road. With the heat gone, or the lapa landed and lost for a while, it climbs away and goes once out of view.
// Built in code like every model: a blue and white body, a glass bubble, a tail boom with its fin, skids, and two rotors spun as separate meshes. The two officers
// in the cockpit are sprites of the crowd, seated, as on the canotti (src/police/police-canotti.js): people are never modelled. No allocation per frame.
import * as THREE from 'three';


const hyp = (a, b) => Math.sqrt(a * a + b * b);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const wrapPi = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

const VMAX = 41;          // m/s, the wings' cap is 45 (src/player/vehicle-air.js CAP)
const BEHIND = 16, ABOVE = 7;   // station: this far behind the lapa and above it
const SEE = 110, SEE_LOW = 55;   // how far it sees the lapa: in the air, and once landed
const LOST = 14;          // seconds without seeing a landed lapa before it gives up
const MIN_AGL = 6;        // the lapa counts as flying above this height over the ground
const LB = [0, -0.35, -0.2];   // the light bar under the cabin (x, y, z from the rotor hub base)

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function rotorGeometry(r,w,flat=false){
  const arm = flat ? new THREE.PlaneGeometry(r*2,w).rotateX(-Math.PI/2) : new THREE.BoxGeometry(r*2,.04,w);
  const g=new THREE.BufferGeometry(),idx=Array.from(arm.index.array);
  if(flat) idx.push(...idx.slice().reverse());
  for(const attr of ['position','normal']){
    const a=arm.attributes[attr].array, data=new Float32Array(a.length*2);
    data.set(a);
    for(let i=0;i<a.length;i+=3){
      data[a.length+i]=a[i+2]; data[a.length+i+1]=a[i+1]; data[a.length+i+2]=-a[i];
    }
    g.setAttribute(attr,new THREE.BufferAttribute(data,3));
  }
  g.setIndex(idx.concat(idx.map(i=>i+arm.attributes.position.count)));
  arm.dispose();
  return g;
}

export function createHeli({ scene, camera, car, T, los, groundY, peds }) {
  const h = { on: false, leave: false, x: 0, y: 0, z: 0, hd: 0, vx: 0, vy: 0, vz: 0, spin: 0, lostT: 0, los: false, crew: [-1, -1] };
  let span, tier;
  const levels = [], blades = [];
  let body = null, main = null, tail = null, time = 0, active = false, coolT = 0;
  const CREW_X = 0.32, CREW_Y = 1.05, CREW_Z = 0.75;
  h.seat = [-1, 1].map(sx => o => { const s = Math.sin(h.hd), c = Math.cos(h.hd); o.x = h.x + c * sx * CREW_X + s * CREW_Z; o.z = h.z - s * sx * CREW_X + c * CREW_Z; o.y = h.y + CREW_Y; o.th = h.hd; });
  function embark() {
    const P = peds && peds(); if (!P || !P.spawnScripted || !P.attachTo) return;
    for (let k = 0; k < 2; k++) { const id = h.crew[k] = P.spawnScripted('carabiniere', h.x, h.z); if (id >= 0) { P.setSize?.(id, 0.8); P.attachTo(id, h.seat[k], { seated: true }); } }
  }
  function land() { const P = peds && peds(); for (let k = 0; k < 2; k++) { if (h.crew[k] >= 0 && P) P.remove(h.crew[k]); h.crew[k] = -1; } }
  function build() {
    const mat = airframeMaterial();
    const high = levels[0] = levels[1] = airframe(0); span = vehicleSpan(high);
    body = new THREE.Mesh(high, mat); body.name = 'patrol-helicopter';
    const rm = new THREE.MeshLambertMaterial({ color: 0x2a2d31, transparent: true, opacity: 0.55, depthWrite: false });   // a spinning rotor reads as a blur
    main = new THREE.Mesh(rotorGeometry(4.6, 0.28), rm); tail = new THREE.Mesh(rotorGeometry(0.7, 0.12), rm);
    blades[0] = [main.geometry,tail.geometry];
    for (const m of [body, main, tail]) { m.matrixAutoUpdate = false; m.visible = false; scene.add(m); }
  }
  const carY = () => car.flying && Number.isFinite(car.fy) ? car.fy : groundY(car.x, car.z);
  const flying = () => !!car.flying && car.agl > MIN_AGL;
  function spawn() {   // out of view, 100 to 140 m away, up high
    let bx = 0, bz = 0, ok = false;
    for (let k = 0; k < 12 && !ok; k++) {
      const a = Math.random() * Math.PI * 2, r = 100 + Math.random() * 40; bx = car.x + Math.cos(a) * r; bz = car.z + Math.sin(a) * r;
      ok = !T.inView(bx, carY() + 30, bz, 8);
    }
    Object.assign(h, { on: true, leave: false, x: bx, z: bz, y: carY() + 30, hd: Math.atan2(car.x - bx, car.z - bz), vx: 0, vy: 0, vz: 0, lostT: 0 });
    if (!body) build();
    embark();
  }
  function remove() { h.on = false; land(); for (const m of [body, main, tail]) if (m) m.visible = false; }

  function update(dt, lv, calm) {   // lv: the heat level; calm: no chase now (busted card, a quarter hunting the lapa)
    time += dt;
    const want = lv >= 3 && !calm, always = lv >= 5;   // the escalation: from three sirens if you fly, at five always up
    if (want && (flying() || always)) { active = true; } else if (!want) active = false;
    if (active && !h.on && (coolT -= dt) <= 0) { spawn(); coolT = 4; }
    if (!h.on) return;
    if (!want || (!flying() && !always && h.lostT > LOST)) { h.leave = true; active = false; }
    // the target: station behind and above the lapa (its heading from its velocity, or the way it faces when slow), or up and away when leaving
    const cy = carY(), csp = hyp(car.vx, car.vz);
    let tx, ty, tz;
    if (h.leave) { const dx = h.x - car.x, dz = h.z - car.z, d = Math.max(1, hyp(dx, dz)); tx = h.x + dx / d * 50; tz = h.z + dz / d * 50; ty = h.y + 20; }
    else {
      const fx = csp > 3 ? car.vx / csp : Math.sin(car.th || 0), fz = csp > 3 ? car.vz / csp : Math.cos(car.th || 0);
      tx = car.x - fx * BEHIND; tz = car.z - fz * BEHIND; ty = Math.max(cy + ABOVE, groundY(tx, tz) + (flying() ? 12 : 35));   // over a landed lapa it watches from higher up
    }
    // steer: a speed towards the target, eased; a top speed a touch under the wings' cap
    const dx = tx - h.x, dz = tz - h.z, dy = ty - h.y, d = hyp(dx, dz);
    let want2 = Math.min(VMAX, d * 1.2 + (h.leave ? 25 : 0)); if (!h.leave && d < 30) want2 = Math.min(VMAX, Math.max(want2, csp * 0.98));
    const ux = d > 1e-3 ? dx / d : 0, uz = d > 1e-3 ? dz / d : 0, k = 1 - Math.exp(-1.6 * dt);
    h.vx += (ux * want2 - h.vx) * k; h.vz += (uz * want2 - h.vz) * k; h.vy += (clamp(dy * 1.5, -12, 14) - h.vy) * k;
    h.x += h.vx * dt; h.z += h.vz * dt; h.y += h.vy * dt;
    const gy = groundY(h.x, h.z) + 8; if (h.y < gy) { h.y = gy; h.vy = Math.max(0, h.vy); }   // never below the roofs' street level plus a margin
    // face the lapa while near, the way it goes while far
    const face = d < 40 && !h.leave ? Math.atan2(car.x - h.x, car.z - h.z) : Math.atan2(h.vx, h.vz);
    h.hd += clamp(wrapPi(face - h.hd), -1.8 * dt, 1.8 * dt);
    const dd = hyp(h.x - car.x, h.z - car.z);
    if (h.leave ? (dd > 160 && !T.inView(h.x, h.y, h.z, 8)) || dd > 420 : dd > 600) { remove(); return; }
    // draw: nose down into the speed, banked into the turns
    const fwd = h.vx * Math.sin(h.hd) + h.vz * Math.cos(h.hd), side = h.vx * Math.cos(h.hd) - h.vz * Math.sin(h.hd);
    _e.set(clamp(fwd / VMAX, -1, 1) * 0.28, h.hd, clamp(-side / VMAX, -1, 1) * 0.35);
    _q.setFromEuler(_e);
    if (camera) {
      const next = vehicleTier(tier,span,h.x,h.y,h.z,camera);
      if (tier !== next) {
        tier = next;
        body.geometry = levels[next] ??= airframe(next);
        const pair = blades[next>=4?1:0] ??= [rotorGeometry(4.6,.28,true),rotorGeometry(.7,.12,true)];
        main.geometry = pair[0];
        tail.geometry = pair[1];
      }
    }
    body.matrix.compose(_p.set(h.x, h.y, h.z), _q, _s.set(1, 1, 1));
    h.spin += dt * 38;
    _m.makeRotationY(h.spin); main.matrix.copy(body.matrix).multiply(_m.setPosition(0, 2.9, 0));
    _m.makeRotationX(h.spin * 1.6); tail.matrix.copy(body.matrix).multiply(_m.setPosition(0.14, 2.3, -4.25));
    _m.makeRotationZ(Math.PI / 2); tail.matrix.multiply(_m);
    body.visible = main.visible = tail.visible = true;
    body.matrixWorldNeedsUpdate = main.matrixWorldNeedsUpdate = tail.matrixWorldNeedsUpdate = true;   // (matrixAutoUpdate is off: three only copies the matrix when told)
  }
  function look() {   // a few times a second (src/police/police.js tick)
    if (!h.on || h.leave) { h.los = false; return false; }
    const d = hyp(h.x - car.x, h.z - car.z);
    h.los = flying() ? d < SEE : d < SEE_LOW && los(h.x, h.z, car.x, car.z);
    h.lostT = h.los ? 0 : h.lostT + 0.25;
    return h.los;
  }
  // close by in the air: how many (0 or 1) are within r of the lapa, in three dimensions
  const near = r => h.on && !h.leave && hyp(hyp(h.x - car.x, h.z - car.z), h.y - carY()) < r ? 1 : 0;
  function glow(fx, night, t) {
    if (!h.on) return;
    const s = Math.sin(h.hd), c = Math.cos(h.hd), ph = Math.floor(t * 5) % 2 === 0, size = night ? 2.6 : 1.9;
    const x = h.x + s * (LB[2] + 0.6), z = h.z + c * (LB[2] + 0.6), y = h.y + 0.85;
    fx.add(x + c * 0.5, y, z - s * 0.5, ph ? 0.2 : 1, ph ? 0.4 : 0.15, ph ? 1 : 0.15, size);
    fx.add(x - c * 0.5, y, z + s * 0.5, ph ? 1 : 0.2, ph ? 0.15 : 0.4, ph ? 0.15 : 1, size);
    if (night) fx.add(h.x + s * 1.5, h.y + 0.9, h.z + c * 1.5, 1, 0.97, 0.8, 4.5);   // the searchlight
    if (Math.floor(t * 1.2) % 2 === 0) fx.add(h.x - s * 4.3, h.y + 2.9, h.z - c * 4.3, 1, 0.1, 0.1, 0.9);   // the red beacon on the fin
  }
  const release = () => { if (h.on) h.leave = true; active = false; };
  return { update, look, near, glow, release, active: () => h.on && !h.leave, h };
}
