// Resolve just one contact, at the instant the hand lands. Reuse the two
// street collision grids, including the actual multicircle prop footprints.
import { crestAt } from '../walls/clearance.js';

const REACH = 1.95, WIDTH = .43, CONE = 255;
const clamp01 = x => Math.max(0, Math.min(1, x));
function keyOf(c) {
  let key = 0;
  for (let i=0; i<c.model.length; i++) key = (key * 31 + c.model.charCodeAt(i)) & 255;
  return key===CONE ? 0 : key;
}
function reactive(c) {
  return c && c.st===0 && !c.dead && c.circ && c.sp && c.sp.kind!=='park' &&
    (c.sp.cafe || Number.isFinite(c.sp.thr));
}

export function streetSlap({grid, cellIJ, scaleR, hit, cafe, impact}) {
  let send, cones;
  function kick(c,fx,fz,remote) {
    if (!cones.kick(c,fx,fz)) return false;
    if (!remote) send?.(c.x,c.z,fx,fz,CONE);
    return true;
  }
  function apply(c,fx,fz,remote) {
    if (c.sp.cafe) {
      // The heavier table slides, the lighter chair bounces. Both already
      // publish absolute positions via cafe-motion, including chain nudges.
      return cafe.push(c,fx,fz,c.sp.table ? 4.3 : 5.5,true);
    }
    // Give the prop the impulse, never mutate the walking player's velocity.
    // A cassonetto should tip and spill its bags, a small litter bin flies.
    const speed = c.model==='bin_small' ? 5.8 : Math.max(4.2,c.sp.thr+.1);
    const pc = {vx:fx*speed,vz:fz*speed,th:Math.atan2(fx,fz),remote};
    const previous = c.tsoft;
    hit(pc,c,-fx,-fz,0,0);
    if (c.st===0 && previous===c.tsoft) return false;
    if (c.st!==0) impact(c.x,c.z,speed);
    if (!remote) send?.(c.x,c.z,fx,fz,keyOf(c));
    return true;
  }
  function applyStreetSlap(x,z,fx,fz,key) {
    const mag=Math.hypot(fx,fz);
    if (![x,z,fx,fz].every(Number.isFinite) || Math.abs(x)>20000 || Math.abs(z)>20000 ||
        mag<.9 || mag>1.1) return false;
    let target;
    if (key===CONE) {
      if (!cones) return false;
      for (const c of cones.bodies) {
        if (c.state===1 || (c.x-x)**2+(c.z-z)**2>.05**2) continue;
        if (target) return false;
        target=c;
      }
      return !!target && kick(target,fx/mag,fz/mag,true);
    }
    for(let i=Math.floor((x-.05)/8); i<=Math.floor((x+.05)/8); i++)
      for(let j=Math.floor((z-.05)/8); j<=Math.floor((z+.05)/8); j++){
        const list=grid.get(cellIJ(i,j));
        if(!list)continue;
        for(const c of list) {
          if(!reactive(c) || c.sp.cafe || (c.x-x)**2+(c.z-z)**2>.05**2 || keyOf(c)!==key)continue;
          if(target)return false;
          target=c;
        }
      }
    return !!target && apply(target,fx/mag,fz/mag,true);
  }

  function slap(x,y,z,fx,fz,walls,hooks,deck=0) {
    let best=Infinity, prop, edge, point;
    function consider(c,s,wx,wz,r,top) {
      const dx=wx-x,dz=wz-z, ahead=dx*fx+dz*fz, side=Math.abs(dx*fz-dz*fx);
      if(ahead<.01 || side>WIDTH+r || side>ahead*.8+r || top<y+.03)return;
      const d=Math.hypot(dx,dz), reach=Math.max(0,d-r);
      if(reach>REACH)return;
      const rank=reach+Math.max(0,side-r)*.85;
      if(rank>=best)return;
      best=rank;prop=c;edge=s;
      point={x:x+dx*reach/d,y:Math.min(y+1,top),z:z+dz*reach/d};
    }
    for(let i=Math.floor((x-6)/8); i<=Math.floor((x+6)/8); i++)
      for(let j=Math.floor((z-6)/8); j<=Math.floor((z+6)/8); j++){
        const list=grid.get(cellIJ(i,j));
        if(!list)continue;
        for(const c of list) {
          if(!reactive(c) && !(c?.st===0 && !c.dead && c.sp?.kind==='solid' && c.circ))continue;
          const base=c.sp.cafe?c.y:c.y0;
          if(!(Math.abs(base-y)<2.6) || base>y+1.25)continue;
          const top=c.sp.kind==='solid' ? Infinity : base+(c.sp.H??(c.sp.hc && c.sp.he ? c.sp.hc+c.sp.he[1] : .45))*c.s;
          const sn=Math.sin(c.rot),cs=Math.cos(c.rot),scale=scaleR.has(c.model)?c.s:1;
          for(const [ox,oz,r] of c.circ)
            consider(c,null,c.x+ox*cs+oz*sn,c.z+oz*cs-ox*sn,r*scale,top);
        }
      }
    const below=Math.abs(deck)>2.5 || hooks.inCut?.(x,z);
    // Roadwork cones are separate dynamic bodies, outside the prop grid.
    if (cones && !below) for (const b of cones.bodies) {
      if (b.state===1 || Math.abs(b.x-x)>2.3 || Math.abs(b.z-z)>2.3 || b.y>y+1.25)continue;
      consider(b,null,b.x,b.z,.23,b.y+(b.state===0 ? .65 : .2));
    }
    walls.query(x-REACH,z-REACH,x+REACH,z+REACH,s=>{
      const f=s.fn;
      if(f?.gone || (s.lv!==undefined ? Math.abs(s.lv-y)>2.6 : below))return;
      const ax=s[0]-x,az=s[1]-z,ex=s[2]-s[0],ez=s[3]-s[1];
      const den=fx*ez-fz*ex;
      // Clip the forward ray to the segment. A nearby end post can also
      // catch the edge of the hand. Solid segments occlude targets behind.
      const t=Math.abs(den)>1e-6?clamp01((ax*fz-az*fx)/den):
        clamp01(((fx-ax)*ex+(fz-az)*ez)/(ex*ex+ez*ez||1));
      const wx=s[0]+ex*t,wz=s[1]+ez*t;
      const top=s.crest!==undefined?crestAt(s,wx,wz):f?.mk?f.mk.y[f.i]+(f.part===2 ? .8 : 2):Infinity;
      consider(null,s,wx,wz,0,top);
    });
    if(prop) {
      if(!prop.sp)return kick(prop,fx,fz,false) ? point : null;
      return reactive(prop) && apply(prop,fx,fz,false) ? point : null;
    }
    const f=edge?.fn;
    if(!f || !(f.edges || f.mk || f.rp || f.tile))return null;
    const speed=Math.max(4.2,(f.thr||0)+.1);
    return hooks.breakFence?.(edge,speed,-fx,-fz,{vx:fx*speed,vz:fz*speed}) ? point : null;
  }
  return {slap, bindSlapCones:pool=>{cones=pool;}, registerStreetSlap:fn=>{send=fn;}, applyStreetSlap};
}
