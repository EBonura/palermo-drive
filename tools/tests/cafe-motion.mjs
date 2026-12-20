// Run via tools/release/withbrowser.sh node tools/tests/cafe-motion.mjs.
// Exercise the actual prop grid, instance transforms and contacts on flat ground.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const req=createRequire(resolve('tools/build/package.json'));
const bundle=req('esbuild').buildSync({
  stdin:{contents:readFileSync('src/props/props.js','utf8')+
    '\nexport {makePhysics,SPECS,placeSeats,THREE};',resolveDir:resolve('src/props')},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[resolve('tools/build/node_modules')],bundle:true,globalName:'props',write:false
});
const browser=await req('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--disable-gpu']});
try{
  const page=await browser.newPage();
  page.on('pageerror', e=>console.error(e.message));
  await page.setRequestInterception(true);
  page.on('request',r=>r.respond({contentType:'text/html',body:'<html></html>'}));
  await page.goto('http://localhost/');
  await page.evaluate(()=>{window.PALERMO_DATA={bounds:[-1000,-1000,1000,1000],heights:{}};window.PALERMO_PROPS={}});
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  console.log(await page.evaluate(()=>{
    const {makePhysics,SPECS,placeSeats,THREE:T}=props;
    const check=(ok,msg)=>{if (!ok) throw Error(msg)};
    const dt=1/120, physics=makePhysics({scene:new T.Scene(),gy:()=>0,inB:x=>x>11});
    const slots=[], sends=[];
    physics.cafe.registerStreetImpact((...a)=>sends.push(a));
    function put(model,x,y,z,rot,s) {
      const sp=SPECS[model], m=props.prepareProp(model);
      const im=new T.InstancedMesh(m.geo,m.finish,1);
      im.computeBoundingSphere();
      const c={model,x0:x,y0:y,z0:z,rot0:rot,x,y,z,rot,s,sp,circ:sp.c,i:0,key:0,st:0};
      physics.add([c],{[model+'|0']:im});
      slots.push(c);
      if (sp.table) placeSeats(put,model,x,y,z,rot,s);
      return c;
    }
    const table=put('cafe_table',2,0,0,0,1);
    const stool=put('cafe_chair',7.82,0,4,0,1);
    const tableB=put('cafe_table_b',0,0,-5,Math.PI/2,1);
    check(slots.length===8,'independent slots for both café layouts');
    const p={x:7.4,z:4,footY:0,vx:4,vz:0};
    check(physics.collideFoot(p,.28,true) && p.x===7.4,'spawn probe');
    check(!physics.collideFoot(p,.28,false,null,.95),'jump clearance');
    check(physics.cafe.avoidCafe(p) && p.x<7.4,'passive walker');
    physics.stepLoose(dt);
    check(!sends.length && stool.x===7.82,'no probe, jump or pedestrian impulse');
    p.x=7.4;
    check(physics.collideFoot(p) && p.x<7.4,'foot collision');
    const settle=()=>{for(let i=0;i<280;i++)physics.stepLoose(dt);physics.flush({x:0,z:0});};
    settle();
    const dist=stool.x-stool.x0, old=sends.length;
    check(dist>.3 && dist<1.2,'chair coasts then comes to rest');
    check([...physics.grid.values()].flat().filter(c=>c===stool).length===1,'single registration across cell edge');
    check(stool.im.instanceMatrix.array[12]===Math.fround(stool.x),'instance follows collision');
    check(old>0 && old<8 && Math.abs(sends.at(-1)[2]-dist)<.0625,'reports final pose');
    settle();
    check(sends.length===old,'asleep');
    check(!physics.cafe.applyStreetImpact(7.81,4,1,0,'cafe_table'),'reject mismatched slot');
    check(!physics.cafe.applyStreetImpact(7.81,4,6,0,'cafe_chair'),'wall');
    check(physics.cafe.applyStreetImpact(7.8125,4,1,0,'cafe_chair'),'remote');
    settle();
    check(stool.x===8.82 && sends.length===old,'absolute replay without echo');
    const player={x:.98,z:0,vx:4,vz:0,footY:0};
    physics.collideFoot(player);
    settle();
    check(table.x>table.x0 && table.x<slots[2].x-.53,'chain reaction');
    const vehicle={x:0,z:-6.8,th:0,vx:0,vz:16};
    physics.collidePlayer(vehicle);
    physics.stepLoose(dt);
    check(slots[6].y>0 || slots[7].y>0,'car impact lifts seat');
    settle();
    check(slots[6].y===0 && slots[7].y===0 && tableB.y===0,'landed');
    physics.remove(slots);
    settle();
    check(!physics.grid.size,'no stale grid entries');
    return {chairsAndTables:slots.length,footCoast:dist,impactReports:sends.length};
  }));
} finally {await browser.close()}
