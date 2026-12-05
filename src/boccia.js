// "A Boccia", the last level of the Cafuḍḍa (the owner, 5 December 2026): one in the middle and everybody else slapping them at once. Two quick presses of the slap button
// pick a victim (the nearest car, police car or person in front within VICTIM m, else the nearest all round); up to CROWD people of the street within GATHER m of it drop what they are
// doing, run in, ring it and slap it together for LASTS seconds, then it flies (as the Timpulata sends it) and the crowd walks off. Where the street is empty a few come running from
// just off the screen, so a Boccia always happens. Unlike the Tempiesta (the player's own whirl of hands all round), here the hands are the crowd's, all on one victim.
// The crowd are the street's own people taken out of the crowd (pedestrians.recruit) and played as scripted people until they have walked off; the car is held where it is (traffic.pin).
import * as THREE from 'three';
import { handArt } from './slap.js';
import { sfx } from './sfx.js';
import { nearAlbero, ALBERO_XZ, QUIET_R } from './albero-falcone.js';

const VICTIM = 25, GATHER = 30, CROWD = 6, AT_LEAST = 4, LASTS = 2, GATHER_MAX = 3, REST = 12, TICK = 0.13, SCATTER = 3.5, SCATTER_MAX = 9;   // metres, seconds
const STREET = ['coppola', 'coppola2', 'nonno', 'nonna', 'ragazzo', 'ragazzo2', 'borsa', 'signora', 'suit', 'tuta', 'teen'];   // who comes running from off the screen
const CALLS = ['A BOCCIA!', 'TUTTI SUPRA!', 'DUNACCILLI!'];

export function createBoccia({ scene, camera, pedestrians, traffic, groundY, shout, shake }) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: handArt(), alphaTest: 0.4, side: THREE.DoubleSide, toneMapped: false }), CROWD * 2);
  mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tw = new THREE.Quaternion(), roll = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), pr = new THREE.Vector3();
  let phase = 0, t = 0, rest = 0, tick = 0, vic = null, crowd = [], fromX = 0, fromZ = 0;   // phase 0 idle, 1 running in, 2 slapping, 3 walking off

  // the Albero Falcone is left alone (src/albero-falcone.js): no victim and nobody of the crowd inside its quiet circle, and nobody's straight run in or off crosses it
  const crosses = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((ALBERO_XZ[0] - x0) * dx + (ALBERO_XZ[1] - z0) * dz) / l2));
    return nearAlbero(x0 + dx * u, z0 + dz * u, QUIET_R + 1);
  };
  const vx = () => (vic.car ? vic.car.x : vic.x), vz = () => (vic.car ? vic.car.z : vic.z);
  const offScreen = (x, y, z) => { pr.set(x, y + 1, z).project(camera); return pr.z > 1 || Math.abs(pr.x) > 1.08 || Math.abs(pr.y) > 1.08; };
  function spotOffScreen(cx, cz) {   // somewhere 13 to 18 m from the victim that the camera does not see, on ground people walk on where possible
    let best = null;
    for (let k = 0; k < 28; k++) {
      const a = Math.random() * Math.PI * 2, r = 13 + Math.random() * 5, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!offScreen(x, groundY(x, z), z) || crosses(x, z, cx, cz)) continue;
      if (pedestrians.walkAt(x, z)) return [x, z];
      best ||= [x, z];
    }
    return best || (crosses(cx + 16, cz, cx, cz) ? [cx - 16, cz] : [cx + 16, cz]);
  }
  function ringUp() {   // a place on the ring for each, in the order they stand round the victim, and off they run
    const cx = vx(), cz = vz(), R = vic.car ? vic.car.ty.L / 2 + 0.9 : 1.1;
    for (const c of crowd) { const i = pedestrians.info(c.id); c.b = i ? Math.atan2(i.x - cx, i.z - cz) : 0; }
    crowd.sort((a, b) => a.b - b.b);
    const a0 = crowd.length ? crowd[0].b : 0;
    crowd.forEach((c, k) => {
      const a = a0 + k * Math.PI * 2 / crowd.length, x = cx + Math.sin(a) * R, z = cz + Math.cos(a) * R, i = pedestrians.info(c.id);
      const d = i ? Math.hypot(x - i.x, z - i.z) : 0;
      c.there = false; c.sx = x; c.sz = z;
      pedestrians.walkTo(c.id, x, z, Math.min(9, Math.max(4.5, d / 2.2)), () => { c.there = true; pedestrians.face(c.id, vx(), vz()); pedestrians.setBounce(c.id, true); });
    });
  }
  function scatter(cx, cz) {   // everybody walks off, away from (cx, cz)
    mesh.visible = false;
    for (const c of crowd) {
      const i = pedestrians.info(c.id); if (!i) continue;
      let a = Math.atan2(i.x - cx, i.z - cz) + (Math.random() - 0.5) * 0.8;
      for (let k = 0; k < 6 && crosses(i.x, i.z, i.x + Math.sin(a) * 20, i.z + Math.cos(a) * 20); k++) a += Math.PI / 3;   // walk off the other way round the Albero Falcone
      pedestrians.setBounce(c.id, false); pedestrians.walkTo(c.id, i.x + Math.sin(a) * 20, i.z + Math.cos(a) * 20, 4 + Math.random());
    }
    phase = 3; t = 0; rest = REST;
  }
  function clear() {
    for (const c of crowd) pedestrians.remove(c.id);
    crowd = [];
    if (vic) { if (vic.car) { vic.car.h = vic.h0; vic.car.roll = vic.r0; traffic.pin(vic.car, 0); } if (vic.id) pedestrians.remove(vic.id); }
    vic = null; phase = 0; mesh.visible = false;
  }

  return {
    active: () => phase !== 0,
    state: () => ({ phase, t, rest, crowd: crowd.length, there: crowd.filter(c => c.there).length, at: vic ? [vx(), vz()] : null, people: crowd.map(c => { const i = pedestrians.info(c.id); return i ? [i.x, i.z] : null; }), victim: vic ? (vic.car ? 'car:' + vic.car.ty.model + (vic.car.cop ? ':cop' : '') : 'person') : null }),   // for the tests (?debug)
    ready: () => phase === 0 && rest <= 0,
    // two quick presses on foot at (x, z) facing (fx, fz): true when a Boccia starts
    call(x, z, fx, fz) {
      if (phase !== 0 || rest > 0) return false;
      const quiet = (a, b) => nearAlbero(a, b, QUIET_R + 2);
      const car = traffic.pick(x, z, fx, fz, VICTIM, (a, b, v) => quiet(a, b) || v.civ || v.reckless),   // (not the car or scooter of a civic offence: src/job-civic.js has its own ending for them)
        man = pedestrians.nearestPerson(x, z, fx, fz, VICTIM, quiet);
      const useCar = car && (!man || (car.ahead !== man.ahead ? car.ahead : car.d - car.v.ty.L * 0.4 <= man.d));
      if (useCar) { vic = { car: car.v, h0: car.v.h, r0: car.v.roll || 0 }; traffic.pin(car.v, 99); }
      else if (man) {
        const r = pedestrians.recruit(man.x, man.z, 0.05, 1)[0]; if (!r) return false;
        const id = pedestrians.spawnScripted(r.v, r.x, r.z); if (id < 0) return false;
        pedestrians.face(id, x, z); vic = { id, v: r.v, x: r.x, z: r.z };
      } else return false;
      fromX = x; fromZ = z;
      const cx = vx(), cz = vz();
      for (const r of pedestrians.recruit(cx, cz, GATHER, CROWD, (a, b) => nearAlbero(a, b, QUIET_R + 1) || crosses(a, b, cx, cz))) { const id = pedestrians.spawnScripted(r.v, r.x, r.z); if (id >= 0) crowd.push({ id }); }
      while (crowd.length < AT_LEAST) {
        const [sx, sz] = spotOffScreen(cx, cz), id = pedestrians.spawnScripted(STREET[(Math.random() * STREET.length) | 0], sx, sz);
        if (id < 0) break; crowd.push({ id });
      }
      if (!crowd.length) { clear(); return false; }
      ringUp();
      phase = 1; t = 0; tick = 0;
      shout?.(cx, groundY(cx, cz) + 2.2, cz, CALLS[(Math.random() * CALLS.length) | 0]);
      sfx('swish', 1);
      return true;
    },
    update(dt, px, pz) {
      if (rest > 0) rest -= dt;
      if (phase === 0 || dt <= 0) return;
      t += dt;
      if (vic && Math.hypot(vx() - px, vz() - pz) > 160) { clear(); rest = REST; return; }   // the player is long gone (a teleport, a respawn)
      if (vic && vic.car && (vic.car.dead || vic.car.fly || !traffic.vehicles.includes(vic.car))) { traffic.pin(vic.car, 0); vic = null; scatter(px, pz); return; }   // the car went (despawned, or hit by something else)
      if (phase === 1) {
        if (crowd.every(c => c.there) || t > GATHER_MAX) { phase = 2; t = 0; mesh.visible = true; }
        return;
      }
      if (phase === 2) {
        const cx = vx(), cz = vz(), gy = groundY(cx, cz);
        if (vic.car) { vic.car.h = vic.h0 + Math.sin(t * 23) * 0.07; vic.car.roll = vic.r0 + Math.sin(t * 31) * 0.05; }
        else if (vic.id) { const c = pedestrians.puppet(vic.id); if (c) { c.roll = Math.sin(t * 19) * 0.3; c.th += dt * 6; } }
        camera.getWorldQuaternion(q);
        let n = 0;
        crowd.forEach((c, k) => {
          const i = pedestrians.info(c.id); if (!i) return;
          if (c.there) pedestrians.face(c.id, cx, cz);
          if (!c.there && Math.hypot(i.x - c.sx, i.z - c.sz) > 1.5) return;   // still running: no hands yet
          for (let h = 0; h < 2; h++) {
            const ph = t * 15 + k * 1.9 + h * Math.PI, u = 0.45 + 0.3 * (0.5 + 0.5 * Math.sin(ph));
            p.set(i.x + (cx - i.x) * u + (h ? 0.25 : -0.25) * Math.cos(c.b), gy + 1.05 + 0.25 * Math.sin(ph * 0.7) + h * 0.2, i.z + (cz - i.z) * u - (h ? 0.25 : -0.25) * Math.sin(c.b));
            const k2 = 0.75 + 0.3 * Math.sin(ph); s.set(h ? k2 : -k2, k2, k2);
            mesh.setMatrixAt(n++, m.compose(p, tw.copy(q).multiply(roll.setFromAxisAngle(Z, Math.sin(ph) * 0.9)), s));
          }
        });
        mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
        if ((tick -= dt) <= 0) { tick = TICK; sfx(Math.random() < 0.75 ? 'slap' : 'swish', 0.75); }
        if (t < LASTS) return;
        // the end: the victim flies away from the player, the crowd walks off
        mesh.visible = false;
        const dx = cx - fromX, dz = cz - fromZ, d = Math.hypot(dx, dz) || 1;
        if (vic.car) { vic.car.h = vic.h0; vic.car.roll = vic.r0; traffic.yeet(vic.car, cx - dx / d, cz - dz / d, 10); }
        else if (vic.id) { pedestrians.remove(vic.id); pedestrians.fling(vic.v, cx, cz, dx / d, dz / d); }
        sfx('slap', 1); shake?.(0.4);
        vic = null; scatter(cx, cz);
        return;
      }
      // phase 3: each one goes once out of sight (or after SCATTER_MAX seconds whatever happens), back to being the street's crowd
      crowd = crowd.filter(c => {
        const i = pedestrians.info(c.id);
        if (i && t < SCATTER_MAX && (t < SCATTER || !offScreen(i.x, i.y, i.z))) return true;
        pedestrians.remove(c.id); return false;
      });
      if (!crowd.length) phase = 0;
    },
    cancel() { if (phase !== 0) { clear(); rest = REST; } },
  };
}
