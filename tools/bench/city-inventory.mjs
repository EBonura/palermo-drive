// Run from the repository root, as for the landmark browser tests.
// node tools/bench/city-inventory.mjs /tmp/pd-city20/inventory.json
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {CHROME} from '../build/browser.mjs';

const req=createRequire(new URL('../build/package.json',import.meta.url));
const main=readFileSync('src/main.js','utf8');
const start=main.indexOf('const SPOTS = ['),end=main.indexOf('// ---------- renderer',start);
assert(start>0 && end>start && !main.slice(end).includes('SPOTS.push('),'Locate map pin declarations');
const frontTable=readFileSync('src/landmarks/lmc-schools.js','utf8').match(/const fronts = \{[\s\S]*?\n\};/);
assert(frontTable,'Locate school front overrides');
const club=readFileSync('src/jobs/job-zsazsa.js','utf8').match(/const CLUB = \{[^}]+\};/);
assert(club,'Locate the club pin');
// The other grill anchors move to the kerb at run time. Preserve explicit
// plaza overrides, which are available even without a loaded street graph.
const vendorPlacement=readFileSync('src/events/missions.js','utf8');
const overrides=[...vendorPlacement.matchAll(/if \(o.id === '([^']+)'\) return buildVendorAt\(o, pl, ([-.\d]+), ([-.\d]+),/g)]
  .map(([,id,x,z])=>[id,[Number(x),Number(z)]]);
const {outputFiles}=req('esbuild').buildSync({
  stdin:{contents:`
    import {POI_SPOTS} from './src/streetlife/pub-places.js';
    ${main.slice(start,end)}
    ${frontTable[0]}
    ${club[0]}
    export {SPOTS,fronts,CLUB};
    export {CIVIC_FRONTS} from './src/buildings/civic-fronts.js';
    export {PARISH_FRONTS} from './src/buildings/parish-fronts.js';
    export {civicRoofs} from './src/buildings/civic-roofs.js';
    export {SUCA_TAGS,SUCA_TOTAL} from './src/progress/suca-tags.js';
    export {salePoints} from './src/spisa/shops.js';
    export {TAPES} from './src/progress/tapes-data.js';
    export {MEMORIALS} from './src/landmarks/albero-falcone.js';
    export {SANTUZZA,CARRO} from './src/events/friend-places.js';
    export {CENTRO_LANDMARKS} from './src/landmarks/landmarks.js';
    export {CITY_LANDMARKS} from './src/landmarks/landmarks-city.js';
    export {STATIONS} from './src/landmarks/station-data.js';
    export {LAT0,LON0,KX,KZ,proj} from './src/core/core.js';
  `,resolveDir:process.cwd()},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[resolve('tools/build/node_modules')],bundle:true,write:false,globalName:'catalogue'
});
const browser=await req('puppeteer-core').launch({executablePath:CHROME,headless:true});
try{
  const p=await browser.newPage();
  p.on('pageerror',e=>{throw e});
  await p.addScriptTag({path:resolve('palermo-data.js')});
  await p.addScriptTag({content:outputFiles[0].text});
  const result=await p.evaluate(overrides=>{
    const {CENTRO_LANDMARKS,CITY_LANDMARKS,STATIONS,SPOTS,proj,LAT0,LON0,KX,KZ}=catalogue;
    const models=[...CENTRO_LANDMARKS,...CITY_LANDMARKS];
    const {fronts,salePoints,MEMORIALS,TAPES,SANTUZZA,CARRO}=catalogue;
    const items=[];
    function item(id,name,type,x,z,source,index,more={}) {
      const row={id,name,type,x,z,lat:LAT0-z/KZ,lon:LON0+x/KX,source,index,radius:null,
        walls:0,model:null,pin:false,sourceIds:[],gaps:[],...more};
      items.push(row);
      return row;
    }
    const stationFor=new Map();
    for(const [i,s] of STATIONS.entries()){
      const base=s.name.replace(/^Palermo /,'');
      const names=['Stazione '+base,'Stazione di '+s.name,'Banchine · '+s.name];
      const match=models.find(m=>names.includes(m.name)&&Math.hypot(m.x-s.x,m.z-s.z)<130);
      if(match) stationFor.set(match,i);
      else item('station:'+i,s.name,'station',s.x,s.z,'STATIONS',i,{gaps:['station-model-unmatched']});
    }
    for(const [i,m] of models.entries()){
      const {school:o,x,z,name,skipIds=[]}=m;
      const central=i<CENTRO_LANDMARKS.length;
      const source=central?'CENTRO_LANDMARKS':'CITY_LANDMARKS', index=central?i:i-CENTRO_LANDMARKS.length;
      const auxiliary=name.includes(' (fences ');
      const category=o ? (o.k==='hosp'?'hospital':'school') : auxiliary?'fence-cleanup'
        : stationFor.has(m)?'station' : name.includes(', riquadro ')?'rail-section'
        : name.startsWith('Distributore ')?'fuel' : name.startsWith('Sports ')?'sports'
        : name.startsWith('murale-')?'mural':'landmark';
      const model=!auxiliary && (m.build || m.buildSteps)?name:null;
      const row=item(source+':'+index,o?.n?.[0]||name,category,x,z,source,index,{
        radius:m.radius,walls:m.walls?.length||0,model,sourceIds:[...new Set([o?.osm,o?.wb,m.photoId,...skipIds].filter(Boolean))],
      });
      if(stationFor.has(m)){
        const n=stationFor.get(m),s=STATIONS[n];
        row.station={index:n,name:s.name,x:s.x,z:s.z,underground:s.underground};
      }
      if(o){
        row.school={id:o.osm,kind:o.k,frontOverride:!!fronts[o.osm],wall:o.wall||null,gate:o.gate||null,road:o.road||null};
        if(category==='school' && !row.school.frontOverride) row.gaps.push('shared-school-style');
        if(!o.wall) row.gaps.push('no-'+category+'-front-wall');
        if(!o.n?.length) row.gaps.push('unnamed-'+category+'-site');
      }
      if(!model&&!auxiliary)row.gaps.push('no-builder');
    }
    for(const [i,[name,lat,lon]] of SPOTS.entries())item('pin:'+i,name,'pin',...proj(lat,lon),'SPOTS',i,{pin:true});
    const grills=new Map(overrides);
    for(const [i,v] of salePoints(proj,grills).entries()){
      const row=item('shop:'+v.id,v.name,'shop',v.x,v.z,'salePoints',i,{pin:true,sourceIds:[v.id]});
      row.kind=v.id.split(':')[0];
      if(v.van) row.vehicle=v.van.model;
      if(row.kind==='grill'&&!grills.has(v.id.slice(6)))row.gaps.push('runtime-grill-placement');
    }
    for(const [i,t] of TAPES.entries())item('tape:'+t.id,t.title,'tape',t.x,t.z,'TAPES',i,{pin:true,sourceIds:[t.id]});
    for(const [i,m] of MEMORIALS.entries())item('memorial:'+i,m.it[0],'memorial',...m.xz,'MEMORIALS',i,{pin:true});
    for(const [i,m] of [SANTUZZA,CARRO,catalogue.CLUB].entries()){
      item('place:'+(m.id||'club'),m.name,'place',...proj(m.lat,m.lon),m.id?'friend-places':'CLUB',i,{pin:true});
    }
    const tags=[];
    for(const [tile,rows] of Object.entries(catalogue.SUCA_TAGS)) {
      for(const [id,x,z,angle,width,word] of rows)tags.push({id,tile,x,z,angle,width,word:word?'800A':'SUCA'});
    }
    if(tags.length!==catalogue.SUCA_TOTAL)throw Error('Wall tag count');
    return {items,LAT0,LON0,KX,KZ,tags,civic:Object.keys(catalogue.CIVIC_FRONTS),
      parish:Object.keys(catalogue.PARISH_FRONTS),roofs:Object.keys(catalogue.civicRoofs)};
  },overrides);
  save(result);
}finally{await browser.close()}

function save({items,LAT0,LON0,KX,KZ,tags,civic,parish,roofs}) {
  const reference=name=>JSON.parse(readFileSync('docs/faithfulness/'+name+'.json'));
  const photos=reference('photo-register'), schools=reference('school-photos');
  const models=items.filter(i=>i.model);
  // Centro builders read these three building IDs directly. The two
  // half-metre anchor ties follow surveyId in landmarks-city.js.
  const centro={'Cattedrale':'w49750033','Santa Caterina':'w49750065','San Cataldo':'w86870896'};
  const ties={'s-89_-1009':'s-89_-1010','s-593_483':'s-594_483'};
  const owners=new Map();
  for(const row of models) {
    if(row.source==='CENTRO_LANDMARKS' && centro[row.name]) row.sourceIds.push(centro[row.name]);
    for(const id of row.sourceIds)if(!owners.has(id)||!row.school)owners.set(id,row);
    const anchor='s'+Math.round(row.x)+'_'+Math.round(row.z);
    owners.set(ties[anchor]||anchor,row);
    if(row.type==='school'){
      const photo=schools[row.school.id];
      row.school.photoStatus=photo?.status||'unlisted';
      if(row.school.photoStatus!=='verified')row.gaps.push('school-photo-'+row.school.photoStatus);
      if(photo?.url)row.school.reference=photo.url;
    }
  }
  // Some of the historic 446 entries are facades on ordinary city buildings.
  // Keep the original tile ID, without inventing a dedicated landmark model.
  const missing=new Map(photos.filter(r=>!owners.has(r.id)).map(r=>[r.id,r]));
  const dir='world/tiles';
  for(const file of readdirSync(dir).sort()){
    if(!missing.size)break;
    if(!file.endsWith('.json')) continue;
    for(const {id,p} of JSON.parse(readFileSync(dir+'/'+file)).buildings||[]){
      const ref=missing.get(id);
      if(!ref)continue;
      const xs=p.filter((_,i)=>!(i%2)),zs=p.filter((_,i)=>i%2);
      const x=(Math.max(...xs)+Math.min(...xs))/2,z=(Math.max(...zs)+Math.min(...zs))/2;
      const radius=Math.max(...xs.map((v,i)=>Math.hypot(v-x,zs[i]-z)));
      const detail=[civic.includes(id)&&'civic',parish.includes(id)&&'parish',roofs.includes(id)&&'roof'].filter(Boolean);
      const row={id:'building:'+id,name:ref.name,type:'building',x,z,lat:LAT0-z/KZ,lon:LON0+x/KX,radius,
        source:dir+'/'+file,index:null,walls:0,model:'tile:'+id,pin:false,sourceIds:[id],detail,gaps:[]};
      items.push(row);owners.set(id,row);missing.delete(id);
    }
  }
  for (const {id,coverage,roofOnly} of photos){
    const row=owners.get(id);
    if(!row)continue;
    (row.photos??=[]).push({id,coverage,roofOnly:!!roofOnly});
    if(coverage!=='facade'&&!row.gaps.includes('photo-'+coverage))row.gaps.push('photo-'+coverage);
  }
  const tally=list=>{
    const counts={};
    for(const key of list) counts[key]=(counts[key]||0)+1;
    return counts;
  };
  const school=items.filter(i=>i.type==='school');
  assert.equal(new Set(items.map(i=>i.id)).size,items.length);
  for(const row of items){
    assert([row.x,row.z,row.lat,row.lon].every(Number.isFinite),'Coordinates for '+row.id);
    assert(Number.isInteger(row.walls)&&row.walls>=0,'Wall count for '+row.id);
  }
  const audit={
    scope:'Static landmark registrations and fixed map markers. Entries may share a location. '+
      'Excludes moving sellers, players and mission-dependent markers. Grill anchors may move to the kerb at runtime.',
    units:'Local metres. Radius follows the game registry or tile bounding box. Walls count dedicated landmark segments only. Zero does not exclude shared building or prop collisions.',
    model:'Builder registration or tile ID, before runtime streaming. Pin means a distinct fixed map entry. Wall tags are separate.',
    evidence:'The two photo registers can refer to the same site. Coverage and verification are taken from those files. '+
      'A shared school style can include a site-specific name board, gate and railings.',
    counts:tally(items.map(i=>i.type)),gaps:tally(items.flatMap(i=>i.gaps)),
    summary:{records:items.length,registered:items.filter(i=>i.source.endsWith('_LANDMARKS')).length,
      fixedPins:items.filter(i=>i.pin).length,wallTags:tags.length,
      photos:{total:photos.length,byCoverage:tally(photos.map(p=>p.coverage)),roofOnly:photos.filter(p=>p.roofOnly).length,
        linked:photos.length-missing.size,unlinked:[...missing.keys()]},
      schools:{total:school.length,styles:school.filter(i=>i.school.frontOverride).length,withFrontWall:school.filter(i=>i.school.wall).length,
        evidence:tally(school.map(i=>i.school.photoStatus)),unlinked:Object.keys(schools).filter(id=>!school.some(i=>i.school.id===id))}},
    items,wallTags:tags,
  };
  const path=resolve(process.argv[2]||'/tmp/pd-city20/inventory.json');
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,JSON.stringify(audit,null,2)+'\n');
  console.log(path,audit.summary,audit.counts,audit.gaps);
}
