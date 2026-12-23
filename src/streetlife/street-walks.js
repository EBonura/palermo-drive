import { CPM } from '../workers/walk-mask.js';

// A 2.5m lattice gives each possible walker a permanent identity, irrespective
// of tile load order and compacted agent slots. The offset leaves zero local.
export const PITCH = 2.5;
export const streetId = (x,z) => (((x+32768)<<16) | ((z+32768)&65535)) >>> 0;
export function roll(id,salt) {
  let x = id ^ Math.imul(salt,0x9e3779b9);
  x = Math.imul(x ^ x>>>16,0x7feb352d);
  x = Math.imul(x ^ x>>>15,0x846ca68b);
  return ((x ^ x>>>16) >>> 0) / 4294967296;
}

// Visit each cell along the proposed leg once. A fixed-distance probe can
// miss the corner of a blocked cell even with spacing below half a metre.
// The two clients would then stop on opposite sides of it depending on
// which exact foot positions their frames happened to sample.
export function clearLeg(x,z,sx,sz,limit,cell,ox,oz,block){
  const ix=Math.floor(x*CPM), iz=Math.floor(z*CPM);
  const stepX=sx?1/(CPM*Math.abs(sx)):Infinity;
  const stepZ=sz?1/(CPM*Math.abs(sz)):Infinity;
  let nextX=sx ? ((ix+(sx>0))/CPM-x)/sx : Infinity;
  let nextZ=sz ? ((iz+(sz>0))/CPM-z)/sz : Infinity;
  // The caller checked the origin. Probe between consecutive crossings
  // rather than on grid lines, particularly for negative coordinates.
  for(;;){
    const start=Math.min(nextX,nextZ);
    if(start>limit)return limit;
    if(nextX===start)nextX+=stepX;
    if(nextZ===start)nextZ+=stepZ;
    const t=(start+Math.min(nextX,nextZ,limit))*.5;
    const px=x+sx*t,pz=z+sz*t;
    if((block && (px<ox||px>=ox+block||pz<oz||pz>=oz+block)) || !cell(px,pz))
      return Math.max(0,Math.ceil(start/.33)-1)*.33;
  }
}

// Probe static pavement only on creation. Stay inside this mask block:
// neighbouring mask availability must never influence the chosen path.
export function walkPath(id,x,z,cell,block,speed,pause,grid=true,preferPavement=false) {
  const ox=Math.floor(x/block)*block, oz=Math.floor(z/block)*block;
  let h=roll(id,3)*Math.PI*2, dx=0, dz=0, best=0;
  const length=6+roll(id,4)*11, limit=Math.floor(length/.33)*.33;
  let fallback=0,fx,fz;
  for(let j=0;j<8;j++){
    const a=h+j*Math.PI/4, sx=Math.sin(a), sz=Math.cos(a);
    // Bathers use a continuous coastline test instead of a pavement grid.
    let d=grid ? clearLeg(x,z,sx,sz,limit,cell,ox,oz,block) : 0;
    if(!grid)for(let r=.33;r<=length;r+=.33){
      const px=x+sx*r, pz=z+sz*r;
      if(px<ox||px>=ox+block||pz<oz||pz>=oz+block||!cell(px,pz)) break;
      d=r;
    }
    // A walk repeats in both directions. Cross a road to reach pavement,
    // but avoid turning around in a queue. Keep the original longest leg
    // if every pavement option is too short to walk.
    if(preferPavement && d>best && (d<2.5 || cell(x+sx*d,z+sz*d)!==1)){
      if(d>fallback){fallback=d;fx=sx;fz=sz;}
      continue;
    }
    if(d>best){dx=sx;dz=sz;best=d;}
    if(best>=length-.34)break;
  }
  if(!best && fallback){dx=fx;dz=fz;best=fallback;}
  const travel=best/speed, period=2*travel+pause;
  return {x,z,dx,dz,h:best?Math.atan2(dx,dz):h,travel,period,speed,phase:roll(id,5)*period};
}
// The 0xc... prefix is outside both the city and beach lattice ranges.
// Walking away from a bus is a single journey, even for a late observer.
export function passengerId(bus,x,z,k) {
  const seed=bus ^ Math.imul(Math.round(x/5),331) ^ Math.imul(Math.round(z/5),92821);
  return (0xc0000000 | ((roll(seed,31)*0x08000000|0)<<1) | k) >>> 0;
}
// Every walker on the street keeps their route in the same memory layout, whatever happens to
// them later. With a layout for each combination (friends, seats, a detour, a push) the loops
// over the crowd look every field up the slow way. A field that is not set stays undefined.
export function streetRoute(p) {
  return {
    x:p.x, z:p.z, dx:p.dx, dz:p.dz, h:p.h, travel:p.travel, period:p.period, speed:p.speed, phase:p.phase, pause:p.pause,
    exitAt:p.exitAt, look:p.look, seat:p.seat, side:p.side, place:p.place, party:p.party, base:p.base, lead:p.lead,
    preferPavement:p.preferPavement, pavement:p.pavement, night:p.night, dayAdmission:p.dayAdmission,
    nightAdmission:p.nightAdmission, parkingVersion:p.parkingVersion, strideOffset:p.strideOffset,
    returnTo:p.returnTo, escape:p.escape, sideStep:p.sideStep||0, blocked:p.blocked||0, retryAt:p.retryAt||0,
    heightDirty:!!p.heightDirty, localLaunch:!!p.localLaunch, airRemainder:p.airRemainder||0, airAt:p.airAt||0,
    crossingPose:undefined   // each walker's own (traffic-clearance.js)
  };
}
export function sampleWalk(route,t,out){
  const time=route.exitAt===undefined ? (t+route.phase)%route.period :
    Math.max(0,Math.min(route.travel,t-route.exitAt));
  const back=time>route.travel, idle=time>=2*route.travel;
  const d=idle?0:(back?2*route.travel-time:time)*route.speed;
  out.x=route.x+route.dx*d; out.z=route.z+route.dz*d;
  out.h=route.h+(back?Math.PI:0); out.v=idle?0:route.speed;
  out.distance=d;
  // Animation phase follows distance along the same trip on both phones.
  out.stride=(idle?2*route.travel:time)*route.speed;
  return out;
}

// Scan nearest blocks first, refresh after 1.25s or entering a new block.
// Incremental work even when teleporting. No frame-time citywide enumeration.
const offsets=[];
for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)offsets.push([i,j]);
offsets.sort(([x,z],[a,b])=>x*x+z*z-a*a-b*b);
export function streetScanner(){
  let cursor=0,remaining=0, ix=0,iz=0;
  return (x,z,dt,jump,visit,radius=Infinity)=>{
    remaining-=dt;
    if(jump || cursor===offsets.length && (remaining<=0 || Math.floor(x/25)!==ix || Math.floor(z/25)!==iz)) cursor=0;
    if(cursor===offsets.length)return;
    if(!cursor){ix=Math.floor(x/25);iz=Math.floor(z/25);remaining=1.25;}
    const end=performance.now()+(jump?4:.3);
    while(cursor<offsets.length){
      const p=offsets[cursor++], a=(ix+p[0])*10,b=(iz+p[1])*10;
      // The ten lattice samples on each axis are inside this 25 m block.
      // Use the current camera, not the stale centre of an incremental scan.
      const dx=Math.max(0,Math.abs(x-a*PITCH-12.5)-12.5);
      const dz=Math.max(0,Math.abs(z-b*PITCH-12.5)-12.5);
      if(dx*dx+dz*dz>radius*radius)continue;
      for(let i=a;i<a+10;i++)for(let j=b;j<b+10;j++)visit(i,j);
      if(performance.now()>end)break;
    }
  };
}


// Advance a shared launch in identical 60 Hz steps, including the initial
// network catch-up. Retain sub-tick time and cap the work after a long stall.
export function launchTicks(state,dt){
  const ticks=(state.airRemainder||0)+Math.max(0,Math.min(.45,dt))*60;
  const whole=Math.floor(ticks+1e-8);
  state.airRemainder=ticks-whole;
  return whole;
}

// Use the person, never a frame or a compacted array slot, for cadence.
export const walkSpeed=(id,base)=>base*(.72+.56*roll(id,9));
export const runSpeed=(id,base)=>base*(.81+.38*roll(id,23));

// A parked mesh can stream in around an already visible walker. Find the
// closest free shoulder without crossing a wall. Only a walker already in
// a parking footprint may take this path, and only until the first exit.
export function parkingExit(x,z,tx,tz,cell,clear) {
  if(!cell(x,z) || clear(x,z))return null;
  const heading=Math.atan2(tx-x,tz-z);
  let best=Infinity,exit=null;
  for(let i=0;i<12;i++){
    const h=heading+Math.PI*i/6,dx=Math.sin(h),dz=Math.cos(h);
    for(let j=1;j<=10;j++){
      const d=j*.3,px=x+dx*d,pz=z+dz*d;
      if(d>=best || !cell(px,pz))break;
      if(clear(px,pz)){
        const score=d+.6*(1-Math.cos(h-heading));
        if(score<best){best=score;exit={x:px,z:pz};}
        break;
      }
    }
  }
  return exit;
}

// Day and night densities share one admission roll. The quieter shift
// supplies the regulars and the busier one adds its own extras. An anchor
// can then keep its clothes, speed and pause across a shift change, even
// when a viewer joins after the switch. No extra actor IDs or packets.
export function nightRegular(chance,day,night){
  return chance<night && (night<=day || chance>=day);
}

// A late parking mask can change the winning direction without ever
// blocking the walker's current step. Re-evaluate from the same origin,
// then retrace the old leg on foot instead of jumping to the new sample.
export function refreshWalk(id,path,cell,block){
  if(!cell(path.x,path.z))return false;
  const next=walkPath(id,path.x,path.z,cell,block,path.speed,path.pause,true,path.preferPavement);
  if(next.travel<.9 || (next.dx===path.dx && next.dz===path.dz && next.travel===path.travel))return false;
  Object.assign(path,next);
  path.returnTo={x:path.x,z:path.z};
  return true;
}

// A bumper can push someone onto the far side of a corner. The direct
// line to their current timetable position may now hit a wall. Rejoin
// the original segment nearby, only along a short walkable connector.
export function rejoinWalk(path,x,z,clear){
  const length=path.speed*path.travel;
  const along=(x-path.x)*path.dx+(z-path.z)*path.dz;
  const nearest=Math.min(length,Math.max(0,along));
  for(let i=0;i<=12;i++){
    const s=nearest+(i%2?1:-1)*Math.ceil(i/2)*.5;
    if(s<0||s>length)continue;
    const px=path.x+s*path.dx, pz=path.z+s*path.dz;
    const dx=px-x,dz=pz-z,d2=dx*dx+dz*dz;
    if(d2<.005**2 || d2>25)continue;
    // The connector can graze the same half-metre corners as the route.
    const d=Math.sqrt(d2);
    if(clear(px,pz) && clearLeg(x,z,dx/d,dz/d,d,clear)===d)return {x:px,z:pz};
  }
  return null;
}

// Grass, sand and local streets all have mask value 2. Only the road
// strokes in the original mask pass qualify for a pavement start.
export function onMinorRoad(x,z,items) {
  for(const it of items) {
    if(it.g!==0 || !it.line || x<it.a || x>it.c || z<it.b || z>it.d)continue;
    const r=it.w*.5+.36, p=it.line;
    for(let i=2;i<p.length;i+=2){
      const a=x-p[i-2], b=z-p[i-1], dx=p[i]-p[i-2], dz=p[i+1]-p[i-1];
      const u=Math.max(0,Math.min(1,(a*dx+b*dz)/(dx*dx+dz*dz || 1)));
      if((a-u*dx)**2+(b-u*dz)**2<=r*r)return true;
    }
  }
  return false;
}

// Reuse the same person, clothes and walking clock but start on the
// nearest pavement, not in a queue. Only probe at admission. The tiny
// seed offset breaks ties and avoids stacking walkers on a cell centre.
export function pavementWalk(id,x,z,clear,block,speed,pause) {
  const ox=Math.floor(x/block)*block,oz=Math.floor(z/block)*block;
  const cx=Math.floor(x*CPM), cz=Math.floor(z*CPM);
  let best=2.5**2, px,pz;
  for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
    const a=(cx+i+.5)/CPM, b=(cz+j+.5)/CPM;
    const d=(a-x)**2+(b-z)**2;
    if(d>=best || a<ox || a>=ox+block || b<oz || b>=oz+block || clear(a,b)!==1)continue;
    px=a;pz=b;best=d;
  }
  if(px===undefined)return null;
  const plan=walkPath(id,px+.33*(roll(id,31)-.5),pz+.33*(roll(id,32)-.5),clear,block,speed,pause);
  if(plan.travel<.9 || plan.travel*speed<2.5)return null;
  plan.pavement=true;
  return plan;
}
