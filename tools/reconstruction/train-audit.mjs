import fs from 'node:fs';
import assert from 'node:assert/strict';
import { TRAIN_PATHS } from '../../src/landmarks/train-paths.js';
import { timetable,railPoint } from '../../src/landmarks/train-motion.js';

const cache = new Map();
function obstacles(i,jTile) {
  const k=i+'_'+jTile;
  if (cache.has(k)) return cache.get(k);
  const list=[];
  for(let a=i-1;a<=i+1;a++) for(let b=jTile-1;b<=jTile+1;b++){
    const file = new URL('../../world/tiles/'+a+'_'+b+'.json',import.meta.url);
    if(!fs.existsSync(file))continue;
    const tile=JSON.parse(fs.readFileSync(file));
    const add=(p,r,n,closed=false)=>{
      for(let h=closed?0:2;h<p.length;h+=2){
        const j=h||p.length,x=p[j-2],z=p[j-1],dx=p[h]-x,dz=p[h+1]-z;
        if(Math.max(x,x+dx)<i*500-r||Math.min(x,x+dx)>(i+1)*500+r||
           Math.max(z,z+dz)<500*jTile-r||Math.min(z,z+dz)>(jTile+1)*500+r)continue;
        list.push({x,z,dx,dz,r,n});
      }
    };
    for(const poly of tile.streets?.asphalt||[])for(const p of poly)add(p,2.2,'asphalt',true);
    for(const o of tile.fences||[])add(o.p,2.2,'fence '+o.k);
    for(const o of tile.structs||[])add(o.p,2.5+(o.w||4)/2,'structure '+o.id);
    // The generic Centrale roof is removed by the platform landmark.
    for(const o of tile.buildings||[])if(o.id!=='w978238718')add(o.p,2.5,'house '+o.id,true);
    for(const o of tile.roads||[])add(o.p,2.5+Math.max(o.w||0,o.cw||0,3)/2,o.k+' '+(o.n||''));
  }
  for(const [x,z,r] of [[-4573,-5741,9],[-4657,-5736,4],[-5539,-6445,4]])list.push({x,z,r:r+5,dx:0,dz:0,n:'cut'});
  cache.set(k,list);
  return list;
}
function check(x,z){
  for(const a of obstacles(Math.floor(x/500),Math.floor(z/500))){
    const X=x-a.x,Z=z-a.z;
    const u=Math.max(0,Math.min(1,(X*a.dx+Z*a.dz)/(a.dx*a.dx+a.dz*a.dz||1)));
    if((X-a.dx*u)**2+(Z-a.dz*u)**2<=a.r*a.r)return a.n;
  }
}

// Check swept clearance at 0.5 m intervals. The 2.2 m margin includes
// sampling error and the car body's chord offset around bends.
const occupied=new Map();
for(const path of TRAIN_PATHS) {
  const route=timetable(path), point={};
  for(let d=0; d<=route.end; d+=.5) {
    const {x,z}=railPoint(route,d,point);
    const conflict=check(x,z);
    assert.equal(conflict,undefined,path.name+' '+d+' m '+conflict);
    const i=Math.floor(x/6),j=Math.floor(z/6);
    for(let a=i-1;a<=i+1;a++) for(let b=j-1;b<=j+1;b++){
      for(const other of occupied.get(a+','+b)||[]) {
        if(other.path!==path)
          assert.ok(Math.hypot(other.x-x,other.z-z)>5,path.name+' intersects '+other.path.name);
      }
    }
    const key=i+','+j;
    if(!occupied.has(key))occupied.set(key,[]);
    occupied.get(key).push({x,z,path});
  }
  console.log(path.name,route.end.toFixed(1),path.stops.map(d=>railPoint(route,d,{})));
}
