// node tools/perf/district-gallery.mjs OUTPUT_DIR path/to/progress.json [path/to/shots.json ...]
// Build an offline review page. Input order is priority order for duplicates.
import {readdirSync,readFileSync,writeFileSync,copyFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname,basename,join} from 'node:path';
import {createHash} from 'node:crypto';
const [dest,...sources]=process.argv.slice(2);
mkdirSync(dest,{recursive:true});
const rows=new Map();
for(const file of sources){
  const data=JSON.parse(readFileSync(file));
  for(const {name,id,hour,status:s,file:rel,bundle} of data.shots||data){
    if(!/^-?\d+_-?\d+$/.test(id)||!Number.isFinite(hour))continue;
    const k=id+'-'+hour;
    if(rows.has(k))continue;
    const path=resolve(dirname(file),rel);
    if(!path.startsWith(resolve(dirname(file))+'/')||basename(path)!==k+'.jpg')throw Error('Bad path '+rel);
    const hash=createHash('sha256').update(readFileSync(path)).digest('hex').slice(0,10);
    const src=k+'-'+hash+'.jpg';
    if(!existsSync(join(dest,src)))copyFileSync(path,join(dest,src));
    const tile=Math.floor(s.x/500)+'_'+Math.floor(s.z/500);
    const flags=[];
    if(id!==tile)flags.push('Crossed tile boundary');
    if(!s.stationary&&(s.backs||s.dist<15))flags.push('Check route');
    if(s.routeOffset>5)flags.push(s.routeOffset+' m from planned route');
    if(s.insideParked?.some(p=>p.depth>.35))flags.push('Possible parked overlap');
    // Annotate active physics separately from spatial review flags.
    const motion=s.stationary?['Stationary view']:[];
    if(s.airbornePeople?.some(([x,z])=>Math.hypot(x-s.x,z-s.z)<35)) motion.push('Airborne pedestrian nearby');
    if(s.tumbling?.some(([x,z])=>Math.hypot(x-s.x,z-s.z)<35)) motion.push('Tumbling vehicle nearby');
    rows.set(k,{name,id,hour,src,tile,flags,motion,bundle:bundle||data.bundle||'Earlier sample'});
  }
}
const shots=[...rows.values()];
const roads=readdirSync('world/tiles').filter(file=>/^-?\d+_-?\d+\.json$/.test(file) &&
  JSON.parse(readFileSync(join('world/tiles',file))).roads.length).map(f=>f.slice(0,-5));
writeFileSync(join(dest,'index.html'),`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Palermo Drive · Street survey</title>
<style>
*{box-sizing:border-box}body{max-width:1520px;margin:auto;padding:4vw;background:#f6f3e9;color:#133633;font:16px/1.45 system-ui}
nav,form,footer{display:flex;gap:12px;flex-wrap:wrap;align-items:center}nav{justify-content:space-between}a{color:inherit}
h1{font:normal clamp(38px,6vw,84px)/1.05 Georgia;margin:.6em 0 .2em}
p{max-width:65ch}input,select{font:inherit;background:transparent;border:1px solid #758d80;border-radius:.35em;padding:.55em;min-width:0;max-width:100%}
input{flex:1 1 14em}output{font-weight:bold}main{display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));margin-top:2em}
article{min-width:0}h2{font-size:1.12em;margin:6px 0}img{display:block;width:100%;aspect-ratio:844/390;background:#dedcca;object-fit:contain}
small{display:block;font-variant-numeric:tabular-nums}strong{display:block;color:#983e17}footer{margin:2em 0}
details{margin:1.6em 0}summary{cursor:pointer;font-weight:bold}
#areas{display:grid;gap:2px;width:min(100%,480px);margin:1em 0}
#areas button{display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,1fr);gap:1px;padding:1px;background:none;aspect-ratio:1;border:none}
#areas button:enabled{cursor:pointer}#areas button:is(:hover:enabled,:focus-visible,[aria-pressed=true]){outline:2px solid #983e17}
#areas i{background:#d2d0c5}#areas .seen{background:#187266}#areas .match{background:#bf511a}
#clear{font:inherit;color:inherit;text-decoration:underline;background:none;border:0;cursor:pointer}
</style>
<nav><a href="../Palermo-Review.html">Palermo Drive</a><a href="../Quartiere/districts.html">Road inventory ↗</a></nav>
<h1>Palermo, street by street</h1>
<p>Short drives and stationary views on tracks and narrow paths. Open a frame at full size to inspect the road and façades. Flags identify candidates for review. A single frame cannot establish a collision or a performance problem.</p>
<details><summary>Street coverage · ${new Set(shots.map(s=>s.tile).filter(k=>roads.includes(k))).size} of ${roads.length} road tiles</summary>
<p>North is up. Each square spans 500 m. Green marks a captured position, orange a match for the current filters and grey a road tile without a capture. Choose a 2 km block to browse it.</p>
<div id="areas"></div><span id="areaName" aria-live="polite"></span> <button id="clear" hidden>Show all areas</button></details>
<form onsubmit="return false">
<input aria-label="Street or tile" placeholder="Street or tile" type="search">
<select aria-label="Time"><option value="">Any hour</option><option value="13">Day</option><option value="22">Night</option></select>
<label><input type="checkbox"> Flagged only</label>
<output aria-live="polite"></output></form>
<main></main><footer><a href="#">Back to top ↑</a></footer>
<script>
const shots=${JSON.stringify(shots).replaceAll('<','\\u003c')};
const form=document.querySelector('form'),main=document.querySelector('main');
const areas=document.querySelector('#areas'),clear=document.querySelector('#clear'),areaName=document.querySelector('#areaName');
const roadTiles=${JSON.stringify(roads)};
const cells=new Map(),blocks=new Map();
let area=null;
const coords=roadTiles.map(k=>k.split('_').map(Number));
const minX=Math.min(...coords.map(c=>c[0])),minZ=Math.min(...coords.map(c=>c[1]));
const columns=1+Math.floor((Math.max(...coords.map(c=>c[0]))-minX)/4);
areas.style.gridTemplateColumns='repeat('+columns+',1fr)';
function choose(block){
 area=area===block?null:block;
 for(const b of blocks.values()) b.setAttribute('aria-pressed',String(b===area));
 clear.hidden=!area;areaName.textContent=area?.title||'';
 show();
}
for(const [x,z] of coords.sort((a,b)=>a[1]-b[1]||a[0]-b[0])){
 const col=Math.floor((x-minX)/4),row=Math.floor((z-minZ)/4),id=row*columns+col;
 if(!blocks.has(id)){
  const b=document.createElement('button');
  b.style.gridArea=(row+1)+' / '+(col+1);
  b.disabled=true;b.onclick=()=>choose(b);
  b.title='Block '+String.fromCharCode(65+col)+(row+1);
  blocks.set(id,b);areas.append(b);
 }
 const block=blocks.get(id),cell=document.createElement('i'),k=x+'_'+z;
 cell.style.gridArea=((z-minZ)%4+1)+' / '+((x-minX)%4+1);
 block.append(cell);cells.set(k,cell);
}
for(const s of shots){
 const cell=cells.get(s.tile);
 if(!cell)continue;
 cell.className='seen';
 const b=cell.parentNode;
 if(b.disabled){
  b.disabled=false;b.title+=' · '+s.name;
  b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed','false');
 }
}
clear.onclick=()=>choose(null);
function show(){
 main.replaceChildren();
 const [q,h,f,o]=form.elements;
 const filter=!!(q.value||h.value||f.checked||area);
 for(const c of cells.values()) c.classList.remove('match');
 for(const s of shots){
  const cell=cells.get(s.tile);
  if(area&&cell?.parentNode!==area)continue;
  if(!(s.name+' '+s.id+' '+s.tile).toLowerCase().includes(q.value.toLowerCase())||
     h.value&&Number(h.value)!==s.hour||f.checked&&!s.flags.length)continue;
  if(filter)cell?.classList.add('match');
  const card=document.createElement('article'),a=document.createElement('a'),im=document.createElement('img');
  im.alt=s.name+' at '+s.hour+':00';im.loading='lazy';im.src=a.href=s.src;
  a.append(im);card.append(a);
  for(const [el,text] of [['h2',s.name],['small',s.hour+':00 · '+s.id+' · '+s.bundle],['small',s.motion.join(' · ')],['strong',s.flags.join(' · ')]]){
   if(!text)continue;
   const node=document.createElement(el);node.textContent=text;card.append(node);
  }
  main.append(card);
 }
 o.textContent=main.childElementCount+' of '+shots.length+' views';
}
form.oninput=show;show();
</script></html>`);
console.log(shots.length,'views',new Set(shots.map(s=>s.tile)).size,'tiles',shots.filter(s=>s.flags.length).length,'flagged');
