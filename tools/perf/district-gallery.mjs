// node tools/perf/district-gallery.mjs OUTPUT_DIR path/to/progress.json [path/to/shots.json ...]
// Build an offline review page. Input order is priority order for duplicates.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname,basename,join} from 'node:path';
import {createHash} from 'node:crypto';
const [dest,...sources]=process.argv.slice(2);
mkdirSync(dest,{recursive:true});
const rows=new Map();
for(const file of sources){
  const data=JSON.parse(readFileSync(file));
  for(const {name,id,hour,status:s,file:rel} of data.shots||data){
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
    if(s.backs||s.dist<15)flags.push('Check route');
    if(s.insideParked?.some(p=>p.depth>.35))flags.push('Possible parked overlap');
    // Annotate active physics separately from spatial review flags.
    const motion=[];
    if(s.airbornePeople?.some(([x,z])=>Math.hypot(x-s.x,z-s.z)<35)) motion.push('Airborne pedestrian nearby');
    if(s.tumbling?.some(([x,z])=>Math.hypot(x-s.x,z-s.z)<35)) motion.push('Tumbling vehicle nearby');
    rows.set(k,{name,id,hour,src,tile,flags,motion,bundle:data.bundle||'Earlier sample'});
  }
}
const shots=[...rows.values()];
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
</style>
<nav><a href="../Palermo-Review.html">Palermo Drive</a><a href="../Quartiere/districts.html">Road inventory ↗</a></nav>
<h1>Palermo, street by street</h1>
<p>Short driving samples outside the usual routes. Open a frame at full size to inspect the road and façades. Flags identify candidates for review. A single frame cannot establish a collision or a performance problem.</p>
<form onsubmit="return false">
<input aria-label="Street or tile" placeholder="Street or tile" type="search">
<select aria-label="Time"><option value="">Any hour</option><option value="13">Day</option><option value="22">Night</option></select>
<label><input type="checkbox"> Flagged only</label>
<output aria-live="polite"></output></form>
<main></main><footer><a href="#">Back to top ↑</a></footer>
<script>
const shots=${JSON.stringify(shots).replaceAll('<','\\u003c')};
const form=document.querySelector('form'),main=document.querySelector('main');
function show(){
 main.replaceChildren();
 const [q,h,f,o]=form.elements;
 for(const s of shots){
  if(!(s.name+' '+s.id+' '+s.tile).toLowerCase().includes(q.value.toLowerCase())||
     h.value&&Number(h.value)!==s.hour||f.checked&&!s.flags.length)continue;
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
