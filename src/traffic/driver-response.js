// Actual bumper clearance ahead of the driver's nose. An actor beside the
// car, or on another deck, should never trigger an argument with the driver.
export function playerClearance(v, car, sin, cos, footprint, radius, playerLevel) {
  const dx=car.x-v.x, dz=car.z-v.z;
  const half=v.ty.L*.5, reach=half+radius+5;
  if (Math.abs(dx)>reach || Math.abs(dz)>reach) return Infinity;
  const fx=Math.sin(v.h), fz=Math.cos(v.h), along=dx*fx+dz*fz;
  if (along<=0 || along>reach) return Infinity;
  const front=Math.abs(fx*sin+fz*cos), side=Math.abs(fx*cos-fz*sin);
  const width=car.onFoot ? radius : front*footprint.hw+side*footprint.hl;
  if (Math.abs(dx*fz-dz*fx)>=v.ty.W*.5+width+.05 || !playerLevel(v,v.route[0])) return Infinity;
  return along-half-(car.onFoot ? radius : front*footprint.hl+side*footprint.hw);
}

export function stoppedDriver(v, gap, still, dt, honk) {
  const blocked=still && gap<4.25 && v.v<.6 && !(v.rv>.05) &&
    (v.driverOut || !(v.sigHold || v.hold2 || v.dwell>0 || v.dp || v.ot || v.walkHold ||
      (!v.street && v.blocker && v.blocker!=='player')));
  if (!blocked) {
    if (v.playerBlocked) { v.playerBlocked=false; v.hornDelay=0; }
    return;
  }
  if (!v.playerBlocked) { v.playerBlocked=true; v.hornDelay=.8; }
  if (!v.driverOut && (v.hornDelay-=dt)<=0) {
    honk(v);
    v.hornDelay=3.5;
  }
}

// A late reaction can leave a front bumper already interpenetrating.
// Put the stop on the civilian, even for a bus or a high closing speed.
// The player can still drive into traffic, and chasers can still ram.
export function yieldContact(v, pc, nx, nz, sin, cos, pen) {
  if (nx*sin+nz*cos<.2 || pc.vx*nx+pc.vz*nz<-.5) return false;
  v.v=v.rv=v.acc=v.ex=v.ez=0;
  v.parkingGap=0;
  if (v.parkingHold) v.parkingHold.speed=0;
  if (!v.street && !v.driverOut && v.vendorId===undefined) {
    v.x-=nx*pen; v.z-=nz*pen;
  }
  return true;
}

// An invalid speed must not poison the entire line behind the driver.
// Treat a visible body without a speed as stationary until its next pose.
export const observedSpeed=v=>Number.isFinite(v.v) ? v.v : 0;

export function updateLanePace(v,dt){
  // A new departure starts at cruising speed. An invalid old pace must
  // recover even if the previous reaction had no usable observation.
  const old=Number.isFinite(v.pace) ? v.pace : 1;
  const target=Number.isFinite(v.desired) ? v.desired : old;
  v.pace=old+Math.max(-dt*3,Math.min(dt*.85,target-old));
  v.acc=(v.pace-old)*v.route[0].v/Math.max(dt,.001);
}
