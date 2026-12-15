// tools/release/withbrowser.sh node tools/bench/texture-delivery.mjs <build>
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { startServer } from '../build/serve.mjs';
import { SKY_PAGES } from '../../src/render/sky-pages.js';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const sharp = require('sharp');
const root = resolve(process.argv[2]);
const sky = join(root,'assets/textures/detail/sky');
const keys = readdirSync(sky).filter(f=>f.endsWith('.webp')).map(f=>{
  const [,x,z] = f.match(/^(-?\d+)_(-?\d+)\.webp$/);
  return +x*100 + +z;
});
assert.equal(keys.length, SKY_PAGES.size);
assert.deepEqual(new Set(keys), SKY_PAGES);
console.log(keys.length, 'sky pages match the streaming registry');
const pairs = [];
const scripts = readdirSync(join(root,'js'),{recursive:true}).filter(f=>f.endsWith('.js'))
  .map(f=>readFileSync(join(root,'js',f),'utf8')).join('\n');
for (const [folder, names] of [['textures/detail',['palermo','cassaro-basole','cassaro-grain']],['peds/lpc',['garage','tifosi']]]) {
  const dir = 'assets/'+folder+'/';
  for (const name of names) {
    const file = readdirSync(join(root,dir)).find(f=>f.startsWith(name+'.') && f.endsWith('.webp') && scripts.includes(f));
    assert.ok(file, name+' missing in bundle');
    const src = dir+name+'.png', dst = dir+file;
    const rgba = f=>sharp(f).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const a = await rgba(src), b = await rgba(join(root,dst));
    assert.deepEqual([a.info.width,a.info.height],[b.info.width,b.info.height]);
    assert.ok(a.data.equals(b.data),name+' raw pixels');
    const saved = statSync(src).size - statSync(join(root,dst)).size;
    assert.ok(saved>0);
    console.log(file,saved,'bytes saved');
    pairs.push([src,dst]);
  }
}
const browser = await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port} = await startServer(root,'');
try {
  const page = await browser.newPage(), requests = [], errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.ok()) requests.push(new URL(r.url()).pathname.slice(1));});
  await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await page.goto('http://127.0.0.1:'+port+'/?play&debug&time=13&at=17.5,0,0&help=0&cloud=off&p2p=off');
  await page.waitForFunction(()=>window.game?.lean && !document.querySelector('#loading:not(.gone)'), {timeout:90000});
  await new Promise(r=>setTimeout(r,2500));
  assert.deepEqual(errors,[]);
  for (const [src,dst] of pairs.slice(0,3)) {
    assert.ok(requests.includes(dst),dst);
    assert.ok(!requests.includes(src),src);
  }
  const result = await page.evaluate(async pairs=>{
    async function read(url) {
      const im = new Image();
      im.src = url;
      await im.decode();
      const c = document.createElement('canvas');
      c.width = im.width; c.height = im.height;
      const ctx = c.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(im,0,0);
      return ctx.getImageData(0,0,c.width,c.height).data;
    }
    let pixels = 0;
    for(const [src,dst] of pairs) {
      const a = await read(src), b = await read(dst);
      if (a.length !== b.length || !a.every((v,i)=>v===b[i])) throw Error(src+' decoded differently');
      pixels += a.length/4;
    }
    return pixels;
  },pairs);
  console.log(result,'matching browser pixels');
} finally { await browser.close(); server.close(); }
