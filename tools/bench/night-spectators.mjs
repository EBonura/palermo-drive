// tools/release/withbrowser.sh node tools/bench/night-spectators.mjs dist-stg
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(process.argv[2], '');
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.text().includes('[races] stage')) errors.push(m.text());});
  await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await page.goto(`http://127.0.0.1:${port}/?play&clean&debug&nojoin&cloud=off&p2p=off&time=22&weather=clear&at=-815,1000,-1`);
  await page.waitForFunction(()=>window.__missions?.races?.slots().length && !document.querySelector('#loading:not(.gone)'),{timeout:90000});
  await new Promise(r=>setTimeout(r,2600));
  if(errors.length) throw Error(errors.join('\n'));
  const old=process.argv.includes('--baseline');
  if(process.argv[3]?.endsWith('.png'))await page.screenshot({path:process.argv[3]});
  console.log(await page.evaluate(old=>{
    const {races,X}=window.__missions;
    const {stage}=races;
    if(stage?.def.id!=='corse')throw Error('Night event absent');
    if(old) {
      const {bodies,heads,n}=stage.crowd;
      const triangles=m=>(m.geometry.index||m.geometry.attributes.position).count/3*m.count;
      return {n,triangles:triangles(bodies)+triangles(heads)};
    }
    const check=(ok,w)=>{if(!ok)throw Error(w);};
    const points=X.scene.getObjectByName('crowd_scripted').geometry;
    const people=stage.crowd, variants=new Set(people.map(p=>p.v));
    check(people.length===46&&variants.size>=6,'lost fan variety '+variants.size);
    let drawn=0;
    for(const p of people) {
      const a=points.attributes.iPos;
      for(let i=0;i<points.instanceCount;i++) if(Math.abs(a.getX(i)-p.x)<.001&&Math.abs(a.getZ(i)-p.z)<.001){
        check(Math.abs(a.getY(i)-p.y)<.25,'bad jump height');
        drawn++;break;
      }
    }
    check(drawn===33,'start group '+drawn);
    function parked(anchors){
      let count=0;
      window.__props.phys.debugFootNear(X.car.x,X.car.z,80,(kind,x,z,th,l,w)=>{
        if(kind!=='box')return;
        for(const p of people){
          const dx=(anchors?p.anchorX:p.x)-x,dz=(anchors?p.anchorZ:p.z)-z;
          const along=dx*Math.sin(th)+dz*Math.cos(th),across=dx*Math.cos(th)-dz*Math.sin(th);
          if(Math.abs(along)<l/2 && Math.abs(across)<w/2) count++;
        }
      });
      return count;
    }
    const before=parked(true), after=parked(false),fitted=people.filter(p=>p.fitted).length;
    check(!after && fitted===33,'start fit '+JSON.stringify({before,after,fitted}));
    for(let i=0;i<2;i++){
      races.stop();
      check(!races.staged(),'stage did not stop');
      races.update(1/60,true);
      check(races.stage.crowd.length===46,'replay failed');
    }
    return {drawn,before,after,fitted,variants:variants.size,capacity:points.attributes.iPos.count};
  },old));
  if(!old) {
    // Bring the same group to the finish without racing the test driver.
    // The normal race would end when we jump this far from the start.
    await page.evaluate(async()=>{
      const {races,X}=window.__missions;
      window.testFans=races.stage.crowd;
      races.stop();
      const x=-1860,z=2347;
      await new Promise(done=>X.world.teleport(x,z,done));
      X.vehicle.teleport(x,z,-.72);
      races.stop();
      X.pedestrians.raceFans(window.testFans);
    });
    await new Promise(r=>setTimeout(r,3000));
    const count=()=>page.evaluate(()=>{
      const points=window.__missions.X.scene.getObjectByName('crowd_scripted').geometry;
      const pos=points.attributes.iPos;
      let drawn=0;
      for(const p of window.testFans) for(let i=0;i<points.instanceCount;i++){
        if(Math.abs(pos.getX(i)-p.x)<.001&&Math.abs(pos.getZ(i)-p.z)<.001){drawn++;break;}
      }
      return drawn;
    });
    const finish=await count();
    if(finish!==13)throw Error('Finish count '+finish);
    if(process.argv[3]?.endsWith('.png'))await page.screenshot({path:process.argv[3].replace('.png','-finish.png')});
    await page.evaluate(()=>window.__missions.X.pedestrians.raceFans(null));
    await new Promise(r=>setTimeout(r,250));
    if(await count())throw Error('Fans remained after removing the group');
    console.log('Finish group and cleanup passed');
  }
  if(errors.length) throw Error(errors.join('\n'));
}finally{server.close();await browser.close()}
