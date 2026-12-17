// Position is measured along the track at the centre of the consist.
// The two cabs stay on their physical ends when direction changes.
export const CAR_LENGTH=19;
export function timetable(path,count=3){
  const {points,stops=[]}=path, distances=[0];
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i], [a,b]=points[i-1];
    const d=Math.hypot(x-a,z-b);
    if(!(d>0)) throw Error('Invalid rail segment '+path.name);
    distances.push(distances[i-1]+d);
  }
  const end=distances.at(-1), margin=count*CAR_LENGTH/2+2;
  if(end<=2*margin)throw Error('Short train route '+path.name);
  const places=[margin,...stops.filter(d=>d>margin+8&&d<end-margin-8).sort((a,b)=>a-b),end-margin];
  const legs=[];
  let period=0;
  function add(a,b,wait){
    const length=Math.abs(b-a);
    if(!length)return;
    const accel=.88, v=Math.min(path.speed||19,Math.sqrt(length*accel));
    const ramp=v/accel, duration=ramp+length/v;
    legs.push({a,b,ramp,v,duration,start:period,accel,sign:Math.sign(b-a)});
    period+=duration+wait;
  }
  for(let i=1;i<places.length;i++)add(places[i-1],places[i],i===places.length-1?14:9);
  for(let i=places.length-1;i>0;i--)add(places[i],places[i-1],i===1?14:9);
  return {distances,points,period,legs,end};
}

// Integrate smoothstep velocity. Zero acceleration at both ends of the
// ramp, with the same braking distance and timetable as a linear ramp.
function rampDistance(t,ramp,v){
  const u=t/ramp;
  return v*ramp*u*u*u*(1-.5*u);
}

export function positionAt(route,time){
  const t=time%route.period;
  let i=route.legs.length-1;
  while(i&&route.legs[i].start>t)i--;
  const {a,b,ramp,v,duration,start,sign}=route.legs[i];
  const u=t-start, left=duration-u;
  if(left<=0)return b;
  if(u<ramp)return a+sign*rampDistance(u,ramp,v);
  if(left<ramp)return b-sign*rampDistance(left,ramp,v);
  return a+sign*v*(u-ramp*.5);
}

export function railPoint({distances,points},d,out){
  let i=0,j=points.length-1;
  while(j-i>1){
    const k=(i+j)>>1;
    if(distances[k]>d)j=k;else i=k;
  }
  const f=(d-distances[i])/(distances[j]-distances[i]);
  out.x=points[i][0]+f*(points[j][0]-points[i][0]);
  out.z=points[i][1]+f*(points[j][1]-points[i][1]);
  return out;
}

// The driver changes cabs halfway through each terminal dwell.
export function forwardAt(route,time){
  const {legs,period}=route;
  const outbound=legs[legs.length/2-1], inbound=legs.at(-1);
  const t=time%period;
  return t<(outbound.start+outbound.duration+legs[legs.length/2].start)/2 ||
    t>=(inbound.start+inbound.duration+period)/2;
}
