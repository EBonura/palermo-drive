import {withCampusFront} from '../landmarks/school-front-anchors.js';
// Open the mapped school gates and the two fenced Manci approaches at
// the jambs rather than dropping the entire perimeter of a property.
import { SCHOOLS } from '../landmarks/schools-data.js';
import { ADDITIONS } from '../landmarks/school-additions.js';

export const gateWidth = o => o.k === 'uni' || o.k === 'hosp' ? 6 : 4.4;
const gates = new Map();
for (const site of [...SCHOOLS, ...ADDITIONS].map(withCampusFront)) {
  if (!site.gr || !site.gate || !site.road) continue;
  const [x,z] = site.gate, radius = gateWidth(site) / 2;
  register(x,z,radius);
}
// Bixio has a second fence along the footway. San Francesco has a
// retaining wall just inside its courtyard. Keep both walks open.
register(3526.5,3942.3,2.5);
register(-2823.31,-3189.21,4.7);
// Pavement walls between the street and the entrance at Crispi and Drago.
// Both the rendered fence and its collision use these same cuts.
register(434.83,-602.40,3.2);
register(-2584.92,1170.53,3.2);

function register(x,z,radius) {
  for (let i = Math.floor((x-radius)/500); i <= Math.floor((x+radius)/500); i++)
    for (let j = Math.floor((z-radius)/500); j <= Math.floor((z+radius)/500); j++) {
      const key = i + '_' + j;
      if (!gates.has(key)) gates.set(key, []);
      gates.get(key).push({x,z,radius});
    }
}

function trim(p, {x,z,radius}) {
  let parts, run;
  for (let i = 0; i+3 < p.length; i+=2) {
    const ax=p[i], az=p[i+1], bx=p[i+2], bz=p[i+3];
    const dx=bx-ax, dz=bz-az, len2=dx*dx+dz*dz;
    if (!len2) continue;
    const t=((x-ax)*dx+(z-az)*dz)/len2;
    const q=Math.min(1,Math.max(0,t));
    if ((ax+dx*q-x)**2+(az+dz*q-z)**2 >= radius*radius) {
      if (parts) (run ??= [ax,az]).push(bx,bz);
      continue;
    }
    const delta=Math.sqrt(Math.max(0,radius*radius-(ax+dx*t-x)**2-(az+dz*t-z)**2)/len2);
    if (!parts) { parts=[]; run=p.slice(0,i+2); }
    if (t-delta>0) (run ??= [ax,az]).push(ax+dx*(t-delta),az+dz*(t-delta));
    if (run?.length>=4) parts.push(run);
    run=t+delta<1 ? [ax+dx*(t+delta),az+dz*(t+delta),bx,bz] : null;
  }
  if (parts && run?.length>=4) parts.push(run);
  return parts;
}

export function openGates(list, key) {
  const local=gates.get(typeof key==='number' ? (Math.floor(key/1000)-200)+'_'+(key%1000-200) : key);
  if (!local || !list?.length) return list;
  for (const gate of local) {
    let result;
    for (let i=0; i<list.length; i++) {
      const r=list[i];
      const parts=(r.k==='w' || r.k==='f' || r.k==='h' || r.k==='d') && trim(r.p,gate);
      if (parts) {
        result ??= list.slice(0,i);
        for (const p of parts) result.push({...r,p});
      } else result?.push(r);
    }
    list=result || list;
  }
  return list;
}
