// tools/release/withbrowser.sh node tools/bench/garage-cards.mjs BUILD OUTPUT [--check | --art]
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { VEHICLES, defaultLivery } from '../../src/garage/garage.js';
import { startServer } from '../build/serve.mjs';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const out = resolve(process.argv[3]);
mkdirSync(out,{recursive:true});
const browser = await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port} = await startServer(resolve(process.argv[2]),'');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e=>{errors.push(e.message);console.error(e.message);});
  const touch = process.argv.includes('--touch');
  await page.setViewport({width:810,height:540,deviceScaleFactor:1,isMobile:touch,hasTouch:touch});
  const room=process.argv.includes('--room');
  const light=process.argv.includes('--night')?'gnight':'gday';
  await page.goto('http://127.0.0.1:'+port+'/?garagecards&ui=garage&'+light+'&gfix&gstep=1&help=0&time=13&cloud=off&p2p=off');
  await page.waitForFunction(()=>window.__garageCards?.api.room,{timeout:25000});
  await new Promise(r=>setTimeout(r,2500));
  if (process.argv.includes('--check')) {
    await page.waitForFunction(() => !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    await page.evaluate(async () => { await document.fonts.ready; });
    for (const [width,height] of (touch ? [[844,390],[390,844],[568,320],[932,430]] : [[844,390],[320,568],[390,844],[768,1024],[1440,900]])) {
      await page.setViewport({width,height,deviceScaleFactor:1,isMobile:touch,hasTouch:touch});
      await new Promise(r=>setTimeout(r,650));
      // Phones intentionally gate all screens behind the rotation prompt.
      if (touch && height > width) {
        assert.ok(await page.evaluate(()=>document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('.rot') != null));
        continue;
      }
      const visible = await page.evaluate(async ()=>{
        const names = [];
        for (const img of document.querySelectorAll('img[src*="ui/menu/v-"]')) {
          await img.decode();
          if (img.naturalWidth !== 270 || img.naturalHeight !== 180) throw Error(img.src);
          const button = img.closest('button'), rect = button.getBoundingClientRect();
          if (rect.left < -1 || rect.right > innerWidth+1 || rect.top < 0 || rect.bottom > innerHeight+1 ||
              !button.contains(document.elementFromPoint(rect.x + rect.width/2, rect.y + rect.height/2)))
            throw Error('Unreachable card '+img.src+' '+JSON.stringify(rect));
          names.push(img.src.split('/').pop());
        }
        return [...new Set(names)].sort();
      });
      await page.screenshot({path:join(out,'garage-'+width+'.jpg'),quality:94});
      if (height > width) {
        for (const id of ['autobus','calessino']) {
          await page.focus('[data-gx="base:'+id+'"]');
          await new Promise(r=>setTimeout(r,700));
          assert.ok(await page.$('[data-gx="base:'+id+'"][aria-pressed="true"]'));
          if (id === 'autobus') await page.screenshot({path:join(out,'bus-'+width+'.jpg'),quality:94});
        }
      }
      console.log(width,visible);
      assert.deepEqual(visible,VEHICLES.map(v=>'v-'+v.id+'.jpg').sort());
    }
  } else if (room || process.argv.includes('--art')) {
    for (const [id,type,width,height,angle,zoom] of room ? [
      [light,'calessino',810,540,.76,.98],
      [light+'-scooter','motorino',810,540,.6,.89],
    ] : [
      ['garage','calessino',450,282,.4,1.56],
      ['gar','tascia',372,320,.79,1.03],
      ['gar-alt','calessino',372,320,.7,1.05],
      ['garage-alt','calessino',450,282,.68,1.34],
    ]) {
      const url = await page.evaluate(async ({type,livery,width,height,angle,zoom})=>{
        const {api:g,renderer:r} = window.__garageCards;
        g.setPanel(()=>0);
        g.setLook({type,livery,parts:{}});
        await new Promise(res=>setTimeout(res,450));
        for(let i=0;i<80;i++) g.frame(1/60,1);
        const cam = g.camera.clone();
        cam.clearViewOffset();
        cam.aspect = width/height;
        cam.zoom = zoom;
        cam.updateProjectionMatrix();
        g.room.turntable.rotation.y = g.room.cam.az - angle;
        r.render(g.scene,cam);
        return {image:r.domElement.toDataURL('image/png'),tris:g.room.tris,texKB:g.room.texKB,calls:r.info.render.calls};
      },{type,livery:defaultLivery(type),width,height,angle,zoom});
      if(room) console.log(id,url.tris,url.texKB,url.calls);
      await require('sharp')(Buffer.from(url.image.split(',')[1],'base64')).resize(width,height,{fit:'fill'})
        .jpeg({quality:room?96:82,mozjpeg:true}).toFile(join(out,id+'.jpg'));
    }
  } else for (const {id} of VEHICLES) {
    const url = await page.evaluate(async ({type,livery})=>{
      const { api: g, renderer: r } = window.__garageCards;
      g.setPanel(()=>0);
      g.setLook({type,livery,parts:{}});
      await new Promise(res=>setTimeout(res,300));
      for(let i=0;i<80;i++) g.frame(1/60,1);
      const cam = g.camera.clone();
      cam.clearViewOffset();
      cam.aspect = 1.5;
      const long = type === 'camion' || type === 'autobus';
      cam.zoom = long ? 1.08 : 1.16;
      cam.updateProjectionMatrix();
      g.room.turntable.rotation.y = g.room.cam.az - (long ? .62 : .76);
      r.render(g.scene,cam);
      const c = document.createElement('canvas');
      c.width=270;c.height=180;
      const ctx=c.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(r.domElement,0,0,270,180);
      return c.toDataURL('image/png');
    },{type:id,livery:defaultLivery(id)});
    const buffer = Buffer.from(url.split(',')[1],'base64');
    const info = await require('sharp')(buffer).jpeg({ quality: 87, mozjpeg: true }).toFile(join(out,'v-'+id+'.jpg'));
    assert.equal(info.width,270);
    assert.equal(info.height,180);
    console.log(id);
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();server.close();}
