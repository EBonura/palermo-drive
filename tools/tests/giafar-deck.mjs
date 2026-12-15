// tools/release/withbrowser.sh node tools/tests/giafar-deck.mjs dist [/tmp/capture-prefix]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({
  executablePath: process.env.PD_CHROME, headless: true,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu']
});
const srv = await startServer(process.argv[2]);
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewport({ width: 1040, height: 520, hasTouch: true, isMobile: true });
  await page.evaluateOnNewDocument(() => {
    let seed = 4731;
    Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    window.__treeAudit = [];
  });
  await page.goto(`http://127.0.0.1:${srv.port}/?time=13&weather=clear&clean&help=0&play&debug&cloud=off&p2p=off&at=2418,2253,1`);
  await page.waitForFunction(() => window.__props?.jobs.get(204204)?.phase === 3 &&
    !document.querySelector('#loading:not(.gone)'), {timeout:60000});
  const bridge = JSON.parse(readFileSync('world/tiles/4_4.json')).structs.find(r=>r.id==='b41711975');
  const result = await page.evaluate(save=>{
    const {scene,camera,renderer}=game;
    const frames=[];
    const stands=[];
    scene.traverse(o=>{if(o.name==='treefar')stands.push(o)});
    const y=game.groundY(2486,2148);
    for (const far of [false,true]) {
      if (far) for(const group of stands) {
        group.visible=true;
        group.userData.fade.value=1;
      }
      for(let i=0;i<9;i++) {
        camera.position.set(2372+6*i,y+16,2323-9.25*i);
        camera.lookAt(2460,y+4,2188);
        camera.updateMatrixWorld(true);
        renderer.render(scene,camera);
        if (save && i%4===0) frames.push(renderer.domElement.toDataURL('image/jpeg',.94));
      }
    }
    return {frames,roots:__treeAudit.filter(a=>a[0]===204204),groups:stands.length};
  },!!process.argv[3]);
  result.frames.forEach((f,i)=>writeFileSync(process.argv[3]+i+'.jpg',Buffer.from(f.split(',')[1],'base64')));
  const [x0,z0,x1,z1]=bridge.p,dx=x1-x0,dz=z1-z0;
  assert.ok(result.groups>0);
  assert.deepEqual(errors,[]);
  for (const far of [false,true]) {
    const trees=result.roots.filter(a=>a[1].startsWith('far_')===far);
    const hits=trees.filter(([, ,x,z])=>{
      const t=Math.max(0,Math.min(1,((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz)));
      return Math.hypot(x-x0-t*dx,z-z0-t*dz)<bridge.w/2;
    });
    console.log({far,trees:trees.length,hits:hits.length});
    assert.ok(trees.length>0);
    assert.equal(hits.length,0);
  }
} finally { await browser.close(); srv.server.close(); }
