// A scheduled car always starts from the same position on the timetable.
// Move it laterally around parked cars without changing its departure,
// its time debt or its route. The normal steering rate still applies.
import { sharedLaneOffset } from './vendor-lanes.js';
import { parkingQuery } from './parking-query.js';

const BRAKE_MARGIN=.09;

export function parkingAvoidance(parked, getLast, abandoned, types, groundY) {
  const extras = [], bounds = [], from = [], to = [], ats = [], aside = {off:0,slope:0};
  let count = 0, extrasNear = 0;   // extrasNear: how many of the last answer were not in the grid
  function add(p, length, width, shared, of=null) {
    // Observe the same half-metre, one-byte heading as the PARK packet.
    const c = extras[count++] ??= {sp:{}};
    c.x = shared ? Math.round(p.x*2)/2 : p.x;
    c.z = shared ? Math.round(p.z*2)/2 : p.z;
    c.rot = shared ? Math.round(p.th*128/Math.PI)*Math.PI/128 : p.th;
    c.sp.L = length; c.sp.W = width;
    c.y = p.y;
    c.of = of;   // the vehicle itself, which must not go round itself
  }
  // standing: vehicles of this phone alone that have stopped in a shared street (a chase that got stuck, a car at the end of its road). Gone round like a parked car.
  function refresh(shared, peers, standing) {
    count = 0;
    const own = getLast?.();
    if (own) add(own, own.length, own.width, shared);
    if (standing) for (const v of standing) if (v.aside && !v.ignored) {
      const c = extras[count] ??= {sp:{}};
      add({x:v.x,z:v.z,th:v.h}, v.ty.L, v.ty.W, false, v);
      c.y = undefined;
    }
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
    extrasNear = 0;
    for (let i=0;i<count;i++) {
      const c = extras[i], limit = r+c.sp.L*.5;
      if (Math.abs(c.x-x)>limit || Math.abs(c.z-z)>limit) continue;
      if (Number.isFinite(c.y) && Math.abs(c.y-groundY(c.x,c.z))>2.6) continue;
      out[n++] = c;
      extrasNear++;
    }
    return n;
  }

  // With a passing line (passing-line.js) the parked cars are already dealt with: the shift asked for here is what the driver adds to the line, and a
  // parked car only limits which side is free. It brakes for what is not on the line: players, abandoned vehicles, a parked car that was pushed.
  const moved = c => c.x0!==undefined && (c.x-c.x0)**2+(c.z-c.z0)**2>.09;
  function offset(v,e,want,players,playerCount=0,placing=false) {
    v.parkingGap=Infinity;v.passStart=0;v.passEnd=-1;
    if (e.br && !playerCount) return want;
    const line = v.line && v.path ? v.line : null;
    const base = line ? v.base || 0 : 0;
    const shift = (v.swerve || 0) - base;
    const x = v.laneX ?? v.x-e.rx*shift, z = v.laneZ ?? v.z-e.rz*shift;
    const past = fore => line.along(v.path,line.metres(v.path,v.sampleTime)+fore,v.ty,aside).off;
    const speed=v.freeSpeed || v.v;
    const lead=Math.min(38,Math.max(10,speed*1.45));
    // Follow the smoothed path round a bend, not the tile's abrupt edge.
    const fx=v.laneDx ?? e.dx, fz=v.laneDz ?? e.dz;
    const rx=-fz, rz=fx;
    const half = v.ty.L*.5, side = v.ty.W*.5;
    const q = v.parkingAhead ??= parkingQuery();
    const n = e.br ? 0 : near(x+fx*lead*.5,z+fz*lead*.5,lead*.5+half+4,q.cars,q);
    if (!n && !playerCount) return want;
    // A driver moving away need not brake for a rear obstacle. At
    // admission, reserve the whole body until the rear clears it too.
    // The span tests below exclude obstacles entirely behind the car.
    let end=0, gap=Infinity, loose=0;
    for (let i=0;i<n;i++) {
      const c=q.cars[i], dx=c.x-x, dz=c.z-z;
      const fore=dx*fx+dz*fz, lat=dx*rx+dz*rz;
      const l=c.sp.L*.5, w=c.sp.W*.5;
      if (fore < -half-l-w || fore > lead+half+l+w || Math.abs(lat)>side+l+w+3) continue;
      const sx=Math.sin(c.rot), sz=Math.cos(c.rot);
      const along=Math.abs(sx*fx+sz*fz), across=Math.abs(sx*rx+sz*rz);
      const span=half+l*along+w*across;
      if (fore < -span || fore > lead+span) continue;
      const clear=l*across+w*along+side;
      const fixed=line && i<n-extrasNear && !moved(c), at=line ? past(fore) : 0;
      if (!fixed) loose++;
      if (!fixed && (placing || fore>=0) && Math.abs(lat-at-shift)<clear+BRAKE_MARGIN) {
        let stop=fore-span-.6;
        // On a bend the projected front and side can belong to different
        // corners. A stopped car cannot finish its turn to clear that false
        // corner. Allow a short rolling step only while the actual body
        // clears the parked flank, preserving a buffer on BOTH axes.
        if (stop<.3 && stop>-.35 && v.inLane && across>.02) {
          const hx=Math.sin(v.h), hz=Math.cos(v.h);
          const flank=Math.abs((c.x-v.x)*sz-(c.z-v.z)*sx)-w
            -half*Math.abs(hx*sz-hz*sx)-side*Math.abs(hx*sx+hz*sz);
          stop=Math.max(stop,Math.min(.3,stop+.35,flank-.2));
        }
        gap=Math.min(gap,Math.max(0,stop));
      }
      ats[end>>1]=at;from[end>>1]=fore-span;to[end>>1]=fixed ? -1 : fore+span;
      bounds[end++]=lat-at-clear;
      bounds[end++]=lat-at+clear;
    }
    // Solve a single corridor for all players and parked vehicles. Player
    // order is local-first, so never select an escape side from the first hit.
    for (let i=0;i<playerCount;i++) {
      const p=players[i], dx=p.x-x, dz=p.z-z;
      if (Math.abs(dx)>lead+half+6 || Math.abs(dz)>lead+half+6) continue;
      const fore=dx*fx+dz*fz, lat=dx*rx+dz*rz;
      const along=Math.abs(p.dx*fx+p.dz*fz), across=Math.abs(p.dx*rx+p.dz*rz);
      const span=half+p.l*along+p.w*across;
      const clear=side+p.l*across+p.w*along;
      if (fore < -span || fore > lead+span || Math.abs(lat)>clear+3) continue;
      const at=line ? past(fore) : 0;
      loose++;
      if ((placing || fore>=0) && Math.abs(lat-at-shift)<clear+BRAKE_MARGIN) {
        gap=Math.min(gap,Math.max(0,fore-span-.65));
      }
      ats[end>>1]=at;from[end>>1]=fore-span;to[end>>1]=fore+span;
      bounds[end++]=lat-at-clear;
      bounds[end++]=lat-at+clear;
    }
    if (!end || (line && !loose && !want)) return want;

    const lane=e.sharedOffset??sharedLaneOffset(e);
    const room=Math.max(0,e.w*.5-side-.08);
    // The room there is beside the first thing in the way, where the line may be back in the lane, not beside the parked cars it still passes here.
    let there=base, first=Infinity;
    if (line) for (let i=0;i<end;i+=2) if (to[i>>1]>0 && to[i>>1]<first && bounds[i]-BRAKE_MARGIN<want && bounds[i+1]+BRAKE_MARGIN>want) {first=to[i>>1];there=ats[i>>1];}
    const left=Math.max(-2.75,-room-lane)-there, right=Math.min(2.75,room-lane)-there;
    want=Math.max(left,Math.min(right,want));
    // Grow the blocked interval around the requested track. This also
    // checks the OTHER side of a parked car, independent of grid order.
    // Even the tight passing line must clear the braking envelope.
    // Otherwise a car fully in position still brakes to a permanent stop.
    // No way past everything in sight at once: then past the first thing in the way,
    // and what stands further on, or round the corner, when it comes to that.
    let sight=Infinity;
    for (let pass=0;pass<4;pass++) {
      if (pass===2) {
        for (let i=0;i<end;i+=2) if (bounds[i]-BRAKE_MARGIN<want && bounds[i+1]+BRAKE_MARGIN>want) sight=Math.min(sight,Math.max(to[i>>1],from[i>>1])+1.5);
        if (sight===Infinity) break;
      }
      const margin=pass&1 ? BRAKE_MARGIN+.03 : .26;
      let lo=want, hi=want, changed;
      do {
        changed=false;
        for (let i=0;i<end;i+=2) {
          if (from[i>>1]>sight) continue;
          const a=bounds[i]-margin, b=bounds[i+1]+margin;
          if (b<=lo || a>=hi) continue;
          if (a<lo) { lo=a; changed=true; }
          if (b>hi) { hi=b; changed=true; }
        }
      } while (changed);
      if (lo===hi) return want;
      if (lo>=left || hi<=right) {
        // Straight ahead both sides are as good: keep to the one already chosen, or it
        // swings from one to the other until it is too close for either.
        const cost=g=>Math.abs(g-want)+.5*Math.abs(g-shift);
        const goal=lo>=left && (hi>right || cost(lo)<=cost(hi)+.05) ? lo : hi;
        // If the obstruction first appeared too close for a full lane
        // change, do not spend the last metre driving into it sideways.
        const steer=Math.abs(goal-shift);
        // Slow down while there is still the room to pull out from a standstill:
        // right behind it, the wheels cannot turn far enough and it never gets by.
        const pull=steer*3;
        // Where the way round starts and ends, for narrow-pass.js.
        for (let i=0;i<end;i+=2) if (to[i>>1]>0 && bounds[i]-margin<want && bounds[i+1]+margin>want) {
          v.passStart=v.passEnd<0 ? from[i>>1] : Math.min(v.passStart,from[i>>1]);
          v.passEnd=Math.max(v.passEnd,to[i>>1]);
        }
        if (gap < steer*Math.max(3,speed/3)+speed*.12) v.parkingGap=gap>pull ? gap-pull+.05 : gap;
        return goal;
      }
    }
    // No clear strip. Stay on the current track, brake and wait.
    if (line && !loose) return 0;   // (a scooter that wanted to slip past a queue where cars are parked)
    v.parkingGap=gap;
    return shift;
  }
  // A streamed departure can first come into view alongside a parked car.
  // Find the same passing line the driver would have taken on approach.
  // Keep it on the pose only until lane admission accepts or rewinds it.
  function approach(probe,pos,players,playerCount) {
    probe.laneX=pos.x;probe.laneZ=pos.z;
    probe.laneDx=pos.dx;probe.laneDz=pos.dz;
    probe.v=pos.v;probe.swerve=probe.base||0;
    const shift=offset(probe,pos.e,0,players,playerCount,true);
    const all=shift+(probe.line ? probe.base||0 : 0);
    pos.berth=all;
    probe.x=pos.x-pos.dz*all;
    probe.z=pos.z+pos.dx*all;
    return shift!==0 || probe.parkingGap>.02;
  }
  return {refresh,near,offset,approach};
}
