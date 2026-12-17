// tools/release/withbrowser.sh node tools/tests/mural-views.mjs <packaged site> b|a
// b = previous build, a = build under test. Then node tools/mural-gallery.mjs.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
import {CHROME} from '../build/browser.mjs';

const [, ,site,side] = process.argv;
assert(site && ['b','a'].includes(side));
const cameras = JSON.parse(fs.readFileSync(new URL('../bench/mural-views.json',import.meta.url)));
const target = 'data/reconstruction/murales';
fs.mkdirSync(target,{recursive:true});
const puppet = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser = await puppet.launch({executablePath:CHROME,args:['--mute-audio','--enable-gpu','--use-angle=metal']});
const server = await startServer(path.resolve(site));
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if (r.url().includes('/textures/mural-') && !r.ok()) errors.push(r.url())});
  await page.setViewport({width:1050,height:800});
  const url = 'http://127.0.0.1:'+server.port+'/?play&debug&clean&help=0&fixres&time=13&weather=clear&p2p=off&cloud=off&at=916,71,0.8';
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  for (const view of cameras.reverse()) {
    const id = view[0];
    await page.evaluate(([,x,z,tx,tz,h,pitch,fov])=>{
      const g=window.game, yaw=Math.atan2(tx-x,tz-z);
      window.ready=false;
      window.forceCam=g.filmCam=cam=>{
        const y=g.groundY(x,z)+h;
        cam.position.set(x,y,z);
        cam.lookAt(x+50*Math.sin(yaw),y+50*Math.tan(pitch),z+50*Math.cos(yaw));
        cam.fov=360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)/cam.aspect);
        cam.updateProjectionMatrix();
      };
      g.world.teleport(x,z,()=>{g.placeAt(x,z,yaw);window.ready=true});
    },view);
    await page.waitForFunction(()=>window.ready && game.world.visiblePending()===0,{timeout:45000});
    if(side==='a' && id!=='aerial') {
      await page.waitForFunction(id=>{
        let loaded=false;
        game.scene.traverseVisible(m=>{
          if(m.name.includes(':murale-'+id) && m.material?.map?.image?.width>1) loaded=true;
        });
        return loaded;
      },{timeout:20000},id);
    }
    await new Promise(r=>setTimeout(r,1800));
    if(side==='a' && id==='aerial') {
      const roof=await page.evaluate(()=>[493,499,501,507,515,521].map(x=>game.world.roofAt(x,645)));
      console.log('Ticket hall roof across tile seam',roof);
      assert(roof.every(Number.isFinite));
    }
    const jpeg=await page.evaluate(()=>{
      window.forceCam(game.camera);
      game.renderer.render(game.scene,game.camera);
      return game.renderer.domElement.toDataURL('image/jpeg',.92).split(',')[1];
    });
    fs.writeFileSync(path.join(target,id+side+'.jpg'),Buffer.from(jpeg,'base64'));
    console.log(id,side);
    assert.deepEqual(errors,[]);
  }
} finally {await browser.close();server.server.close()}
