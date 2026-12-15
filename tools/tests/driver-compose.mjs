// tools/release/withbrowser.sh node tools/tests/driver-compose.mjs [/tmp/cast.png]
// Reference hashes cover the full legacy compositor, including accessories,
// old and young faces, walking, seated portraits and the three slap frames.
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(path.resolve('tools/build/package.json'));
const browser = await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio']});
const srv=await startServer(process.cwd());
try {
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.setRequestInterception(true);
  let firstManifest=true,firstBody=true;
  p.on('request',r=>{
    if(firstManifest && r.url().endsWith('/driver.json')){firstManifest=false;return r.respond({status:503});}
    if(firstBody && r.url().endsWith('/bodies/male/idle.png')){firstBody=false;return r.respond({status:503});}
    if(r.url().endsWith('/driver-compose.js'))return r.respond({status:200,contentType:'text/javascript',
      body:readFileSync('src/garage/driver-compose.js','utf8')+'\nexport { sheets };'});
    if(r.isNavigationRequest())return r.respond({status:200,contentType:'text/html',body:'<!doctype html>'});
    r.continue();
  });
  await p.goto('http://127.0.0.1:'+srv.port+'/blank.html');
  const result=await p.evaluate(async()=>{
    const d=await import('/src/garage/driver-compose.js');
    if(await d.loadManifest().then(()=>true,()=>false))throw Error('Expected a manifest failure');
    const m=await d.loadManifest(), options=m.options;
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=384;
    const g=canvas.getContext('2d');g.fillStyle='#aa9767';g.fillRect(0,0,640,384);
    function look(i){
      if(!i)return d.defaultSpec();
      const body=m.bodies[i%2],sp={body},n=i>>1;
      for(const k of ['skin','eye','hair','hairCol','top','bottom','shoes','beard','hat','glasses','hatCol','topCol','botCol','shoeCol']){
        const list=(options[k]||options.cloth).filter(o=>!o.bodies||o.bodies.includes(body));
        sp[k]=list[(n+k.length)%list.length].id;
      }
      if(n<18)sp.hat='none';
      for(const [j,k] of ['old','earring','chain','scarf','leather','tattoo'].entries())sp[k]=!!((n+3*j)%4);
      return d.cleanSpec(sp);
    }
    const {putDriverWalk,putDriverPose}=await import('/src/garage/driver-sheet.js');
    function checkSheet(a,slap) {
      const frames=[a.idle,...a.walk,...(slap||[])].flatMap(p=>[p.front,p.left,p.back]);
      let n=0;
      const ctx={putImageData(img,x,y) {
        if(img.data!==frames[n] || x!==64*n || y!==0 || img.width!==64 || img.height!==64)
          throw Error('Copied or misplaced driver frame '+n);
        n++;
      }};
      putDriverWalk(ctx,a.idle,a.walk);
      slap?.forEach((pose,i)=>putDriverPose(ctx,pose,i+5));
      if(n!==frames.length) throw Error('Missing driver frame');
    }
    const specs=Array.from({length:60},(_,i)=>look(i));
    const portrait=d.portrait;
    if(await portrait(specs[0]).then(()=>true,()=>false))throw Error('Saved an incomplete appearance');
    await portrait(specs[0]);
    const first=[...d.sheets.keys()];
    const digest=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',data));
    const checks=new Uint8Array(specs.length*32);
    for(const [i,sp] of specs.entries()){
      const a=await d.compose(sp,{includeWalk:true}), slap=await d.composeSlap(sp);
      checkSheet(a,slap);
      const thumb=await portrait(sp);
      if(!thumb.every((v,k)=>v===a.idle.front[k]))throw Error('Wrong portrait '+i);
      g.putImageData(new ImageData(thumb,64,64),i%10*64,Math.floor(i/10)*64);
      const frames=[a.idle,a.sit,...a.walk,...(slap||[])].flatMap(f=>[f.front,f.left,f.back]);
      const buf=new Uint8Array(frames.length*16384);
      frames.forEach((f,i)=>buf.set(f,i*16384));
      checks.set(await digest(buf),32*i);
    }
    const hash=Array.from(await digest(checks),b=>b.toString(16).padStart(2,'0')).join('');
    const bytes=o=>ArrayBuffer.isView(o)?o.byteLength:o&&typeof o==='object'?Object.values(o).reduce((n,k)=>n+bytes(k),0):0;
    const retained=bytes(await Promise.all(d.sheets.values()));
    async function bench(fn){
      const times=[];
      for(let i=0;i<5;i++){
        const t=performance.now();
        for(const spec of specs.slice(i,i+20))await fn(spec);
        times.push(performance.now()-t);
      }
      return times.sort((a,b)=>a-b)[2];
    }
    return {first,hash,retained,loaded:d.sheets.size,missing:m.files.filter(f=>!d.sheets.has(f)),portrait20:await bench(portrait),
      garage20:await bench(s=>d.compose(s)),slap20:await bench(s=>d.composeSlap(s)),png:canvas.toDataURL()};
  });
  const {png,...stats}=result;
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(png.split(',')[1],'base64'));
  console.log(stats);
  assert.deepEqual(errors,[]);
  assert.equal(stats.hash,'a95fe195ea278e4e15292d327cf751d03f92d5e9feae9f3da2e179ce3b72394f');
  assert.ok(stats.first.every(name=>name.endsWith('/idle')));
  assert.deepEqual(stats.missing,[]);
  assert.ok(stats.retained<2*1024*1024);
} finally {await browser.close();srv.server.close();}
