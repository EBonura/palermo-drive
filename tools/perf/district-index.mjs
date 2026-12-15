// node tools/perf/district-index.mjs > districts.html
// Count route intersections in world grid coordinates, not camera visibility.
import {readdirSync,readFileSync} from 'node:fs';
import {SCENES} from './drives.mjs';
// node tools/perf/district-index.mjs --sample 24  # CSV for district-views
import {sampleStreets} from './district-sample.mjs';
import {tileDrive,tileLook} from './tile-drive.mjs';
const tiles=new Map();
const bounds=JSON.parse(readFileSync('world/manifest.json')).bbox;
for(const file of readdirSync('world/tiles').filter(f=>/^-?\d+_-?\d+\.json$/.test(f))){
  const key=file.slice(0,-5),[x,z]=key.split('_').map(Number);
  const t=JSON.parse(readFileSync('world/tiles/'+file));
  const roads=new Map();
  for(const {n,p} of t.roads)if(n){
    for(let i=2;i<p.length;i+=2)roads.set(n,(roads.get(n)||0)+Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]));
  }
  const names=[...roads].sort((a,b)=>b[1]-a[1]).slice(0,3).map(r=>r[0]);
  const props=t.props?.items?.length||0,buildings=t.buildings.length;
  const drive=tileDrive(t,bounds);
  const startsInside=!!drive && Math.floor(drive.line[0]/500)===x && Math.floor(drive.line[1]/500)===z;
  tiles.set(key,{look:!drive&&tileLook(t,bounds,key),x,z,key,names,props,buildings,candidate:drive?.name,startsInside,roads:t.roads.length,scenes:[]});
}
for(const [id,{at,line}] of Object.entries(SCENES)){
  const p=line||at.slice(0,2);
  const mark=(x,z)=>{
    const t=tiles.get(Math.floor(x/500)+'_'+Math.floor(z/500));
    if(t&&!t.scenes.includes(id))t.scenes.push(id);
  };
  mark(p[0],p[1]);
  for(let i=2;i<p.length;i+=2){
    const x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z;
    const cuts=[0,1];
    for(const [a,b] of [[x,dx],[z,dz]]){
      for(let k=Math.floor(Math.min(a,a+b)/500)+1;k*500<Math.max(a,a+b);k++)cuts.push((500*k-a)/b);
    }
    cuts.sort((a,b)=>a-b);
    for(let j=1;j<cuts.length;j++){
      const t=(cuts[j]+cuts[j-1])*.5;
      mark(x+dx*t,z+dz*t);
    }
    mark(p[i],p[i+1]);
  }
}
const all=[...tiles.values()],roads=all.filter(t=>t.roads),covered=roads.filter(t=>t.scenes.length);
const gaps=roads.filter(t=>!t.scenes.length).sort((a,b)=>b.props+b.buildings-a.props-a.buildings);
if(process.argv[2]==='--static'){
  console.log(roads.filter(t=>t.look).sort((a,b)=>b.buildings+b.props-a.buildings-a.props||a.key.localeCompare(b.key)).map(t=>t.key).join(','));
  process.exit(0);
}
if(process.argv[2]==='--sample'){
  const n=Number(process.argv[3]);
  if(!Number.isSafeInteger(n)||n<1)throw Error('Expected positive sample count');
  console.log(sampleStreets(gaps,n).join(','));
  process.exit(0);
}
console.error("Unmatched tiles with a potential sample",gaps.filter(t=>t.candidate).length);
console.error(all.length,roads.length,covered.length,gaps.length,gaps.slice(0,5).map(t=>[t.key,t.names[0],t.props+t.buildings]));
console.log(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Palermo Drive · District routes</title><style>
body{margin:4vw auto;padding:0 4vw;max-width:950px;background:#122127;color:#f9edd7;font:16px/1.5 system-ui}h1{line-height:1.05}input{font:inherit;padding:.55em;width:95%;margin-bottom:1em}summary{cursor:pointer;padding:.7em 0}details{border-top:1px solid #405055}b{color:#ffca67}em{color:#83e3bf}p{max-width:70ch}details p{margin-top:0}</style>
<h1>Palermo Drive · District routes</h1>
<p>${Object.keys(SCENES).length} benchmark scenes intersect <em>${covered.length} of ${roads.length}</em> tiles containing road records. <b>${gaps.length} lack a route or fixed camera.</b> This measures available benchmarks only. Separate screenshots and tests may cover these locations.</p>
<p>Each tile spans 500 m. Unmatched tiles appear first by combined building and prop record count. Street names follow the longest named segments. The source contains ${all.length} tiles in total.</p>
<input aria-label="Filter tiles" placeholder="Street, scene or tile"><div></div><script>
const tiles=${JSON.stringify([...gaps,...covered]).replaceAll('<','\\u003c')};
const list=document.querySelector('div'),input=document.querySelector('input');
function show(){
  list.replaceChildren();
  for(const t of tiles){
    const name=t.key+' · '+(t.names.join(' / ')||'Unnamed roads'),tag=t.scenes.join(', ')||'No route';
    if(!(name+' '+tag).toLowerCase().includes(input.value.toLowerCase()))continue;
    const d=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('p');
    const mark=document.createElement(t.scenes.length?'em':'b');
    mark.textContent=tag;s.append(name+' · ',mark);
    p.textContent=t.buildings+' buildings, '+t.props+' prop items, '+t.roads+' road records. Tile centre ('+(500*t.x+250)+', '+(500*t.z+250)+').';
    if(!t.scenes.length)p.textContent+=t.candidate?' Suggested short drive on '+t.candidate+'.':' Needs a custom approach.';
    d.append(s,p);list.append(d);
  }
}
input.oninput=show;show();
</script></html>`);
