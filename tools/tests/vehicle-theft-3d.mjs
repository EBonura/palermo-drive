// Run with tools/release/withbrowser.sh node tools/tests/vehicle-theft-3d.mjs dist [screenshot folder]
// Exercise the actual parked-car prompt and transfer after leaving a Lapa on Via Libertà.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const target=process.argv[2] || 'dist', out=process.argv[3];
if (out) mkdirSync(out,{recursive:true});
const local=!target.startsWith('https://');
const server=local ? await startServer(resolve(target),'') : null;
const base=local ? 'http://127.0.0.1:'+server.port : target;
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
try {
  const type = process.env.PD_TEST_VEHICLE || 'calessino';
  const page=await browser.newPage(), errors=[];
  await page.setViewport({width:896,height:414,isMobile:true,hasTouch:true,deviceScaleFactor:1.5});
  const shot=async name=>{if(out)await page.screenshot({path:resolve(out,type+'-'+name+'.jpg'),quality:92});};
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/WebGL: INVALID|shader error|using sprites/i.test(m.text()))errors.push(m.text().slice(0,220));});
  const query='?play&debug&help=0&weather=clear&time=13&cloud=off&p2p=off&at=-1267.1,-2500,0.47258&parts=swim:galleggianti,fly:ali&veh='+type;
  await page.goto(base+'/'+query,{waitUntil:'domcontentloaded'});
  const state=()=>page.evaluate(()=>game.driver3d?.());
  const gait=(name,min=0)=>page.waitForFunction((name,min)=>{
    const d=game.driver3d();
    return d.action===name && (!min || d.phase>=min);
  },{timeout:5000},name,min);
  try {
    await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)'),{timeout:75000});
    await gait('drive');
    const start=await state();
    assert.ok(start.visible && start.triangles>0 && start.triangles<=512);
    assert.equal(await page.evaluate(()=>game.vehicle.look().type),type);
    assert.ok(await page.evaluate(()=>game.car.wings && game.car.floats));
    await shot('drive');
    await page.keyboard.press('e');
    await gait('Idle');
    const targets=await page.evaluate(()=>{
      const {car,scene}=game,positions=[];
      scene.traverse(m=>{
        if(!/^prop_(panda|punto|van|smart|ape|apetaxi)$/.test(m.name))return;
        const arr=m.instanceMatrix.array;
        for(let i=0;i<m.count*16;i+=16) {
          const x=arr[i+12],z=arr[i+14],dist=Math.hypot(x-car.x,z-car.z);
          if(dist<5||dist>90)continue;
          for(const d of [1.47,-1.47]) positions.push({name:m.name,x:x+arr[i]*d,z:z+arr[i+2]*d,dist});
        }
      });
      return positions.sort((a,b)=>a.dist-b.dist);
    });

    let found;
    for(const p of targets.slice(0,50)) {
      await page.evaluate(({x,z})=>{Object.assign(game.car,{x,z,vx:0,vz:0,vf:0});},p);
      await new Promise(r=>setTimeout(r,250));
      found=await page.evaluate(()=>game.pedestrianState.target==='parked' && game.pedestrianState.targetInfo);
      if(found)break;
    }
    assert.ok(found);

    await shot('before');
    await page.keyboard.press('e');
    await gait('enter',.12);
    const cabin=await page.evaluate(()=>{
      const {vehicle,camera}=game, root=vehicle.riderBody;
      const geo=root.parts?.[0]?.high||root.children[0].geometry;
      const hinge=root.getObjectByName('Boarding door');
      const side=game.driver3d().side;
      game.filmCam=()=>{
        const {x,y,z}=root.position, a=root.rotation.y, dx=Math.cos(a)*side, dz=-Math.sin(a)*side;
        camera.position.set(x+dx*3.35+dz*1.1,y+1.78,z+dz*3.35-dx*1.1);
        camera.lookAt(x+dx*.48,y+.91,z+dz*.48);
      };
      const surf=geo.attributes.surf;
      let panes=0;
      for(let i=0;i<surf.count;i++)if(surf.getX(i)===12)panes++;
      return {panels:hinge?.children.length,panes};
    });
    assert.ok(cabin.panels && cabin.panes,'open doorway and inset glass');
    await gait('enter',.315);
    assert.ok((await state()).visible);
    await shot('transfer');
    await gait('seated');
    const info=await page.evaluate(()=>game.vehicle.streetInfo());
    assert.ok(await page.evaluate(()=>!game.car.wings && !game.car.floats && !document.documentElement.classList.contains('pd-wings')));
    assert.equal(info.model,found.model);
    assert.equal(info.color,found.color);
    assert.ok((await state()).visible);
    assert.ok(await page.evaluate(()=>!game.vehicle.riderBody.getObjectByName('Boarding door')));
    console.log('Borrowed parked vehicle',info,cabin);
    await shot('after');
    // A map jump should never restore the owned vehicle or its upgrades.
    await page.evaluate(()=>{game.filmCam=null;});
    await page.keyboard.press('1');
    await page.waitForFunction(()=>Math.hypot(game.car.x-17,game.car.z)<100 &&
      !document.querySelector('.pd-tr.on')&&!document.documentElement.classList.contains('pd-paused'),{timeout:30000});
    await new Promise(resolve=>setTimeout(resolve,1200));
    const arrived=await page.evaluate(()=>game.vehicle.streetInfo());
    assert.equal(arrived?.model,info.model);
    assert.equal(arrived?.color,info.color);
    assert.ok(await page.evaluate(()=>!game.car.wings && !game.car.floats && !game.car.onFoot));
    assert.ok((await state()).visible);
    console.log('After fast travel',arrived);
    await shot('travel');
    await page.keyboard.press('e');
    await gait('exit',.35);
    await shot('leaving');
    await gait('Idle');
    assert.ok(await page.evaluate(()=>game.pedestrianState.onFoot && game.pedestrianState.abandoned.length>0));
    assert.deepEqual(errors,[]);
  }finally{await page.close();}
} finally {await browser.close();server?.server.close();}
