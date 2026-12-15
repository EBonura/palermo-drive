// tools/release/withbrowser.sh node tools/tests/roadwear.mjs [capture.png] [alternative roadwear.js]
import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const src=readFileSync(process.argv[3]||'src/roads/roadwear.js','utf8');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:src.replace('const api = {','const api = {buildCell,marks,')+"\nexport {THREE};",resolveDir:resolve('src/roads')},
  define:{'import.meta.url':'"http://localhost/src/roads/roadwear.js"'},
  bundle:true,write:false,globalName:'test',nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.evaluate(()=>{window.PALERMO_DATA={bounds:[-1000,-1000,1000,1000],heights:{}};window.PALERMO_PROPS={}});
  await page.addScriptTag({content:outputFiles[0].text});
  const result=await page.evaluate(()=>{
    const {THREE:T,createRoadWear}=test, scene=new T.Scene(), car={x:0,z:0,th:0,vf:18,skid:1};
    const api=createRoadWear({scene,world:{freeAfterUpload(){},onTile(){}},groundY:()=>0,raisedMask:()=>false,car});
    const tyre=scene.children.find(m=>m.renderOrder===2);
    const range=()=>tyre.visible?tyre.geometry.drawRange.count:0;
    const move=()=>{car.z+=.32;api.marks(1/60)};
    move();move();
    const first=range();
    for(let i=0;i<480;i++)move();
    const full=range();
    const attr=tyre.geometry.attributes;
    attr.position.clearUpdateRanges();attr.color.clearUpdateRanges();
    car.skid=0;api.marks(22);
    const fading=range(),alpha=attr.color.getW(100);
    api.marks(30);
    const partial=range();
    api.marks(5);
    const cleared=range();
    car.skid=1;move();move();
    const restarted=range();
    const dirty=attr.position.updateRanges[0]?.count;
    tyre.visible=false;
    const mhs=[{x:-.62,z:0,r:.34,rot:.15,sunk:true,dep:.08,seed:9,q:0},{x:.51,z:.015,rot:-.17,grate:true,seed:22,q:0}];
    const {tris,meshes}=api.buildCell({mhs,blots:[],marks:[],polish:[],cracks:[],patches:[],holes:[]});
    const r=new T.WebGLRenderer({antialias:true});
    r.setSize(840,420);
    const cam=new T.OrthographicCamera(-1.3,1.3,.65,-.65,.1,20);
    cam.position.set(.1,5,2.6);cam.lookAt(0,0,0);
    scene.background=new T.Color(0x787975);
    const sun=new T.DirectionalLight(0xfff6ea,2.3);
    sun.position.set(-5,6,3);
    scene.add(sun,new T.HemisphereLight(0xecf3ff,0xcac1b1,1.65));
    r.render(scene,cam);
    const image=r.domElement.toDataURL();
    const g=meshes[0].geometry;
    const channel=i=>Math.trunc(g.attributes.uv.getX(g.index.getX(i))/8192);
    for(let i=0;i<g.index.count;i+=3) if(channel(i)!==channel(i+1)||channel(i)!==channel(i+2))throw Error('Mixed channels');
    return {first,full,fading,partial,alpha,cleared,restarted,dirty,tris,calls:r.info.render.calls,image};
  });
  const {image,...stats}=result;
  console.log(stats);
  assert.deepEqual(errors,[]);
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(image.split(',')[1],'base64'));
  if(!process.argv[3]){
    assert.equal(stats.first,12);
    assert.equal(stats.full,5400);
    assert.equal(stats.fading,5400);
    assert.ok(stats.alpha>0&&stats.alpha<.7);
    assert.ok(stats.partial>0&&stats.partial<stats.full);
    assert.equal(stats.cleared,0);
    assert.equal(stats.restarted,12);
    assert.equal(stats.dirty,24);
    assert.equal(stats.tris,38);
    assert.equal(stats.calls,1);
  }
}finally{await browser.close()}
