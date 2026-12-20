// One circuit per neighbourhood. Positions are a function of absolute time,
// never of the local traffic RNG, number of simulation steps or camera path.
import { VENDOR_ROUTES } from './vendor-routes.js';
const MODELS = ['apeSfincione','apeFood','apeFrutta'];
const CELL = 512, RANGE = 235, SPEED = 4.2, WAIT = 12, RAMP = 2;
const grid = new Map();
const key = (i,j) => i * 65536 + j;
for (let id=0; id<VENDOR_ROUTES.length; id++) {
  const p=VENDOR_ROUTES[id];
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity;
  for (let i=0;i<p.length;i+=2) {
    l=Math.min(l,p[i]); r=Math.max(r,p[i]); b=Math.min(b,p[i+1]); t=Math.max(t,p[i+1]);
  }
  for(let i=Math.floor((l-RANGE-4)/CELL);i<=Math.floor((r+RANGE+4)/CELL);i++)
    for(let j=Math.floor((b-RANGE-4)/CELL);j<=Math.floor((t+RANGE+4)/CELL);j++){
      const k=key(i,j);
      if(!grid.has(k))grid.set(k,[]);
      grid.get(k).push(id);
    }
}

export function circuit(id) {
  const p=VENDOR_ROUTES[id], n=p.length/2, ends=new Float64Array(n);
  let length=0, longest=0, start=0;
  for(let i=0;i<n;i++) {
    const j=(i+1)%n, d=Math.hypot(p[2*j]-p[2*i],p[2*j+1]-p[2*i+1]);
    if(d>longest){longest=d;start=length+d/2;}
    ends[i]=length+=d;
  }
  const legs=Math.max(1,Math.round(length/155)), leg=length/legs;
  const duration=leg/SPEED+RAMP+WAIT;
  return {id,p,ends,length,start,leg,duration,period:duration*legs};
}
function point(c,d,out) {
  d=(d+c.length)%c.length;
  let lo=0,hi=c.ends.length-1;
  while(lo<hi){const m=(lo+hi)>>1;if(d<c.ends[m])hi=m;else lo=m+1;}
  const t=lo ? c.ends[lo-1] : 0, k=(d-t)/(c.ends[lo]-t);
  const i=2*lo,j=(i+2)%c.p.length;
  out.x=c.p[i]+(c.p[j]-c.p[i])*k;
  out.z=c.p[i+1]+(c.p[j+1]-c.p[i+1])*k;
}
const before={}, after={};
export function vendorPose(c,slot,ms,out) {
  // Three vans share a timetable, separated by exactly a third of a lap.
  const phase=(ms*.001 + c.period*((c.id*.61803398875)%1+slot/3))%c.period;
  const leg=Math.floor(phase/c.duration), elapsed=phase-leg*c.duration;
  const t=elapsed-WAIT, left=c.duration-elapsed;
  out.stopT=Math.max(0,-t);
  out.v=SPEED*Math.max(0,Math.min(1,t/RAMP,left/RAMP));
  out.acc=t<0?0:t<RAMP?SPEED/RAMP:left<RAMP?-SPEED/RAMP:0;
  const d=t<=0?0:t<RAMP?SPEED*t*t/(2*RAMP):left<RAMP?c.leg-SPEED*left*left/(2*RAMP):SPEED*(t-RAMP/2);
  out.metres=leg*c.leg+d;
  const at=c.start+out.metres;
  // Symmetric samples round turns without cutting through the block.
  point(c,at-2,before); point(c,at+2,after); point(c,at,out);
  const dx=after.x-before.x,dz=after.z-before.z;
  out.h=Math.atan2(dx,dz);
  const right=.82/Math.max(.01,Math.hypot(dx,dz));
  out.x=.5*out.x+.25*(before.x+after.x)-dz*right;
  out.z=.5*out.z+.25*(before.z+after.z)+dx*right;
  return out;
}

// In a private street the unscheduled cars have no shared lane clock.
// A vendor approaching a slower queue may wait behind it. Never write
// these local delays into the shared clock or send them to another player.
export function vendorGap(v,cars,height) {
  let gap=Infinity;
  const fx=Math.sin(v.h),fz=Math.cos(v.h);
  for(const o of cars) {
    if(o===v || o.dead || o.fly || o.hide || o.down || !o.ty)continue;
    const dx=o.x-v.x,dz=o.z-v.z;
    if(Math.abs(dx)>14 || Math.abs(dz)>14)continue;
    const along=dx*fx+dz*fz;
    if(along<=0)continue;
    const c=Math.cos(o.h-v.h);
    if(c<.55 || c*o.v>=SPEED+.5)continue;
    const s=Math.abs(Math.sin(o.h-v.h));
    if(Math.abs(dx*fz-dz*fx)>(v.ty.W+o.ty.W*c+o.ty.L*s)*.5+.1)continue;
    const room=along-(v.ty.L+o.ty.L*c+o.ty.W*s)*.5-.48;
    if(room<gap && Math.abs(height(v)-height(o))<2)gap=Math.max(0,room);
  }
  return gap;
}

export function vendorSchedule(spawn) {
  let previous;
  const active=new Map(), routes=new Map(), away=new Map(), sample={};
  function update(cx,cz,ms,localCars,height) {
    const dt=ms-previous;
    previous=ms;
    for(const v of active.values()) v.vendorInRange=false;
    const ids=grid.get(key(Math.floor(cx/CELL),Math.floor(cz/CELL)));
    if(ids) for(const id of ids){
      let c=routes.get(id);
      if(!c)routes.set(id,c=circuit(id));
      for(let slot=0;slot<3;slot++){
        const vid=id*3+slot;
        if(away.has(vid)){if(ms<away.get(vid))continue;away.delete(vid);}
        let v=active.get(vid);
        let delay=0, pace=1;
        if(localCars && v && !v.dead && !v.fly && !(v.pinT>0) &&
           dt>=0 && dt<500 && (v.x-cx)**2+(v.z-cz)**2<140*140) {
          delay=v.localDelay||0;
          if(v.stopT>0) {
            // Make up time during the regular 12 second pause. The shop
            // must still be accessible for a minimum of six seconds.
            if(v.stopT>6)delay-=Math.min(delay,dt,(v.stopT-6)*1000);
          }else if(dt>0) {
            const gap=vendorGap(v,localCars,height);
            pace=Math.min(1,(v.localPace??1)+dt/2000,Math.sqrt(8*gap)/SPEED,gap*1000/(dt*SPEED));
            delay+=dt*(1-pace);
          }
        }
        vendorPose(c,slot,ms-delay,sample);
        if((sample.x-cx)**2+(sample.z-cz)**2>RANGE*RANGE)continue;
        if(!v||v.dead)active.set(vid,v=spawn(vid,MODELS[slot]));
        v.vendorInRange=true;
        if(!v.fly && !(v.pinT>0)) {
          if(localCars || v.localDelay!==undefined) {
            v.localDelay=delay;
            v.localPace=pace;
            if(pace<1){
              const old=v.v;
              sample.v*=pace;
              sample.acc=(sample.v-old)*1000/dt;
            }
          }
          Object.assign(v,sample);
        }
      }
    }
    for(const [id,v] of active)if(!v.vendorInRange||v.dead)active.delete(id);
  }
  return {update, get:id=>active.get(id), taken(id,ms){away.set(id,ms+60000);active.delete(id);}};
}
