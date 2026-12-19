// A scheduled car always starts from the same position on the timetable.
// Move it laterally around parked cars without changing its departure,
// its time debt or its route. The normal steering rate still applies.
import { parkingQuery } from './parking-query.js';

export function parkingAvoidance(parked, getLast, abandoned, types, groundY) {
  const extras = [], bounds = [];
  let count = 0;
  function add(p, length, width, shared) {
    // Observe the same half-metre, one-byte heading as the PARK packet.
    const c = extras[count++] ??= {sp:{}};
    c.x = shared ? Math.round(p.x*2)/2 : p.x;
    c.z = shared ? Math.round(p.z*2)/2 : p.z;
    c.rot = shared ? Math.round(p.th*128/Math.PI)*Math.PI/128 : p.th;
    c.sp.L = length; c.sp.W = width;
    c.y = p.y;
  }
  function refresh(shared, peers) {
    count = 0;
    const own = getLast?.();
    if (own) add(own, own.length, own.width, shared);
    for (const v of abandoned) add(v.pose, v.length, v.width, false);
    if (peers) for (const p of peers) {
      const q = p.parking;
      if (!q || !p.shown || !p.prop) continue;
      const ty = q.type.startsWith('street:') && types[q.type.slice(7)];
      add(q, ty?.L ?? p.prop.length, ty?.W ?? p.prop.width, false);
    }
  }
  // Append after the cached grid prefix and any work zones. Never mutate
  // query.count, which belongs to the static parking grid alone.
  function near(x,z,r,out,reuse) {
    let n = parked.near(x,z,r,out,reuse);
    for (let i=0;i<count;i++) {
      const c = extras[i], limit = r+c.sp.L*.5;
      if (Math.abs(c.x-x)>limit || Math.abs(c.z-z)>limit) continue;
      if (Number.isFinite(c.y) && Math.abs(c.y-groundY(c.x,c.z))>2.6) continue;
      out[n++] = c;
    }
    return n;
  }

  function offset(v,e,want) {
    v.parkingGap=Infinity;
    if (e.br) return want;
    const shift = v.swerve || 0;
    const x = v.laneX ?? v.x-e.rx*shift, z = v.laneZ ?? v.z-e.rz*shift;
    const lead = Math.min(25,Math.max(8,(v.freeSpeed || v.v)*1.2));
    const half = v.ty.L*.5, side = v.ty.W*.5;
    const q = v.parkingAhead ??= parkingQuery();
    const n = near(x+e.dx*lead*.5,z+e.dz*lead*.5,lead*.5+half+4,q.cars,q);
    if (!n) return want;
    let end=0, gap=Infinity;
    for (let i=0;i<n;i++) {
      const c=q.cars[i], dx=c.x-x, dz=c.z-z;
      const fore=dx*e.dx+dz*e.dz, lat=dx*e.rx+dz*e.rz;
      const l=c.sp.L*.5, w=c.sp.W*.5;
      if (fore < -half-l-w || fore > lead+half+l+w || Math.abs(lat)>side+l+w+3) continue;
      const sx=Math.sin(c.rot), sz=Math.cos(c.rot);
      const along=Math.abs(sx*e.dx+sz*e.dz), across=Math.abs(sx*e.rx+sz*e.rz);
      const span=half+l*along+w*across;
      if (fore < -span || fore > lead+span) continue;
      const clear=l*across+w*along+side;
      if (fore>=0 && Math.abs(lat-shift)<clear+.09) gap=Math.min(gap,Math.max(0,fore-span-.6));
      bounds[end++]=lat-clear;
      bounds[end++]=lat+clear;
    }
    if (!end) return want;

    const lane=e.ow && e.w<7 ? .45 : Math.min(e.w*.23,2.6);
    const room=Math.max(0,e.w*.5-side-.08);
    const left=Math.max(-2.75,-room-lane), right=Math.min(2.75,room-lane);
    // Grow the blocked interval around the requested track. This also
    // checks the OTHER side of a parked car, independent of grid order.
    for (let margin=.26; margin>0; margin-=.21) {
      let lo=want, hi=want, changed;
      do {
        changed=false;
        for (let i=0;i<end;i+=2) {
          const a=bounds[i]-margin, b=bounds[i+1]+margin;
          if (b<=lo || a>=hi) continue;
          if (a<lo) { lo=a; changed=true; }
          if (b>hi) { hi=b; changed=true; }
        }
      } while (changed);
      if (lo===hi) return want;
      if (lo>=left || hi<=right) {
        const goal=lo>=left && (hi>right || want-lo<=hi-want) ? lo : hi;
        // If the obstruction first appeared too close for a full lane
        // change, do not spend the last metre driving into it sideways.
        if (gap < (v.freeSpeed || v.v)*(Math.abs(goal-shift)/3+.1)) v.parkingGap=gap;
        return goal;
      }
    }
    // No clear strip. Stay on the current track, brake and wait.
    v.parkingGap=gap;
    return shift;
  }
  return {refresh,near,offset};
}
