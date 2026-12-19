// One nearby driver can challenge the player. The traffic solver owns braking
// and horns. The fight system takes ownership of the puppet at the challenge.
const cars = new Set(['panda','punto','smart','taxi','van']);
const warnings = [
  ['Amunì, ca mi squagghia u gelatu!', 'Move it, my ice cream’s melting!'],
  ['Chi aspetti, u tram?', 'What are you waiting for, the tram?'],
  ['Ci àiu a fari u giru di Sicilia?', 'Do I have to go round Sicily?']
];

export function createRoadRage({traffic, car, peds, solid, say, available, challenge}) {
  let scene = null, wait = 0;
  function clear(delay = 12) {
    const s = scene;
    if (s.id != null) peds.remove(s.id);
    if (s.v.id === s.vehicleId && s.door) s.v.driverOut = false;
    scene = null;
    wait = delay;
  }
  function enter(phase) { scene.phase = phase; scene.t = 0; }
  function door(v) {
    const fx = Math.sin(v.h), fz = Math.cos(v.h);
    for (const side of [-1,1]) {
      const off = side * (v.ty.W / 2 + .46);
      const x = v.x + off * fz, z = v.z - off * fx;
      const ax = x + fx * (v.ty.L / 2 + .28), az = z + fz * (v.ty.L / 2 + .28);
      if (!peds.walkAt(x,z) || !peds.walkAt(ax,az)) continue;
      if (solid?.(x,z,.24) || solid?.(ax,az,.24) || solid?.((ax+x)/2,(az+z)/2,.24)) continue;
      // Check the entire way to the bonnet against neighbouring vehicles.
      if (traffic.vehicles.some(o => o !== v && !o.dead && !o.fly &&
          Math.hypot((x+ax)/2-o.x,(z+az)/2-o.z) < (o.ty.L+v.ty.L)/2 &&
          [0,.5,1].some(k => {
            const dx=x+(ax-x)*k-o.x, dz=z+(az-z)*k-o.z, sn=Math.sin(o.h), cs=Math.cos(o.h);
            return Math.abs(dx*sn+dz*cs)<o.ty.L/2+.28 && Math.abs(dx*cs-dz*sn)<o.ty.W/2+.28;
          }))) continue;
      return {x,z,ax,az};
    }
  }
  function start(v) {
    const who = Math.imul(v.id + 1, 0x9E3779B1) >>> 3; // seat zero in seatPeople
    scene = {v,vehicleId:v.id,who,phase:'waiting',t:0,patience:3.2 + (who % 22)*.1,grace:0};
  }
  function confront(hit) {
    const s = scene;
    if (!car.onFoot || !s?.actor || s.id == null || s.phase === 'returning') return;
    const a = s.actor;
    if (Math.hypot(car.x-a.x,car.z-a.z) > (hit ? 2.4 : 5.5)) return;
    a.cursing = false;
    if (!challenge(s.id,a.v,hit)) return;
    s.id = null; // The chase, ring transition and cleanup now belong to Sciarra.
    enter('challenge');
    return a;
  }
  function update(dt) {
    if (!scene) {
      if ((wait -= dt) > 0) return;
      wait = .25;
      if (!available() || !traffic?.vehicles || !peds.driverVariant) return;
      let pick, best = 10;
      for (const v of traffic.vehicles) {
        if (!v.playerBlocked || v.dead || v.fly || v.driverOut || v.cop || v.civ ||
            v.tour || v.vendorId !== undefined || !cars.has(v.ty.model)) continue;
        const d = Math.hypot(car.x-v.x,car.z-v.z);
        if (d < best) { best = d; pick = v; }
      }
      if (pick) start(pick);
      return;
    }
    const s = scene, v = s.v;
    s.t += dt;
    if (v.dead || v.fly || v.hide || v.id !== s.vehicleId || !traffic.vehicles.includes(v)) return clear();
    if (s.phase === 'challenge') {
      if (available() || s.t > 20) clear(30);
      return;
    }
    if (!available() || Math.hypot(car.x-v.x,car.z-v.z) > 24) return clear();
    if (s.phase === 'waiting') {
      if (!v.playerBlocked) return clear(.4);
      if (s.t < s.patience) return;
      const d = door(v), variant = peds.driverVariant(s.who);
      if (!d || variant == null) return clear(4);
      const id = peds.spawnScripted(variant,d.x,d.z);
      if (id < 0) return clear(4);
      s.id = id;
      s.actor = peds.puppet(id);
      s.actor.appearanceId = s.who;
      s.door = d;
      v.driverOut = true;
      peds.walkTo(id,d.ax,d.az,1.9);
      enter('approach');
      return;
    }
    if (peds.puppet(s.id) !== s.actor) return clear();
    if (s.phase === 'returning') {
      if (s.actor.state !== 'walk' || s.t > 3) clear(20);
      return;
    }
    // Allow time for the player to step out and walk round the bonnet.
    s.grace = v.playerBlocked ? 0 : s.grace + dt;
    const close = car.onFoot && Math.hypot(s.actor.x-car.x,s.actor.z-car.z) < 5.5;
    if ((!close && s.grace > .8) || s.t > 7) {
      s.actor.cursing = false;
      peds.walkTo(s.id,s.door.x,s.door.z,1.65);
      enter('returning');
    } else if (s.phase === 'approach') {
      if (s.actor.state === 'walk') return;
      enter('warning');
      s.actor.cursing = true;
      peds.face(s.id,car.x,car.z);
      say(s.actor,...warnings[s.who % warnings.length]);
    } else {
      peds.face(s.id,car.x,car.z);
      if (s.phase === 'warning' && s.t > (s.honked ? .85 : 2.4)) {
        say(s.actor,...(s.honked ? ['E chi suoni, a banda?', 'What’s that, a brass band?'] :
          ['Ma chi fa, ti vo’ sciarriari?', 'Are you looking for a fight?']));
        enter('angry');
      } else if (s.phase === 'angry' && s.t > 1.4 && close) confront(false);
    }
  }
  function horn() {
    if (!scene || scene.honked) return;
    scene.honked = true;
    scene.patience = Math.max(2.3,scene.patience - 2.9);
  }
  return { update, horn, strike:()=>confront(true), inspect:()=>scene };
}
