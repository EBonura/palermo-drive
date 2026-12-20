// On a wide enough one-way street with a food van circuit, leave the
// kerbside lane to the vendors. Their shared clock must not depend on the
// length of a local queue. Never borrow an opposing lane on a two-way road.
import { VENDOR_ROUTES } from './vendor-routes.js';

// The route generator chooses disjoint loops on the same decimetre grid
// as the traffic graph. Check both ends and direction, not just proximity.
const point=(x,z)=>Math.round(x*10)*1000000+Math.round(z*10);
const next=new Map();
for(const route of VENDOR_ROUTES){
  for(let i=0;i<route.length;i+=2){
    const j=(i+2)%route.length;
    next.set(point(route[i],route[i+1]),point(route[j],route[j+1]));
  }
}
export function sharedLaneOffset(e,G) {
  if(G && e.ow && e.w>=6 && !e.br && !e.fast && !e.ped && e.rank!==6 &&
      next.get(point(G.NX[e.a],G.NZ[e.a]))===point(G.NX[e.b],G.NZ[e.b]))return -1.65;
  return e.ow && e.w<7 ? .45 : Math.min(e.w*.23,2.6);
}
