import {aggregate,limits,phases} from './field-data.js';
const $=s=>document.querySelector(s), target=$('#results'), filters={};
const privateView=['127.0.0.1','localhost'].includes(location.hostname)&&location.search==='?shared';
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en',{maximumFractionDigits:1}):'—';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const modes=['Walking','Driving','Flying'], ages=['0–1 min','1–5 min','5–10 min','10–20 min','20+ min'];
const card=(title,n,sub)=>`<article><small>${title}</small><strong>${n}</strong><small>${sub}</small></article>`;
const table=(cols,rows)=>`<div class="wrap"><table><thead><tr>${cols.map(c=>'<th>'+c+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
const band=i=>i==null?'—':i===14?'5,000+':(limits[i-1]||0)+'–'+limits[i];
const cell=c=>c.x+', '+c.z;
const colour=c=>c.rate<60?'#58dcc2':c.rate<200?'#ffcb79':'#fd6678';
const labels=[[-3800,-9600,'Mondello'],[-7300,-3800,'Borgo Nuovo'],[600,-2900,'Porto'],[-900,630,'Centro'],[2700,3300,'Forum'],[-8300,3600,'Monreale']];
function map(rows) {
  return `<svg id="map" viewBox="-12000 -13000 21000 21000"><image href="./perf-map.svg" width="21000" height="21000" x="-12000" y="-13000"/>${rows.map(c=>`<rect x="${500*c.x}" y="${500*c.z}" width="475" height="475" fill="${colour(c)}"><title>${cell(c)} · ${fmt(c.fps)} FPS · ${fmt(c.rate)} s lost per 10 min</title></rect>`).join('')}${labels.map(([x,z,n])=>`<text x="${x}" y="${z}">${n}</text>`).join('')}</svg>`;
}
function largest(e) {
  const peak=['gpuMs','world','traffic','crowd','physics','draw','other'].sort((a,b)=>(e[b]||0)-(e[a]||0))[0];
  return e[peak] >= e.gap*.4 ? (peak==='gpuMs'?'GPU':peak) : 'Unclear';
}
function render(r) {
  const {options,total:t,stages:s}=r;
  $('#scope').textContent=(privateView?'Shared · Last 7 days · Map and trends require 3 visits per group'+(r.capped?' · Latest 10,000 events only':''):'This browser only · Preview')+' · '+r.visits+' visits';
  $('nav').innerHTML=Object.entries({g:'builds',d:'devices',gpu:'GPUs',chip:'chips',browser:'browsers',mode:'activities'}).map(([k,name])=>
    `<select aria-label="${name}" data-k="${k}"><option value="">All ${name}</option>${(k==='mode'?['0','1','2']:options[k]).map(v=>`<option value="${esc(v)}" ${v===filters[k]?'selected':''}>${esc(k==='mode'?modes[v]:v)}</option>`).join('')}</select>`).join('')+'<button>Refresh</button>';
  const group=(title,arr)=>table([title,'Visits','Minutes','FPS','Lost s / 10m','MP'],arr.map(([label,c])=>[label,fmt(c?.visits),fmt(c?.elapsed/60000),fmt(c?.fps),fmt(c?.rate),fmt(c?.mp)]));
  target.innerHTML=`<section class="cards">${card('Frame throughput',fmt(t.fps)+' FPS',fmt(t.frames)+' frames · '+fmt(t.elapsed/60000)+' minutes')}${card('Lost above 16.67 ms',fmt(t.rate)+' s','per 10 min · '+fmt(t.rate30)+' s above 33 ms')}${card('Gaps ≥ 100 ms',fmt(t.stalls),fmt(t.severe)+' ≥ 250 ms · max '+fmt(t.max)+' ms')}${card('Pooled p99',band(r.p99)+' ms',filters.mode?'All activities only':'p95 '+band(r.p95)+' ms')}
</section>
  ${!t.frames ? (privateView ? '<p>No measured play yet. Check the filters or wait for a staging report.</p>' : '<p>No measured play yet. <a href="/?field=sample">Start a diagnostic drive</a> in this browser, drive for a minute and return here. Check the filters if no frames appear.</p>') : ''}
  <section><article><h2>Time lost above the 60 FPS budget</h2>${map(r.cells)}<i class="legend"></i><small>Green under 60 s · Amber 60–200 s · Red 200+ s per 10 minutes</small><small>500 m squares · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a></small></article>
  <article><h2>Where the most time was lost</h2><small>Ranked by total impact. Short visits can skew rates.</small>
  ${table(['Cell X, Z','Lost s','Visits','FPS','s / 10m','≥100 ms'],r.cells.map(c=>['<span style="color:'+colour(c)+'">■</span> '+cell(c),fmt(c.lost/1000),c.visits,fmt(c.fps),fmt(c.rate),c.stalls]))}
  <p>Lost time sums the part of each frame above budget. Compare similar activities and hardware before drawing conclusions.</p></article></section>
  <section><article><h2>Performance by play time</h2>${group('Age',ages.map((a,i)=>[a,r.age[i]]))}<small>MP = rendered megapixels. Later groups contain only players who continued. A decline alone cannot establish overheating.</small></article>
  <article><h2>Startup and recovery · All activities</h2>${table(['Stage','Visits','Median time'],[['boot','Boot'],['ready','Ready'],['draw','First frame'],['play','Playable'],['error','Error']].map(([k,n])=>[n,s[k]?.count||0,fmt(s[k]?.median)+' ms']))}
  <p>${r.losses} foreground context losses · ${r.restored} restored · ${r.recovered} resumed gameplay · ${fmt(r.recoveryMs/r.recovered)} ms mean recovery. ${r.background} background losses. Unresolved exits are unknown.</p></article></section>
  <details open><summary>Frame diagnostics · ${r.probes.length} sampled windows</summary><p>Compare ordinary windows with stalls. Largest highlights a measured phase covering at least 40% of the gap, a lead to investigate. CPU draw measures submission. GPU time is separate. A dash means unavailable. Up to 50 windows of each type are shown, longest gaps first. Timings in ms.</p>
  ${r.probes.length?table(['Window','Cell','Mode','Largest','Gap','Camera','Age','CPU','GPU','World','Traffic','Crowd','Physics','Draw','Other','Calls','Triangles','Tiles','Jobs','Programs','Textures','Pixels','km/h','Before','After'],r.probes.map(e=>[esc(e.kind),cell(e),modes[e.mode],largest(e),fmt(e.gap),e.mode===0?'On foot':(['Ri fora','Ri rintra','Cofanu','Luntanu','Tablet','Specchi','Ri supra'][e.view]||'—'),ages[e.age],...phases.map(k=>fmt(e[k]))])):'No sampled windows in this selection.'}</details>
  <details><summary>Compare builds</summary>${group('Build',r.builds.map(c=>[esc(c.build),c]))}</details>
  ${filters.mode?'':`<details><summary>Drawn frame distribution · ${fmt(r.skips)} refreshes intentionally skipped</summary>${table(['Gap in ms','Frames','Share'],r.hist.map((n,i)=>[band(i),fmt(n),'<i style="width:'+100*n/Math.max(1,t.frames)+'%"></i>'+fmt(100*n/t.frames)+'%']))}</details>`}`;
}
let generation=0;
async function refresh(){
  const id=++generation;
  try{
    const r=privateView?await fetch('/api/field?'+new URLSearchParams(filters)).then(res=>res.json()):aggregate(JSON.parse(localStorage.getItem('pd-field-preview')||'[]'),filters);
    if(id!==generation)return;
    if(r.error)throw Error(r.error);
    render(r);
  }catch(e){target.textContent='Diagnostics unavailable. '+e.message;}
}
$('nav').onchange=e=>{filters[e.target.dataset.k]=e.target.value;refresh();};
$('nav').onclick=e=>{if(e.target.tagName==='BUTTON')refresh();};
window.addEventListener('storage',e=>{if(e.key==='pd-field-preview')refresh();});
refresh();
