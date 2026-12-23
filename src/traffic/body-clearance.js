import { passing } from './standoff.js';
import { crossingOwner, crossingReach, turnRoom } from './priority.js';

// Four separating axes of two oriented vehicle bodies. Return how much the
// follower must give up *along its lane* to clear contact, never a side shove.
export function clearance(a,b,dx=b.x-a.x,dz=b.z-a.z) {
  const ax=Math.sin(a.h), az=Math.cos(a.h), bx=Math.sin(b.h), bz=Math.cos(b.h);
  const dot=ax*bx+az*bz, cross=ax*bz-az*bx, c=Math.abs(dot), s=Math.abs(cross);
  const al=a.ty.L*.5, aw=a.ty.W*.5, bl=b.ty.L*.5, bw=b.ty.W*.5;
  if (Math.abs(dx*az-dz*ax)>=aw+c*bw+s*bl+.025) return 0;
  const front=dx*ax+dz*az, length=al+c*bl+s*bw+.08;
  if (Math.abs(front)>=length) return 0;
  const along=dx*bx+dz*bz, across=dx*bz-dz*bx;
  const end=bl+c*al+s*aw+.08, side=bw+c*aw+s*al+.025;
  if (Math.abs(along)>=end || Math.abs(across)>=side) return 0;
  let back=length-front;
  if(c>.001) back=Math.min(back,(end-Math.sign(dot)*along)/c);
  if(s>.001) back=Math.min(back,(side-Math.sign(cross)*across)/s);
  return back;
}

// On a shallow merge both noses can point toward the other car and
// both drivers can believe they are following. Give one enough room to
// creep only when the next half metre clears the actual oriented body.
// The normal junction, obstacle and separation checks still apply.
export function mergeCreep(v,o,dx,dz,ahead) {
  if(!(ahead>0 && o.inLane && o.parkingHold) || o.driverOut || o.grinder ||
     o.stranded || o.down || o.pinT>0 || o.dwell>0 || o.fly || o.v>.35)return false;
  const theirs=-dx*o.laneDx-dz*o.laneDz;
  // Match the following cone. Two scooters on different turns can
  // each see the other as a queue leader at angles up to 60 degrees.
  // A real crossing conflict still wins via junctionGap.
  if(theirs<=0 || v.laneDx*o.laneDx+v.laneDz*o.laneDz<=.5)return false;
  // Project onto the common direction. Break ties using the departure,
  // not the order in which tiles arrived on this device.
  if(Math.abs(ahead-theirs)<.1 ? v.streetId>=o.streetId : ahead>theirs)return false;
  return !clearance(v,o,dx,dz) && !clearance(v,o,dx-.5*v.laneDx,dz-.5*v.laneDz);
}

// On the transition frame the outgoing private fleet is still present
// in the pool. Admission, reactions and removal must agree on these cars.
export const privateDeparture=v=>(v.ambient||v.rt) && !v.fly && !v.lifeEnd;

// This is only known AFTER the scheduler selects the current departures.
// During admission a car waiting its turn can still occupy its old berth.
export const leavingLane=v=>v.street && !v.inLane && !v.finishing && !v.stranded && !v.down && !v.grinder;

// Only on admission, before a new departure has a mesh or a driver.
// Test against everyone already present, including a van on another
// circuit. Never move the existing queue to fit a new vehicle.
export function entryClearance(probe,cars,height,switching=false){
  let back=0;
  const r=probe.ty.halfDiagonal || .5*(probe.ty.L+probe.ty.W);
  for(let i=0;i<cars.length;i++){
    const o=cars[i];
    if(o.dead||o.fly||(o.hide&&!o.exitTail)||o.down||o.solo||!o.ty)continue;
    if(switching && privateDeparture(o))continue;
    // A queue correction may test a berth overlapping its OWN old pose.
    if(o.street && probe.streetId!==undefined && o.streetId===probe.streetId)continue;
    // A passing line around a parked car doesn't create another lane.
    // Reserve its longitudinal berth as well as its offset body. Otherwise
    // a late join at the Marina bend can admit two departures side by side
    // when the earlier join queued them behind one another.
    if(o.inLane && (o.swerve || probe.berth) &&
       probe.route?.[0] && probe.route[0]===o.route?.[0]){
      const gap=o.t-probe.t, span=(o.ty.L+probe.ty.L)*.5+.08;
      if(Math.abs(gap)<span)back=Math.max(back,span-gap);
    }
    const dx=o.x-probe.x,dz=o.z-probe.z;
    const range=r+(o.ty.halfDiagonal || .5*(o.ty.L+o.ty.W))+.2;
    const distance=dx*dx+dz*dz;
    if(distance>(range+1)*(range+1))continue;
    let d=distance<=range*range ? clearance(probe,o,dx,dz) : 0;
    // At a crossing a streamed car can fit at this instant yet pin the
    // next corner of the car already committed. Admit it behind the
    // same stop line used by junctionGap. Never move the incumbent.
    if(o.street && !o.grinder){
      const ax=Math.sin(probe.h),az=Math.cos(probe.h),bx=Math.sin(o.h),bz=Math.cos(o.h);
      const cross=ax*bz-az*bx,s=Math.abs(cross);
      if(s>=.65){
        const a=(dx*bz-dz*bx)/cross,b=(dx*az-dz*ax)/cross;
        const c=Math.abs(ax*bx+az*bz);
        // An incumbent waiting for the next car can be outside its
        // physical sweep. Honour its slot even when it is crawling.
        if(a>=0){
          const reserved=b>=0 && crossingOwner(probe,o)===o;
          if(reserved || Math.abs(b)<crossingReach(o.ty,probe.ty,s,c)+Math.min(1,(o.v||0)*.1)){
            const room=o.route?.[0]?turnRoom(o,b):0;
            // Stay on the waiting side of junctionGap’s 15 cm tolerance.
            d=Math.max(d,crossingReach(probe.ty,o.ty,s,c)-a+room+(reserved ? .15 : 0));
          }
        }
      }
    }
    if(d>back && Math.abs(height(probe)-height(o))<2.5)back=d;
  }
  return back;
}

const fixed=v=>v.held||v.driverOut||v.pinT>0||v.stranded||v.down||v.grinder||v.vendorId!==undefined||v.hold2||v.dwell>0;

export function bodySolver(height,rewind,blocked) {
  // Reuse one sorted sweep. The extra work is bounded even for a jam.
  const near=[];
  // Different vehicle classes have different object shapes. Read each
  // centre once before sorting, instead of boxing it on every comparison.
  let xs=new Float64Array(80),zs=new Float64Array(80),radii=new Float64Array(80),
    allowance=new Float64Array(80),order=new Uint32Array(80);
  return function separate(vehicles,x,z,dt=1/60) {
    const step=Math.min(.1,Math.max(0,dt));
    if(vehicles.length>xs.length){
      const cap=vehicles.length*2;
      xs=new Float64Array(cap);zs=new Float64Array(cap);radii=new Float64Array(cap);
      allowance=new Float64Array(cap);order=new Uint32Array(cap);
    }
    let n=0, maxR=0;
    for(const v of vehicles) {
      if(v.dead||v.fly||(v.hide&&!v.exitTail)||Math.abs(v.x-x)>110||Math.abs(v.z-z)>110)continue;
      xs[n]=v.x;zs[n]=v.z;order[n]=n;allowance[n]=-1;
      radii[n]=v.ty.halfDiagonal||.5*(v.ty.L+v.ty.W);
      maxR=Math.max(maxR,radii[n]);
      near[n++]=v;
    }
    near.length=n;
    for(let pass=0;pass<5;pass++) {
      let changed=false;
      // Only the indices move, so a remaining travel allowance always
      // follows the same body even when a previous pass reversed the order.
      for(let i=1;i<n;i++){
        const k=order[i],x=xs[k];
        let j=i;
        while(j>0){
          const l=order[j-1];
          if(xs[l]<x || (xs[l]===x && near[l].id<=near[k].id))break;
          order[j]=l;j--;
        }
        order[j]=k;
      }
      for(let i=0;i<n;i++) {
        const ai=order[i],a=near[ai],ar=radii[ai];
        for(let j=i+1;j<n;j++) {
          const bi=order[j],dx=xs[bi]-xs[ai];
          if(dx>ar+maxR+.2)break;
          const dz=zs[bi]-zs[ai],r=ar+radii[bi]+.2;
          if(dx*dx+dz*dz>r*r)continue;
          const b=near[bi],da=clearance(a,b,dx,dz);
          if(!da || passing(a,b) || Math.abs(height(a)-height(b))>2.5)continue;
          const db=clearance(b,a,-dx,-dz);
          // Give priority to the body already through the crossing. Match
          // ties by vehicle identity, independent of pool insertion order.
          const first=fixed(b)||(!fixed(a)&&(da<db || (da===db && a.id>b.id)));
          const v=first?a:b, d=first?da:db;
          // A stationary car behind us mustn't drag us all the way back
          // through its body. The car ahead can simply move away.
          const headingDot=Math.cos(a.h-b.h);
          if (d>Math.min(da,db)+.15 && headingDot>.5) continue;
          if(fixed(v)||d<=0)continue;
          // Across all passes, undo at most this tick's travel plus a
          // gentle recovery for an existing overlap, even on slow devices.
          const slot=first?ai:bi;
          const left=allowance[slot]>=0 ? allowance[slot] : Math.max(0,v.v)*Math.max(step,1/30)+step*2.4;
          if (!(left>0)) continue;
          const metres=Math.min(left,d+.01);
          const x=v.x-Math.sin(v.h)*metres,z=v.z-Math.cos(v.h)*metres;
          if (blocked?.(v,x,z)) continue;
          if(v.street) {
            if(!rewind(v,metres,headingDot<0))continue;
          } else {
            v.x=x;v.z=z;
            const e=v.route?.[0];
            v.t-=e ? metres*(Math.sin(v.h)*e.dx+Math.cos(v.h)*e.dz) : metres;
            v.v=v.rv=v.ex=v.ez=v.acc=0;
            v.parkingGap=0;
          }
          v.pushedBy=first?b:a;v.pushes=(v.pushes||0)+1;
          xs[slot]=v.x;zs[slot]=v.z;
          allowance[slot]=left-metres;
          changed=true;
        }
      }
      if(!changed)break;
    }
  };
}
