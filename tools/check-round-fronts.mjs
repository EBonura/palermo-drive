// Offline review queue only. Short chords also occur on garages and tanks.
// Run node tools/check-round-fronts.mjs > /tmp/fronts.json from the repo.
import fs from 'node:fs';
import {applyDistrictHeights} from '../src/city/districts.js';

const root=new URL('../world/tiles/',import.meta.url), buildings=new Map();
// A continuous turn, excluding right-angled stair steps and straight party walls.
function arc(p) {
  const edges=[];
  for(let i=0;i<p.length;i+=2){
    const j=(i+2)%p.length, x=p[j]-p[i], z=p[j+1]-p[i+1];
    edges.push({a:Math.atan2(z,x), d:Math.hypot(x,z)});
  }
  let best=0, sign=0, turn=0, count=0;
  for(let i=0;i<edges.length*2;i++){
    const e=edges[i%edges.length], next=edges[(i+1)%edges.length];
    const delta=next.a-e.a;
    const angle=Math.atan2(Math.sin(delta),Math.cos(delta))*180/Math.PI;
    if(Math.abs(angle)>55 || Math.abs(angle)<2 || Math.max(e.d,next.d)>2.6 ||
       Math.min(e.d,next.d)<.25) {
      turn=count=sign=0;
      continue;
    }
    if(Math.sign(angle)!==sign) { turn=count=0; sign=Math.sign(angle); }
    if(++count>=edges.length) break;
    turn+=Math.abs(angle);
    if(count>=3) best=Math.max(best,turn);
  }
  return best;
}
const point=(p,j)=>p[j]+','+p[j+1];
function walls(p,visit) {
  for(let i=0;i<p.length;i+=2){
    const j=(i+2)%p.length;
    if(Math.hypot(p[j]-p[i],p[j+1]-p[i+1])<3) continue;
    const a=point(p,i),b=point(p,j);
    visit(a<b?a+' '+b:b+' '+a);
  }
}
const shared=new Map(), candidates=[];
for(const f of fs.readdirSync(root).sort()){
  if(!f.endsWith('.json')) continue;
  const data=JSON.parse(fs.readFileSync(new URL(f,root)));
  applyDistrictHeights(data);
  for(const b of data.buildings||[]){
    if(buildings.has(b.id)) continue;
    const h=b.r!==undefined?b.r-b.g:b.h;
    buildings.set(b.id,h);
    if(arc(b.p)<45) continue;
    const c={id:b.id,tile:f.slice(0,-5),height:h,wall:[]};
    candidates.push(c);
    walls(b.p,key=>{shared.set(key,[]);c.wall.push(key)});
  }
}
for(const f of fs.readdirSync(root).sort()){
  if(!f.endsWith('.json')) continue;
  for(const b of JSON.parse(fs.readFileSync(new URL(f,root))).buildings||[])
    walls(b.p,key=>shared.get(key)?.push(b.id));
}
const review=[];
for(const {id,tile,height,wall} of candidates){
  const higher=[...new Set(wall.flatMap(k=>shared.get(k)))].filter(k=>buildings.get(k)-height>=8);
  if(higher.length)review.push({id,tile,height:+height.toFixed(2),higher});
}
console.log(JSON.stringify({total:buildings.size,curved:candidates.length,flagged:review.length,review},null,2));
