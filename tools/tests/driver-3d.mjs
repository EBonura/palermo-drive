// Run with tools/release/withbrowser.sh node tools/tests/driver-3d.mjs dist [screenshot folder]
// Optional PD_TEST_VEHICLE selects one Lapa. No account, P2P or cloud traffic.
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
  for(const type of process.env.PD_TEST_VEHICLE ? [process.env.PD_TEST_VEHICLE] : ['calessino','cassone','lapa50']){
    const page=await browser.newPage(), errors=[];
    await page.setViewport({width:896,height:414,isMobile:true,hasTouch:true,deviceScaleFactor:1.5});
    const shot=async name=>{if(out)await page.screenshot({path:resolve(out,type+'-'+name+'.jpg'),quality:92});};
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(/WebGL: INVALID|shader error|using sprites/i.test(m.text()))errors.push(m.text().slice(0,220));});
    const query='?play&debug&help=0&weather=clear&time=13&cloud=off&p2p=off&at=-1267.1,-2500,0.47258&veh='+type;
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
      await shot('drive');
      // RB travels through the real gamepad polling loop. Hold beyond
      // the 100 ms empty-pad poll before testing a second edge.
      if(type==='calessino'){
        await page.evaluate(()=>{
          window.gp={buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0],mapping:'standard',index:0,id:'Xbox',connected:true};
          navigator.getGamepads=()=>[gp];
          gp.buttons[5].pressed=true;
        });
        await gait('exit');
        await page.evaluate(()=>{gp.buttons[5].pressed=false;});
        await gait('Idle');
        await page.evaluate(()=>{gp.buttons[5].pressed=true;});
        await gait('enter');
        await page.evaluate(()=>{navigator.getGamepads=()=>[];});
        await gait('drive');
      }
      // Exit by touch, board with the keyboard, then test the opposite door.
      const exit='.pd-act[aria-label^="Scinni"],.pd-act[aria-label^="Get out"]';
      await page.waitForSelector(exit,{visible:true,timeout:4000});
      await page.tap(exit);
      await gait('exit',.41);
      const first=await state();
      assert.ok(Math.max(first.door,first.otherDoor)>.7);
      await shot('exit');
      await gait('Idle');
      await shot('idle');
      await page.keyboard.press('q');
      await gait('enter',.45);
      assert.equal((await state()).side,first.side);
      await shot('enter');
      await gait('drive');
      await page.keyboard.press('e');
      await gait('Idle');
      await page.evaluate(()=>{
        const {car,pedestrianState:{current:v}}=game;
        car.x=2*v.x-car.x;
        car.z=2*v.z-car.z;
      });
      await page.waitForFunction(()=>[...document.querySelectorAll('.pd-act')].some(b=>/Acchiana|Get into/.test(b.getAttribute('aria-label'))&&!b.hidden));
      await page.tap('.pd-act[aria-label^="Acchiana"],.pd-act[aria-label^="Get into"]');
      await gait('enter',.4);
      assert.equal((await state()).side,-first.side);
      await shot('opposite');
      await gait('drive');
      await page.keyboard.down('w');
      await page.waitForFunction(()=>game.car.vf>6,{timeout:4800});
      await page.keyboard.press('e');
      await page.keyboard.up('w');
      await gait('bail',.47);
      await shot('bail');
      await gait('Idle');
      assert.equal((await state()).door,0);
      await page.keyboard.down('w');
      await gait('Walk');
      await shot('walk');
      await page.keyboard.down('Shift');
      await gait('Sprint');
      await shot('run');
      await page.keyboard.press('Space');
      await gait('Jump');
      await shot('jump');
      await page.keyboard.up('Shift');
      await page.keyboard.up('w');
      await gait('Idle');
      assert.equal(await page.evaluate(()=>game.scene.getObjectByName('player-on-foot').visible),false);
      await page.keyboard.press('r');
      await gait('drive');
      assert.deepEqual(errors,[]);
      console.log('PASS', type, start.triangles, 'triangles, both doors, bail, walk, sprint, jump, recall');
    }catch(e){
      console.error(type, await state(),errors);
      await shot('failure'); throw e;
    }finally{await page.close();}
  }
}finally{await browser.close(); await server?.server.close();}
