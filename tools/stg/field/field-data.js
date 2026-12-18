// Same calculation on the private server and on one tester's local preview.
export const limits = [16.7,20,25,33.34,40,50,67,100,150,250,500,1000,2000,5000,Infinity];
export const phases = ['cpu','gpuMs','world','traffic','crowd','physics','draw','other','calls','tri','tiles','jobs','programs','textures','pixels','speed','pre','post'];
const unique = (rows, key) => [...new Set(rows.map(e => e[key]))];
const bucket = () => ({frames:0, elapsed:0, lost:0, lost30:0, stalls:0, severe:0, max:0, pixels:0, ids:new Set()});
function add(b, c, id) {
  b.frames+=c[4]; b.elapsed+=c[5]; b.lost+=c[6]; b.lost30+=c[7]; b.stalls+=c[8]; b.severe+=c[9];
  b.max=Math.max(b.max,c[10]); b.pixels+=c[11]*c[4]; b.ids.add(id);
}
function finish({ids,...b}) {
  return {...b, visits:ids.size, fps:b.elapsed ? b.frames*1000/b.elapsed : null,
    rate:b.elapsed ? b.lost*600/b.elapsed : null, rate30:b.elapsed ? b.lost30*600/b.elapsed : null,
    mp:b.frames ? b.pixels/b.frames/1e6 : null};
}
export function aggregate(input, filters={}, min=1) {
  const seen=new Set();
  const all=input.filter(e=>{
    if(e?.v!==2) return false;
    const key=e.vid+'-'+e.seq;
    if(seen.has(key)) return false;
    seen.add(key); return true;
  }).sort((a,b)=>a.ms-b.ms || a.seq-b.seq);
  // Boot precedes GL context creation. Attribute boot to the GPU discovered at ready.
  const byVisit=new Map(all.filter(e=>e.t==='ready').map(e=>[e.vid,e]));
  for (const [i,e] of all.entries()) {
    const ready=byVisit.get(e.vid);
    all[i]={...e,gpu:e.t==='boot' && ready ? ready.gpu : e.gpu,chip:ready?.chip || e.chip || 'other'};
  }
  const options=Object.fromEntries(['g','gpu','chip','d','browser'].map(k=>[k,unique(all,k)]));
  const rows=all.filter(e=>Object.keys(options).every(k=>!filters[k] || e[k]===filters[k]));
  const mode=c=>!filters.mode || String(c)===filters.mode;
  const total=bucket(), cells=new Map(), age=Array.from({length:5},bucket), builds=new Map();
  const funnel={}, pending=new Map(), hist=limits.map(()=>0), probes=[];
  let skips=0, losses=0, background=0, restored=0, recovered=0, recoveryMs=0;
  for(const e of rows) {
    if(e.t==='batch'){
      if(!filters.mode) { e.hist.forEach((n,i)=>hist[i]+=n); skips+=e.skips; }
      for(const c of e.cells) {
        if(!mode(c[2])) continue;
        const key=c[0]+','+c[1];
        if(!cells.has(key)) cells.set(key,{...bucket(),x:c[0],z:c[1]});
        if(!builds.has(e.g)) builds.set(e.g,{...bucket(),build:e.g});
        for(const b of [total,cells.get(key),age[c[3]],builds.get(e.g)]) add(b,c,e.vid);
      }
    } else if(e.t==='probe' && mode(e.mode)) {
      const {x,z,kind,gap,view,age,mode}=e;
      probes.push({x,z,kind,gap,view,age,mode,...Object.fromEntries(phases.map(k=>[k,e[k]??null]))});
    } else if(['boot','ready','draw','play','error'].includes(e.t)) {
      const f=funnel[e.t]??=new Map(); if(!f.has(e.vid)) f.set(e.vid,e.ms);
    } else if(e.t==='lost') {
      if(e.hid) background++; else losses++;
      pending.set(e.vid,{ms:e.ms,hid:e.hid});
    } else if(pending.has(e.vid)) {
      const p=pending.get(e.vid);
      if(e.t==='restored' && !p.restored) { if(!p.hid) restored++; p.restored=true; }
      if(e.t==='recovered') { if(!p.hid) { recovered++; recoveryMs+=e.ms-p.ms; } pending.delete(e.vid); }
    }
  }
  const visits=unique(rows,'vid').length;
  const enough=unique(rows.filter(e=>e.t==='probe'),'vid').length>=min;
  const windows=['random','stall'].flatMap(kind=>probes.filter(p=>p.kind===kind).sort((a,b)=>b.gap-a.gap).slice(0,50));
  const sorted=groups=>[...groups.values()].filter(b=>b.ids.size>=min).map(finish).sort((a,b)=>b.lost-a.lost);
  const pct=p=>{let n=Math.ceil(hist.reduce((a,b)=>a+b,0)*p);return n?limits.findIndex((_,i)=>(n-=hist[i])<=0):null;};
  return {options,visits,total:finish(total),cells:sorted(cells),builds:sorted(builds),age:age.map(b=>b.ids.size>=min?finish(b):null),
    skips, hist, p99:pct(.99), p95:pct(.95), probes:enough?windows:[],
    losses,background,restored,recovered,recoveryMs,
    stages:Object.fromEntries(Object.entries(funnel).map(([t,m])=>[t,{count:m.size,median:[...m.values()].sort((a,b)=>a-b)[Math.floor(m.size/2)]}]))};
}
