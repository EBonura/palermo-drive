import {withCampusFront} from '../../src/landmarks/school-front-anchors.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openGates, gateWidth} from '../../src/walls/gate-openings.js';
import {SCHOOLS} from '../../src/landmarks/schools-data.js';
import {ADDITIONS} from '../../src/landmarks/school-additions.js';
import {addExtraWalls, EXTRA} from '../../src/walls/wall-looks-sud.js';
import {dressWalls} from '../../src/walls/wall-looks.js';
import {PHOTO_FRONTAGES} from '../../src/walls/photo-frontages.js';

const sites=[...SCHOOLS,...ADDITIONS].map(withCampusFront), byTile=new Map();
const drop=new Set(sites.flatMap(o=>Object.entries(o.dropF||{}).flatMap(([k,a])=>a.map(p=>k+':'+p))));
function distance(p,x,z) {
  let d=Infinity;
  for(let i=0;i+3<p.length;i+=2){
    const dx=p[i+2]-p[i], dz=p[i+3]-p[i+1];
    const t=Math.min(1,Math.max(0,((x-p[i])*dx+(z-p[i+1])*dz)/(dx*dx+dz*dz||1)));
    d=Math.min(d,Math.hypot(x-p[i]-dx*t,z-p[i+1]-dz*t));
  }
  return d;
}
let gates=0, affected=0;
for(const site of sites){
  if(!site.gr || !site.road || !site.gate) continue;
  const [x,z]=site.gate, r=gateWidth(site)/2;
  let changed=false;
  gates++;
  for(let i=Math.floor((x-r)/500);i<=Math.floor((x+r)/500);i++)
    for(let j=Math.floor((z-r)/500);j<=Math.floor((z+r)/500);j++){
      const id=i+'_'+j;
      if(!byTile.has(id)){
        const data=JSON.parse(readFileSync(new URL('../../world/tiles/'+id+'.json',import.meta.url)));
        const before=(data.fences||[]).filter(f=>!drop.has(id+':'+f.p.slice(0,2)));
        const after=openGates(before,id);
        assert.deepEqual(after,openGates(before,(i+200)*1000+j+200));
        for(const f of before) if(!['w','f','d','h'].includes(f.k)) assert(after.includes(f));
        byTile.set(id,{before,after});
      }
      const {before,after}=byTile.get(id);
      const blocks=f=>['w','f','d','h'].includes(f.k)&&distance(f.p,x,z)<r-1e-5;
      if(before.some(blocks)) changed=true;
      assert(!after.some(blocks),site.osm);
    }
  if(changed) affected++;
}
console.log({gates,affected});
const ids=new Set();
for(const {line} of EXTRA) for(let k=0;k<line.length;k+=2)
  for(const dx of [-10,10]) for(const dz of [-10,10])
    ids.add(Math.floor((line[k]+dx)/500)+'_'+Math.floor((line[k+1]+dz)/500));
const count=new Map();
for(const id of ids)for(const f of addExtraWalls([],id)){
  if(!EXTRA.some(e=>e.look===f.look)) continue;
  for(let i=0;i+3<f.p.length;i+=2){
    const k=f.p.slice(i,i+4).join();
    count.set(k,(count.get(k)||0)+1);
  }
}
for(const e of EXTRA) for(let i=0;i+3<e.line.length;i+=2)
  assert.equal(count.get(e.line.slice(i,i+4).join()),1,e.name);
console.log('Traced segments with a single owner',count.size);
for(const {line,look} of PHOTO_FRONTAGES){
  const rows=dressWalls([{k:'w',h:2,p:line}],o=>Array.from({length:o.p.length/2},(_,i)=>o.p.slice(i*2,i*2+2)));
  assert(rows.every(r=>r.look===look),line.join());
}
