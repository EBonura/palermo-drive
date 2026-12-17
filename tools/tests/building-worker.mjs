// tools/release/withbrowser.sh node tools/tests/building-worker.mjs [site directory] [x,z,heading]
// The lean renderer normally reorders triangle runs after upload. Disable
// just that engine here so the original index buffers can be compared verbatim.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const at = process.argv[3] || '-1661,-3267,0.4715';
const [x,z] = at.split(',').map(Number);
const key = (Math.floor(x/500)+200)*1000+Math.floor(z/500)+200;
const browser = await puppeteer.launch({
  executablePath: process.env.PD_CHROME, args: ['--mute-audio','--use-angle=metal','--enable-gpu'],
});
const {server,port} = await startServer(resolve(process.argv[2] || '.'),'');
async function run(mode) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(failTransfer => {
    const stats = window.planStats = {sent:0, received:0, failed:0};
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (msg, ...args) {
      if (msg?.name === 'buildingPlan') {
        stats.sent++;
        if (failTransfer) throw new DOMException('Forced transfer failure', 'DataCloneError');
        const reply = event => {
          if (event.data.id !== msg.id) return;
          this.removeEventListener('message', reply);
          if (event.data.error) stats.failed++;
          else stats.received++;
        };
        this.addEventListener('message', reply);
      }
      return post.call(this,msg,...args);
    };
  }, mode==='failure');
  const url = 'http://127.0.0.1:'+port+'/?debug&play&help=0&p2p=off&cloud=off&keepgeo&engine=off&time=13&at='+at;
  await page.goto(url+(mode==='local'?'&localbuildings':''),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(k=>{
    const t = window.game?.world?.tiles?.get(k);
    return t?.parts.bldFull && t.parts.bldDet && !t.fade;
  }, {timeout:90000,polling:200}, key);
  const result = await page.evaluate(async k=>{
    const tile = window.game.world.tiles.get(k), parts = {};
    for (const name of ['bldFull','bldDet']) {
      const hashes = [];
      tile.parts[name].traverse(m=>{
        const g = m.geometry;
        if (!g) return;
        const attrs = {...g.attributes};
        if (g.index) attrs.index = g.index;
        if (m.instanceMatrix) attrs.instanceMatrix = m.instanceMatrix;
        if (m.instanceColor) attrs.instanceColor = m.instanceColor;
        hashes.push(Promise.all(Object.keys(attrs).sort().map(async id=>{
          const a = attrs[id];
          const hash = await crypto.subtle.digest('SHA-256', a.array);
          return [id,a.count,a.itemSize,Array.from(new Uint32Array(hash))];
        })));
      });
      parts[name] = await Promise.all(hashes);
    }
    return {id:tile.id,parts,stats:window.planStats};
  }, key);
  await page.close();
  assert.deepEqual(errors,[]);
  console.log(mode,result.id,result.stats,Object.values(result.parts).map(a=>a.length));
  return result;
}
try {
  const local = await run('local');
  assert.equal(local.stats.sent,0);
  for (const mode of ['worker','failure']) {
    const worker = await run(mode);
    assert.ok(worker.stats.sent>0,'no buildingPlan attempts');
    assert.equal(worker.stats.failed,0);
    if (mode==='worker') assert.ok(worker.stats.received>0,'no completed buildingPlan worker messages');
    else assert.equal(worker.stats.received,0);
    for (const key of ['bldFull','bldDet']) {
      const a=local.parts[key], b=worker.parts[key];
      assert.ok(a.length>0);
      assert.equal(a.length,b.length);
      for (let i=0;i<a.length;i++) assert.deepEqual(a[i],b[i],key+' mesh '+i);
    }
  }
  console.log('Building base and detail geometry match');
} finally {
  await browser.close();
  server.close();
}
