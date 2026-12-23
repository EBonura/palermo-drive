// tools/release/withbrowser.sh node tools/tests/cabin-view.mjs [/tmp/cabins]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:"export * as T from 'three';export * from './src/player/cockpit-display.js';",resolveDir:process.cwd()},
  bundle:true,write:false,globalName:'test',nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=metal','--enable-gpu']});
try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.addScriptTag({content:outputFiles[0].text});
  const out=process.argv[2];
  const {images,stats}=await page.evaluate(capture=>{
    const {T,createCarCabin,createBusCabin}=test;
    const renderer=new T.WebGLRenderer({antialias:true});
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,2,.08,120);
    scene.background=new T.Color('#b4d0dd');
    const images={},stats={};
    for(const [kind,make] of [['car',createCarCabin],['bus',createBusCabin]]){
      const c=make(scene),wheel=c.root.getObjectByName('cockpit-'+kind+'-wheel');
      stats[kind]=[];
      for(const [w,h,steer] of [[1440,720,0],[1280,720,.35],[450,800,-.45]]){
        renderer.setSize(w,h);
        cam.aspect=w/h;cam.updateProjectionMatrix();c.root.scale.x=Math.min(1,cam.aspect/1.55);
        c.fit(c.root.scale.x);
        c.update({steer,vf:18},'kmh',w);
        if(kind==='car'){
          const needle=c.root.getObjectByName('cockpit-speed-needle');
          if(Math.abs(needle.rotation.z+Math.PI*(.75+1.5*64.8/200))>1e-6)throw Error('speed');
        }
        renderer.render(scene,cam);
        // Positive steer is left (the A key), and left is counterclockwise for the driver, who looks along -Z.
        if(Math.abs(wheel.rotation.z-steer*(kind==='car'?1.5:2.2))>1e-5)throw Error('wheel');
        stats[kind].push([renderer.info.render.calls,renderer.info.render.triangles]);
        if(capture)images[kind+w]=renderer.domElement.toDataURL().split(',')[1];
      }
      const tablet=test.createRadioTablet(scene),phone=test.createNavigationPhone(scene);
      tablet.update({title:'Ryo',artist:'Palermo Drive'});
      phone.update({revision:1,drawPortrait(ctx,w,h){
        ctx.fillStyle='#efe5d2';ctx.fillRect(0,0,w,h);
        return {kind:'left',distance:65};
      }},'Via Roma',500);
      for(const [w,h] of [[450,800],[1440,720]]){
        renderer.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();
        const ratio=Math.min(1,cam.aspect/1.55);
        scene.scale.x=ratio;c.root.scale.x=1;c.fit(ratio);
        test.layoutCockpitDisplays(tablet,phone,kind,true,ratio);
        renderer.render(scene,cam);
        if(capture)images[kind+'devices'+w]=renderer.domElement.toDataURL().split(',')[1];
      }
      test.layoutCockpitDisplays(tablet,phone,kind,false);
      if(tablet.root.visible || phone.root.scale.y!==1)throw Error('display reset');
      scene.scale.x=1;
      tablet.dispose();phone.dispose();
      c.dispose();c.dispose();
      if(scene.children.length)throw Error('leaked cabin');
    }
    const cockpit=new T.Group();
    scene.add(cockpit);
    const mirrors=test.createCockpitMirrors(cockpit);
    let now=1000;
    for(const [length,ratio] of [[0,1],[12,.41],[12,1],[0,.41],[0,1]]){
      mirrors.setBusLength(length,ratio);
      const active=mirrors.root.children.filter(o=>o.visible);
      if(active.length!==1)throw Error('mirror layout');
      const feed=active[0].children[1].geometry;
      if(feed.index.count!==(length?12:18))throw Error('missing mirror');
      for(const u of feed.attributes.uv.array)if(!(u>=0 && u<=1))throw Error('mirror UV');
      const shadow=renderer.shadowMap.autoUpdate;
      mirrors.render(renderer,scene,cam,{x:0,z:0,th:0},cockpit,now);
      if(mirrors.needsFrame(now+12)||!mirrors.needsFrame(now+72))throw Error('cadence');
      if(!cockpit.visible || renderer.getRenderTarget() || shadow!==renderer.shadowMap.autoUpdate)throw Error('state');
      renderer.render(scene,cam);
      if(renderer.info.render.calls!==2)throw Error('mirror batching');
      now+=100;
    }
    mirrors.dispose();mirrors.dispose();
    if(cockpit.children.length)throw Error('mirror leak');
    if(renderer.getContext().getError())throw Error('WebGL error');
    renderer.dispose();
    return {images,stats};
  },!!out);
  if(out)mkdirSync(out,{recursive:true});
  for(const [name,img] of Object.entries(images))writeFileSync(resolve(out,name+'.png'),Buffer.from(img,'base64'));
  console.log(stats);
  assert.deepEqual(errors,[]);
  for(const [kind,views] of Object.entries(stats))for(const [calls,tris] of views){
    assert.ok(calls>0 && calls<=(kind==='car'?5:4));
    // What the released driver views draw (510261b7): the cabins must not grow from here.
    assert.ok(tris>400 && tris<=(kind==='car'?1703:1642));
  }
}finally{await browser.close()}
