// tools/release/withbrowser.sh node tools/tests/building-worker.mjs [site directory or staging URL] [x,z,heading]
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
const staging = process.argv[2] === 'https://stg.palermo-drive.it';
const localServer = staging ? null : await startServer(resolve(process.argv[2] || '.'),'');
const root = staging ? process.argv[2] : 'http://127.0.0.1:'+localServer.port;
async function run(mode) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(failTransfer => {
    const counters = () => ({sent:0, received:0, failed:0});
    const jobs = window.buildingStats = {buildingPlan:counters(), buildingMesh:{...counters(), vertices:0, triangles:0}};
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (msg, ...args) {
      if (msg?.name === 'buildingPlan' || msg?.name === 'buildingMesh') {
        const stats = jobs[msg.name];
        stats.sent++;
        if (msg.name===failTransfer) throw new DOMException('Forced transfer failure', 'DataCloneError');
        const reply = event => {
          if (event.data.id !== msg.id) return;
          this.removeEventListener('message', reply, true);
          if (event.data.error) { stats.failed++; return; }
          stats.received++;
          if (msg.name==='buildingMesh') {
            const {P,N,C,U,L,I} = event.data.value;
            // Packed normals and tints travel at half size (packBuildingBuffers).
            if (!(L instanceof Uint8Array || L instanceof Float32Array) || ![P,U].every(a=>a instanceof Float32Array) ||
                !(N instanceof Int16Array || N instanceof Float32Array) || !(C instanceof Uint16Array || C instanceof Float32Array) ||
                !(I instanceof Uint16Array || I instanceof Uint32Array) ||
                P.length !== L.length*3 || C.length !== P.length || N.length !== P.length ||
                U.length !== L.length*2 || I.length%3) throw Error('Malformed mesh worker reply');
            stats.vertices += P.length/3;
            stats.triangles += I.length/3;
          }
        };
        this.addEventListener('message', reply, true);
      }
      return post.call(this,msg,...args);
    };
  }, mode);
  const url = root+'/?debug&play&help=0&p2p=off&cloud=off&keepgeo&engine=off&time=13&at='+at;
  await page.goto(url+(mode==='local'?'&localbuildings&localmesh':''),{waitUntil:'domcontentloaded'});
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
          return [id,a.count,a.itemSize,a.normalized,a.array.constructor.name,Array.from(new Uint32Array(hash))];
        })));
      });
      parts[name] = await Promise.all(hashes);
    }
    return {id:tile.id,parts,stats:window.buildingStats};
  }, key);
  await page.close();
  assert.deepEqual(errors,[]);
  console.log(mode,result.id,result.stats,Object.values(result.parts).map(a=>a.length));
  return result;
}
try {
  const local = await run('local');
  for (const task of Object.values(local.stats)) assert.equal(task.sent,0);
  // Fail each stage independently. A failed survey should not disable
  // mesh workers, and a failed mesh transfer should retain the survey.
  for (const mode of ['worker','buildingPlan','buildingMesh']) {
    const worker = await run(mode);
    for (const [name,stats] of Object.entries(worker.stats)) {
      assert.ok(stats.sent>0,'no '+name+' attempts');
      assert.equal(stats.failed,0);
      if (mode===name) assert.equal(stats.received,0);
      else assert.ok(stats.received>0,'no completed '+name+' worker messages');
    }
    if (mode!=='buildingMesh') {
      assert.ok(worker.stats.buildingMesh.vertices>0 && worker.stats.buildingMesh.triangles>0,
        'mesh worker returned no vertices or triangles');
    }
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
  localServer?.server.close();
}
