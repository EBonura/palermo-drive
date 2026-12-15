// tools/release/withbrowser.sh node tools/tests/discarded-props.mjs [preview.png]
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
const req=createRequire(path.resolve('tools/build/package.json'));
const bundle=req('esbuild').buildSync({
  stdin:{contents:`export * as T from 'three';
    export {PROP_MODELS} from './src/props/props.js';
    export {furnitureMap} from './src/props/furniture.js';`,resolveDir:process.cwd()},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,globalName:'props',write:false
});
const browser=await req('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try{
  const p=await browser.newPage();
  const file=readFileSync('assets/textures/detail/furniture-v6.webp');
  await p.setRequestInterception(true);
  p.on('request',r=>r.respond(r.url().endsWith('furniture-v6.webp')?
    {contentType:'image/webp',body:file}:{contentType:'text/html',body:'<html></html>'}));
  await p.goto('http://localhost/');
  await p.evaluate(()=>{window.PALERMO_DATA={bounds:[-1000,-1000,1000,1000],heights:{}};window.PALERMO_PROPS={}});
  await p.addScriptTag({content:bundle.outputFiles[0].text});
  await p.waitForFunction(()=>props.furnitureMap().image.width>1);
  const result=await p.evaluate(()=>{
    const {T,PROP_MODELS}=props;
    const r=new T.WebGLRenderer({antialias:true}),scene=new T.Scene();
    r.setSize(420,350);scene.background=new T.Color('#e4ddcb');
    const light=new T.DirectionalLight(0xfff2dc,2.5);
    light.position.set(-4,7,5);
    scene.add(light,new T.HemisphereLight(0xe4f2ff,0xffd3ae,1.7));
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    canvas.width=1680;canvas.height=700;
    const camera=new T.PerspectiveCamera(40,1.2,.1,50),stats={};
    // Original footprint and height envelopes used by placement and physics.
    const profiles={sofa:[100,.9,.9,-.4,.45],chair:[94,.22,.95,-.22,.22],
      fridge:[70,.32,1.65,-.32,.38],mattress:[36,.45,1.9,.05,.71]};
    for(const [i,name] of Object.keys(profiles).entries()){
      const [budget,w,height,back,front]=profiles[name];
      const {geo:g,finish}=PROP_MODELS['dump_'+name];
      const n=(g.index||g.attributes.position).count/3;
      if(!finish||!g.attributes.uv||n>budget||!Object.values(g.attributes).every(a=>a.array.every(Number.isFinite)))throw Error(name);
      stats[name]=n;
      const obj=new T.Mesh(g,finish);scene.add(obj);g.computeBoundingBox();
      const {min,max}=g.boundingBox;
      if(Math.max(max.x,-min.x)>w+.001||Math.abs(max.y-height)>.001||Math.abs(min.y)>.001||
         min.z<back-.001||max.z>front+.001)throw Error('footprint changed '+name);
      const target=g.boundingBox.getCenter(new T.Vector3());
      for(const [j,d] of [3.3,8].entries()){
        camera.position.set(d*.45,1.55,d*.89);camera.lookAt(target);
        r.render(scene,camera);ctx.drawImage(r.domElement,420*i,350*j);
      }
      scene.remove(obj);
    }
    return {stats,png:canvas.toDataURL()};
  });
  console.log(result.stats);
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(result.png.split(',')[1],'base64'));
}finally{await browser.close()}
