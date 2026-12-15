// Fit the two spectator groups to the pavement after its street mask
// arrives. Keep the original side of the road, prefer the closest position
// and never displace an earlier spectator to make room for a later one.
const along = [0, .85, -.85, 1.7, -1.7, 2.55, -2.55, 3.4, -3.4];
const across = [0, .7, -.7, 1.4, -1.4, 2.1, -2.1, 2.8, 3.5];
function spaced(group, i, x, z) {
  for(let j=0;j<i;j++) {
    const q=group[j], dx=x-q.x, dz=z-q.z;
    if (dx*dx+dz*dz<.78*.78) return false;
  }
  return true;
}
export function fitRaceFan(group,i,walk,ground) {
  const p=group[i];
  if (p.fitted && walk(p.x,p.z) && spaced(group,i,p.x,p.z)) return;
  let score=Infinity, bestX, bestZ;
  for(const a of along) {
    if(a*a>=score) break;
    for(const b of across) {
      const cost=a*a+b*b;
      if(cost>=score || b+p.margin<.55) continue;
      const x=p.anchorX+b*p.outX-a*p.outZ, z=p.anchorZ+b*p.outZ+a*p.outX;
      const cell=walk(x,z);
      if(!cell || cell===3 || !spaced(group,i,x,z)) continue;
      const value=cost+(cell===1?0:9);
      if(value<score){score=value;bestX=x;bestZ=z;}
    }
  }
  if(score===Infinity) return;
  p.x=p.px=bestX; p.z=p.pz=bestZ; p.y=ground(bestX,bestZ); p.fitted=true;
}
