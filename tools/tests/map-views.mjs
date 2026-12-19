// tools/release/withbrowser.sh node tools/tests/map-views.mjs [/tmp/maps]
// Real city data, deterministic roster polls, a long looping route and both
// map displays. Count canvas commands independently of frame pacing.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {startServer} from '../build/serve.mjs';
const require=createRequire(path.resolve('tools/build/package.json'));
const browser=await require('puppeteer-core').launch({
  executablePath:process.env.PD_CHROME,headless:true,
  args:['--mute-audio','--disable-gpu','--disable-accelerated-2d-canvas']
});
const srv=await startServer(process.cwd());
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.setViewport({width:914,height:484,isMobile:true,hasTouch:true});
  await page.setRequestInterception(true);
  page.on('request',r=>{
    if(r.isNavigationRequest())return r.respond({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width"><div id="map" style="width:900px;height:450px"></div>'});
    r.continue();
  });
  await page.goto('http://127.0.0.1:'+srv.port+'/map.html');
  await page.addScriptTag({path:'palermo-data.js'});
  const result=await page.evaluate(async()=>{
    const {createStartMap}=await import('/src/ui/startmap.js'),{createMinimap}=await import('/src/ui/minimap.js');
    const json=p=>fetch(p).then(r=>r.json()), manifest=await json('/world/manifest.json'), tiles=new Map();
    for(const i of [-1,0])for(const j of [-1,0])tiles.set(i+'_'+j,await json('/world/tiles/'+i+'_'+j+'.json'));
    tiles.set('7_7',await json('/world/tiles/7_7.json'));
    const world={manifest,tileData:(i,j)=>tiles.get(i+'_'+j)};
    const shots={},host=document.querySelector('#map'),tick=()=>new Promise(r=>requestAnimationFrame(r));
    const save=(c,k)=>{shots[k]=c.toDataURL();};
    const pixel=(ctx,x,y)=>Array.from(ctx.getImageData(x,y,1,1).data).slice(0,3);
    const count=(ctx,name)=>{
      let n=0;
      const fn=ctx[name];
      ctx[name]=function(...a){n++;return fn.apply(this,a);};
      return ()=>n;
    };
    let poll,peers=[],selected;
    const native=window.setInterval;
    window.setInterval=(f,ms,...a)=>ms===700?(poll=f,0):native(f,ms,...a);
    const spots=[{name:'Magione',x:670,z:360,q:'Kalsa'}];
    const {SHOPS}=await import('/src/spisa/shops.js');
    SHOPS.push({id:'sample',name:'Test',items:[],x:720,z:360});
    const start=createStartMap({host,world,D:PALERMO_DATA,spots,quarters:[],getLang:()=>'it',getPlayers:()=>peers,
      getEvents:()=>[{kind:'pub',x:780,z:360,night:true,name:'Bar'}],
      getTapes:()=>[{x:630,z:330,found:true,title:'Test'}],onStart:(x,z)=>{selected=[x,z];}});
    if(!await start.whenReady())throw Error('Map unavailable');
    start.show();
    const cv=host.querySelector('.pd-mp-cv'),ctx=cv.getContext('2d');
    const fills=count(ctx,'fill'),strokes=count(ctx,'stroke'),draws=count(ctx,'fillRect');
    const view=async(x,z,k)=>{start.debug().setView(x,z,k);await tick();};
    await view(145,22,1.4);
    save(cv,'city');
    const courtyard=pixel(ctx,450,225);
    await view(-2870,-9330,1.4);
    save(cv,'mondello');
    const n=fills()+strokes();
    for(let i=0;i<6;i++)await view(-2870+i*20,-9330,1.4);
    const outerCommands=fills()+strokes()-n;
    await view(145,22,1.4);
    peers=[{x:75,z:90,name:'Rita'}];poll();await tick();
    const first=draws();
    poll();await tick();
    const stationary=draws()-first;
    peers.push({x:8200,z:6100,name:'Marco'});poll();await tick();
    const hidden=draws()-first-stationary;
    peers[0].x+=20;poll();await tick();
    const movement=draws()-first-stationary-hidden;
    const before=draws();
    peers=[];poll();await tick();
    const left=draws()-before;
    const k=start.debug().k;
    start.key('Minus');await tick();
    const zoomed=start.debug().k<k;
    start.key('Tab');await tick();
    const title=()=>host.querySelector('.pd-mp-pt').textContent, initial=title();
    const nav=host.querySelector('.pd-mp-nav');
    nav.querySelector('[data-step="1"]').click();
    if(title()===initial)throw Error('Next place did not advance');
    const swipe=(type,x)=>nav.dispatchEvent(new PointerEvent(type,{pointerId:2,isPrimary:true,clientX:x}));
    swipe('pointerdown',10);swipe('pointercancel',90);swipe('pointerup',90);
    if(title()===initial)throw Error('Cancelled swipe changed place');
    swipe('pointerdown',10);swipe('pointerup',90);
    if(title()!==initial)throw Error('Swipe did not return to the first place');
    start.startSelected();
    start.bar.querySelector('[data-map=legend]').click();
    const flip=k=>host.querySelector('[data-layer='+k+']').click();
    const icons=()=>start.nearby(670,360).map(p=>p.icon);
    for(const icon of ['spot','pub','spisa','tape'])if(!icons().includes(icon))throw Error('Missing '+icon);
    if(icons().some(i=>i.startsWith('tag')))throw Error('Tags on by default');
    flip('spisa');flip('events');
    if(icons().some(i=>i==='pub'||i==='spisa'))throw Error('Hidden places still visible');
    flip('tags');
    const {SUCA_TAGS}=await import('/src/progress/suca-tags.js');
    const [,tx,tz]=Object.values(SUCA_TAGS).flat()[0];
    if(!start.nearby(tx,tz).some(p=>p.icon.startsWith('tag')))throw Error('Missing tags');
    flip('tags');flip('events');flip('spisa');
    start.hide();window.setInterval=native;
    const car={x:100,z:0,vf:0,th:Math.PI};
    const canvas=document.createElement('canvas');canvas.width=canvas.height=200;
    const route=Array.from({length:1200},(_,i)=>[car.x+3*i,car.z+Math.sin(i*.1)*30]);
    route.push([-800,100],[-800,-250],[18,-12]);
    const shops=[];
    const mini=createMinimap({canvas,car,world,getPlaces:()=>shops,DRIVABLE:new Set(['tertiary','secondary','residential','primary']),mapMarkers:[],mapRoute:route});
    for(let i=0;i<50;i++)mini.draw(1/30);
    const c=canvas.getContext('2d'), lines=count(c,'lineTo');
    const startTime=performance.now();
    for(let i=0;i<60;i++){car.x+=.4;car.th+=.02;mini.draw(1/30);}
    const ms=performance.now()-startTime, segments=lines();
    car.x=100;car.th=Math.PI;mini.draw(.6);save(canvas,'mini');
    const phone=document.createElement('canvas');phone.width=206;phone.height=296;
    const guide=mini.drawPortrait(phone.getContext('2d'),206,296);
    save(phone,'phone');
    // A route that leaves on the right re-enters on the far left, and
    // has a later cross-screen segment. Neither section can be discarded.
    const reentry=pixel(c,150,160);
    const paused=mini.revision;
    route.i0=1199;route.px=3500;route.pz=-100;
    mini.draw(.6);
    if(mini.revision===paused)throw Error('Projection change did not redraw');
    route.i0=0;
    route.length=0;mini.draw(.6);save(canvas,'mini-clear');
    const miniCourt=pixel(c,134,116), northWall=pixel(c,150,92);
    const revision=mini.revision;
    for(let i=0;i<120;i++)mini.draw(1/60);
    const idle=mini.revision-revision;
    // Moving vendors must invalidate both views even with the player parked.
    const lapa={mobile:true,x:car.x+48,z:car.z};
    const marked=(ctx,x,y)=>{
      const a=ctx.getImageData(x-10,y-10,20,20).data;
      for(let i=0;i<a.length;i+=4) if(a[i]===161 && a[i+1]===255 && a[i+2]===225)return true;
      return false;
    };
    shops.push({ref:lapa,icon:'lapino'});mini.draw(.1);
    const dash=phone.getContext('2d');
    mini.drawPortrait(dash,206,296);
    if(!marked(c,136,100)||!marked(dash,162,178)) throw Error('Missing lapino');
    lapa.x-=96;mini.draw(.1);mini.drawPortrait(dash,206,296);
    if(marked(c,136,100)||!marked(c,64,100)||marked(dash,162,178)||!marked(dash,44,178)) throw Error('Stale lapino');
    shops.length=0;mini.draw(.1);
    if(marked(c,64,100)) throw Error('Lapino not cleared');
    car.x=3740;car.z=3880;
    for(let i=0;i<20;i++)mini.draw(1/30);
    save(canvas,'brancaccio');
    const pitch=pixel(c,120,39);
    car.vf=14;mini.draw(.033);
    if(mini.stats().zoom>=.75 || mini.stats().zoom<.72)throw Error('Abrupt zoom');
    for(const [v,foot,expected] of [[18,false,.58],[42,false,.43],[0,false,.75],[0,true,.95]]){
      car.vf=v;car.onFoot=foot;
      for(let i=0;i<150;i++)mini.draw(1/30);
      if(Math.abs(mini.stats().zoom-expected)>.001)throw Error('Speed zoom '+v);
    }
    if ('oncontextlost' in HTMLCanvasElement.prototype && c.isContextLost) {
      if(mini.stats().reads!==0)throw Error('Synchronous minimap pixel read');
      const piece=mini.pieces.values().next().value;
      if(!piece.c.dispatchEvent(new Event('contextlost',{cancelable:true})))throw Error('2D restoration cancelled');
      if(!piece.blank || mini.stats().dead!==1)throw Error('Missing land fallback');
      piece.c.dispatchEvent(new Event('contextrestored'));
      if(piece.blank || mini.stats().dead!==0)throw Error('Tile was not restored');
    }
    return {shots,reentry,pitch,courtyard,miniCourt,northWall,outerCommands,stationary,hidden,movement,left,selected,zoomed,segments,ms,guide,idle};
  });
  const {shots,...stats}=result;
  if(process.argv[2])for(const [key,png] of Object.entries(shots))
    writeFileSync(process.argv[2]+'-'+key+'.png',Buffer.from(png.split(',')[1],'base64'));
  console.log(stats);
  assert.deepEqual(errors,[]);
  assert.deepEqual(stats.selected,[670,360]);
  assert.ok(stats.zoomed);
  assert.equal(stats.idle,0);
  assert.deepEqual([stats.stationary,stats.hidden,stats.movement,stats.left],[0,0,1,1]);
  assert.notDeepEqual(stats.courtyard,[217,191,151]);
  assert.notDeepEqual(stats.miniCourt,[185,143,98]);
  assert.deepEqual(stats.northWall,[185,143,98]);
  assert.deepEqual(stats.pitch,[137,185,135]);
  assert.ok(stats.segments<8000);
  assert.equal(stats.guide.kind,'straight');
  assert.deepEqual(stats.reentry,[232,85,154]);
} finally {await browser.close();srv.server.close();}
