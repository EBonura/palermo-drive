// Arrival delta is the other driver's ETA minus ours. A vehicle coming from
// our right heads *against* our right normal. IDs only resolve head-on ties.
export function yieldAtTie(delta, rightDot, id, otherId) {
  if (Math.abs(delta) > 0.4) return delta < 0;
  if (Math.abs(rightDot) > 0.35) return rightDot < 0;
  return otherId < id;
}

// Don't pull out when the doors will close before we can get past the bus.
// The first part of a pass is limited to 2.5 m/s, then up to 7 m/s.
export function busPassWindow(obstacles, distance, length) {
  for (const o of obstacles) {
    if (o.dwell > 0 && o.dwell < 1.5 + (length + 2) / 2.5 + Math.max(0, distance - length) / 5) return false;
  }
  return true;
}

// Use the existing crowd hash. Start at the front bumper (especially for
// buses), never behind the driver. Clear lanes only need a probe at 7.5 Hz.
// Recheck occupied lanes every step so a walker clearing the lane releases it.
export function crossingGap(v, e, peds, fx, fz, step, stamp) {
  // Local drivers stagger their scans. The shared lane scheduler already
  // samples reactions at 10 Hz, so it supplies no physics step number.
  const local = step !== undefined;
  if (!peds?.walkerAhead || (local && (v.lazy || e.br || v.pav || v.reckless || v.cop?.pursue))) { v.walkHold = false; return Infinity; }
  if (local && !v.walkHold && ((step + v.id) & 3)) return Infinity;
  const nose = v.ty.L * 0.5;
  const reach = Math.min(20, 4 + v.v * 0.65 + v.v * v.v / 10);
  const distance = peds.walkerAhead(v.x + nose * fx, v.z + nose * fz, fx, fz, reach, v.ty.W * 0.5, v, stamp);
  v.walkHold = distance < reach;
  return v.walkHold ? distance - 0.3 : Infinity;
}

// Test overlap of the two future time windows in the driver's frame. Crossing
// the lane before the bumper arrives is harmless, even at a very high speed.
// This only handles entries from outside the lane. Once inside, IDM takes over.
export function crossingBrake(along, lateral, closing, across, halfLength, halfWidth, speed) {
  if (speed < 1 || closing < .5 || lateral * across >= 0 || Math.abs(across) < .6) return 0;
  const enter = (Math.abs(lateral) - halfWidth) / Math.abs(across);
  if (enter > 1.65) return 0;
  const front = (along - halfLength) / closing;
  if (front > 1.65 || front > (Math.abs(lateral) + halfWidth) / Math.abs(across) + .12 ||
      (along + halfLength) / closing < enter) return 0;
  // Brake towards the crossing point, leaving half a metre of space.
  const gap = speed * Math.max(enter, front) - .5;
  return Math.min(8, speed * speed / (2 * Math.max(.5, gap)));
}

// A fresh shower of broken furniture makes nearby drivers check their speed.
// Its influence fades with the debris, without becoming a stationary leader.
export function debrisBrake(v, fx, fz, impact, remaining) {
  if (v.v < 2 || v.route[0].br || v.cop?.pursue) return 0;
  const x = impact.x - v.x, z = impact.z - v.z;
  const ahead = x * fx + z * fz - v.ty.L * .5;
  if (ahead < 0 || ahead > 4 + v.v * 1.4 || Math.abs(z * fx - x * fz) > v.ty.W * .5 + 1.8) return 0;
  return Math.min(4, impact.speed * .22, (v.v - 2) * 2) * Math.min(1, remaining * 2);
}

// Distance from the intersection of the centre lines to a safe stop.
// At an oblique junction the inside front corner projects beyond the
// bumper centre by half our width times the cosine of the angle.
export function crossingReach(ty,other,sin,cos) {
  return ty.L*.5 + (other.W*.5+.35+cos*ty.W*.5)/sin;
}

// A turning centreline changes tangent throughout the next car length.
// Reserve a little space for its sweeping corner before either car reaches
// the hard stop. The raw edge and smoothed tangent agree on straight roads.
export function turnRoom(v,b=0) {
  const e=v.route[0];
  // Small two-wheelers wait much closer to the crossing. A tight bend
  // can move its centre more than a scooter length before the approaching
  // driver's tangent changes. Look through short edges of this fragment.
  if(v.ty.L<=2 && b>0 && v.path?.legs && e.len-v.t<b+4){
    const legs=v.path.legs;
    let i=approachIndex(legs,v.sampleTime);
    for(let d=e.len-v.t;d<b+4 && ++i<legs.length;){
      const next=legs[i].e;
      if(next.dx*v.laneDx+next.dz*v.laneDz<.3)return 1.6;
      d+=next.len;
    }
  }
  const turn=Math.abs(e.dx*v.laneDz-e.dz*v.laneDx);
  return turn>.04 ? Math.min(.9,turn*5) : 0;
}

function approachIndex(legs,t){
  let i=0,hi=legs.length-1;
  while(i<hi){
    const m=(i+hi+1)>>>1;
    if(legs[m].start>t)hi=m-1;else i=m;
  }
  return i;
}

// At the same map node every approach has one immutable priority key.
// Preserve through traffic for a short headway before a sharp turn cuts
// across it. A car braking behind a scooter must not change the winner.
function reservation(v,i,merge){
  const l=v.path.legs[i],e=l.e,next=v.path.legs[i+1]?.e || v.path.next?.legs[0].e;
  const turn=!merge && next && e.dx*next.dx+e.dz*next.dz<.5;
  return v.departureMs+l.start+l.ms+(l.stop?7000:0)+(turn?1600:0);
}

// Graph indices are local to each client. Use them only for equality.
// The short search also covers the tiny edges inside a single junction.
export function crossingOwner(v,o){
  if(!Number.isFinite(v.departureMs) || !Number.isFinite(o.departureMs) ||
     !v.path?.legs?.length || !o.path?.legs?.length)return;
  const left=v.path.legs,right=o.path.legs;
  const a=approachIndex(left,v.sampleTime),b=approachIndex(right,o.sampleTime);
  let best=Infinity,owner;
  for(let i=a;i<left.length && i<a+8;i++){
    const l=left[i];
    if(l.start+l.ms>v.sampleTime+2600)break;
    for(let j=b;j<right.length && j<b+8;j++){
      const r=right[j];
      if(r.start+r.ms>o.sampleTime+2600)break;
      if(l.e.b!==r.e.b || l.e.a===r.e.a || l.e.b===undefined)continue;
      // Two routes entering the same outbound lane form a queue. A
      // turning car already at its mouth cannot let the follower pass.
      const out=left[i+1]?.e.b,merge=out!==undefined && out===right[j+1]?.e.b;
      const x=reservation(v,i,merge),y=reservation(o,j,merge),key=Math.max(x,y);
      const first=x<y || (x===y && v.streetId<o.streetId) ? v : o;
      if(key<best || (key===best && first.streetId<owner.streetId)){
        best=key;owner=first;
      }
    }
  }
  return owner;
}

// Distance to the edge of the crossing, or Infinity when our windows do
// not overlap. Both peers use street ids to resolve an equal-time arrival.
export function junctionGap(v,o,dx,dz) {
  const vx=v.laneDx, vz=v.laneDz, ox=o.laneDx, oz=o.laneDz;
  const cross=vx*oz-vz*ox;
  const e=v.route[0],road=o.route[0];
  if (!!e.br!==!!road.br) return Infinity;
  if (Math.abs(cross)<.65) {
    // A left turn across oncoming traffic can remain almost parallel
    // until both noses are inside the junction. Hold on the straight
    // part of the approach, before the tangent rotates into their lane.
    if(e.b===road.b && e.a!==road.a && vx*ox+vz*oz<-.7 &&
       v.path?.legs?.length && o.path?.legs?.length && !o.driverOut && !o.dwell){
      const i=approachIndex(v.path.legs,v.sampleTime);
      const turn=v.path.legs[i+1]?.e || v.path.next?.legs[0].e;
      if(turn && e.dx*turn.dz-e.dz*turn.dx<-.6){
        const j=approachIndex(o.path.legs,o.sampleTime);
        const through=o.path.legs[j+1]?.e || o.path.next?.legs[0].e;
        const metres=e.len-v.t;
        if(through?.b===e.a && metres>v.ty.L*.5 && crossingOwner(v,o)===o)
          return Math.max(0,metres-v.ty.L*.5-o.ty.W*.5-1.25);
      }
    }
    return Infinity;
  }
  // In a busy street the next vehicle always arrives first, or is later still by
  // the timetable. After a while the one at the side gets its turn, before those
  // who still have the room to stop (just under the braking they really do).
  if(!!v.overdue!==!!o.overdue && !e.sg && !road.sg){
    const a=(dx*oz-dz*ox)/cross, b=(dx*vz-dz*vx)/cross;
    const s=Math.abs(cross),c=Math.abs(vx*ox+vz*oz);
    const mine=a-crossingReach(v.ty,o.ty,s,c), its=b-crossingReach(o.ty,v.ty,s,c);
    if(v.overdue ? its>=0 && its>=o.v*o.v/13 : mine>=0 && mine>=v.v*v.v/13 && its<3 && b>0)
      return v.overdue ? Infinity : Math.max(0,mine-turnRoom(o,b));
  }
  if (o.v<.35) {
    // A van stuck across our path has no meaningful arrival time. Sweep
    // our rectangle along the lane and find the first contact, even at
    // the end of a bus. A car waiting short of the crossing stays clear.
    const ahead=dx*vx+dz*vz;
    if (ahead<=0) return Infinity;
    const side=dx*vz-dz*vx;
    const dot=vx*ox+vz*oz, c=Math.abs(dot), s=Math.abs(cross);
    const l=v.ty.L*.5,w=v.ty.W*.5,L=o.ty.L*.5,W=o.ty.W*.5;
    // A queued owner can pause just short of the crossing for another
    // vehicle. Keep the stop line on the losing approach as it bends
    // into the crossing, or both drivers can block each other's sweep.
    if(o.parkingHold && !o.driverOut && !o.stranded && !o.down && !o.dwell && !road.sg){
      const b=side/cross, other=crossingReach(o.ty,v.ty,s,c);
      if(b>=other-.15 && b<=other+1.5){
        const a=(dx*oz-dz*ox)/cross, space=crossingReach(v.ty,o.ty,s,c);
        if(a>=space-.15 && a<space+4 && crossingOwner(v,o)===o)
          return Math.max(0,a-space-turnRoom(o,b));
      }
    }
    if (Math.abs(side)>=w+c*W+s*L+.04) return Infinity;
    let enter=ahead-l-c*L-s*W, leave=ahead+l+c*L+s*W;
    // Intersect with the two slabs normal to the other driver's axes.
    const along=dx*ox+dz*oz, across=dx*oz-dz*ox;
    const end=L+c*l+s*w, edge=W+c*w+s*l;
    if(c>.001){
      const mid=along/dot,r=end/c;
      enter=Math.max(enter,mid-r);leave=Math.min(leave,mid+r);
    }else if(Math.abs(along)>=end)return Infinity;
    const mid=across/cross,r=edge/s;
    enter=Math.max(enter,mid-r);leave=Math.min(leave,mid+r);
    if(enter>leave || leave<=0)return Infinity;
    // A turning driver braking for a third car may cross the stopped
    // threshold repeatedly. Preserve the same stop line while the turn
    // is committed, without ever relaxing the stationary body sweep.
    if(o.parkingHold && !o.driverOut && !o.stranded && !o.down && !o.dwell){
      const room=turnRoom(o,side/cross);
      if(room){
        const b=side/cross;
        if(b>=0 && b<crossingReach(o.ty,v.ty,s,c)-.15)
          enter=Math.min(enter,mid-crossingReach(v.ty,o.ty,s,c)-room+.35);
      }
    }
    return Math.max(0,enter-.35);
  }
  const a=(dx*oz-dz*ox)/cross, b=(dx*vz-dz*vx)/cross;
  const s=Math.abs(cross),c=Math.abs(vx*ox+vz*oz);
  const space=crossingReach(v.ty,o.ty,s,c);
  const other=crossingReach(o.ty,v.ty,s,c);
  if (b < -other) return Infinity;
  // A reserved approach can slow behind a scooter just before the
  // crossing. Let it keep the reservation within its normal approach
  // window. Unrelated vehicles still use their actual arrival times.
  const beyond=b>other+1.5*o.v;
  if (beyond && !(o.parkingHold && b<=other+1.5*o.freeSpeed &&
      !o.driverOut && !o.stranded && !o.down && !o.dwell && !road.sg)) return Infinity;
  // Once both noses have crossed the commitment line, the one less
  // far through must not release its brakes as the other turns.
  if (a<space-.15 && (b>=other-.15 || a-space<b-other ||
      (a-space===b-other && v.streetId<o.streetId))) return Infinity;
  if(b>=other-.15){
    const owner=crossingOwner(v,o);
    if(owner===v)return Infinity;
    if(owner===o)return Math.max(0,a-space-turnRoom(o,b));
  }
  if(beyond)return Infinity;
  const speed=Math.max(v.v,1);
  // When the nose has passed the intersection, the rear can still
  // swing across our path. Use the same stop line for release and braking.
  const room=turnRoom(o,b);
  if ((b+other)/o.v < (a-space-(b<0?room:0))/speed || (b-other)/o.v > (a+space)/speed) return Infinity;
  // Use the same commitment line on both sides. Otherwise two cars
  // arriving at the stop line together can both brake, then both creep.
  if (b>=other-.15 && !yieldAtTie(b/o.v-a/speed,cross,v.streetId,o.streetId)) return Infinity;
  return Math.max(0,a-space-room);
}
