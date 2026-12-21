// Give the bumper room before it reaches a walker. Resolve in the vehicle's
// frame, using the previous foot position so a clock-driven walk can't snap
// straight back into traffic. No timers, random choices or network events.
import { footBox } from '../player/foot-collisions.js';
import { sampleWalk } from './street-walks.js';

// Traffic runs before the next crowd update. A different render rate changes
// how old a walker's pose is. For shared drivers only, align the braking
// distance to the reaction tick without changing the physical strip test.
// Cache on the route so other drivers see the same sample at no extra cost.
export function sharedWalkDistance(path, stamp, x, z, fx, fz, along) {
  if (!path || path.blocked || path.returnTo || path.escape || path.sideStep) return along;
  const pose = path.crossingPose ??= {};
  if (pose.stamp !== stamp) {
    sampleWalk(path, stamp * .001, pose);
    pose.stamp = stamp;
  }
  const dx = pose.x - x, dz = pose.z - z;
  // A sidestep, a push or a stale clock can leave the route far from
  // the person. Never project farther than the 30 cm braking margin.
  if (!(dx*dx + dz*dz <= .3*.3)) return along;
  return Math.max(0, along + dx*fx + dz*fz);
}

export function yieldToTraffic(point, oldX, oldZ, y, id, dt, vehicles, getY, canWalk, guest) {
  for (const v of vehicles) {
    const dx=point.x-v.x, dz=point.z-v.z;
    const reach=v.ty.halfDiagonal+.4+v.walkLead;
    if (Math.abs(dx)>reach || Math.abs(dz)>reach) continue;
    const fx=v.walkFX, fz=v.walkFZ;
    const side=dx*fz-dz*fx, along=dx*fx+dz*fz;
    const width=v.ty.W*.5+.38, length=v.ty.L*.5;
    if (Math.abs(side)>width || along < -length-.32 || along>length+v.walkLead || Math.abs(y-getY(v))>=2) continue;
    const x=point.x,z=point.z;
    if (along>length && (v.v>.1 || v.walkHold)) {
      const before=(oldX-v.x)*fz-(oldZ-v.z)*fx;
      const sign=Math.abs(before)>.04 ? Math.sign(before) : ((id^v.streetId)&1 ? 1 : -1);
      // Try the opposite side if hemmed in against a wall or parked car.
      for(let attempt=0;attempt<2;attempt++){
        const k=attempt ? -sign : sign;
        const clear=k*width-side;
        if(canWalk(x+fz*clear,z-fx*clear,guest)){
          const shift=k*Math.min(Math.abs(clear),Math.max(0,k*(before-side)+dt*2.8));
          if(canWalk(x+fz*shift,z-fx*shift,guest)){
            point.x=x+fz*shift;point.z=z-fx*shift;
            break;
          }
        }
      }
    }
    // Contact can still occur on a turn, a spawn or a long frame. The
    // player's 18 cm push cap is shorter than a scooter's step at 30 FPS.
    if (footBox(point,v.x,v.z,v.h,v.ty.L,v.ty.W,.31,false,Infinity) && !canWalk(point.x,point.z,guest)) {
      point.x=oldX; point.z=oldZ;
      if (!canWalk(oldX,oldZ,guest) || footBox(point,v.x,v.z,v.h,v.ty.L,v.ty.W,.31,true)) {
        point.x=x; point.z=z;
      }
    }
  }
}
