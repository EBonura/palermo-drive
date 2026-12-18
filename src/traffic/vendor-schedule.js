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

export function vendorSchedule(spawn) {
  const active=new Map(), routes=new Map(), away=new Map(), sample={};
  function update(cx,cz,ms) {
    for(const v of active.values()) v.vendorInRange=false;
    const ids=grid.get(key(Math.floor(cx/CELL),Math.floor(cz/CELL)));
    if(ids) for(const id of ids){
      let c=routes.get(id);
      if(!c)routes.set(id,c=circuit(id));
      for(let slot=0;slot<3;slot++){
        const vid=id*3+slot;
        if(away.has(vid)){if(ms<away.get(vid))continue;away.delete(vid);}
        vendorPose(c,slot,ms,sample);
        if((sample.x-cx)**2+(sample.z-cz)**2>RANGE*RANGE)continue;
        let v=active.get(vid);
        if(!v||v.dead)active.set(vid,v=spawn(vid,MODELS[slot]));
        v.vendorInRange=true;
        if(!v.fly && !(v.pinT>0))Object.assign(v,sample);
      }
    }
    for(const [id,v] of active)if(!v.vendorInRange||v.dead)active.delete(id);
  }
  return {update, get:id=>active.get(id), taken(id,ms){away.set(id,ms+60000);active.delete(id);}};
}
