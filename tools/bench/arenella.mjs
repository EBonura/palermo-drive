// tools/release/withbrowser.sh node tools/bench/arenella.mjs BUILD [--baseline]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(process.argv[2]);
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.goto('http://127.0.0.1:'+port+'/?play&keepgeo&debug&clean&fixres&time=13&cloud=off&p2p=off&help=0&at=1002,-3222,.96');
  await page.waitForFunction(()=>window.game?.sea.stats().windowReady&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  await new Promise(r=>setTimeout(r,3500));
  const data=await page.evaluate(()=>{
    const tiles=[1,2].map(i=>[...game.world.tiles.values()].find(t=>t.id===i+'_-7'));
    let dry=0,gaps=0,wet=0,soil=0,draws=0,tris=0;
    // Sample the uploaded five-metre terrain triangles and actual deck
    // index buffers independently of the unchanged physical height field.
    for(const t of tiles){
      const p=t.parts.terrain.geometry.attributes.position;
      if(p.count!==10605)throw Error('Unexpected terrain resolution '+p.count);
      const quays=t.parts.quays.children;
      draws+=quays.length;
      const deck=quays[0].geometry, v=deck.attributes.position, ix=deck.index;
      tris+=ix.count/3;
      function covered(x,z){
        for(let i=0;i<ix.count;i+=3){
          const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
          const u=v.getX(a),w=v.getZ(a);
          const dx=v.getX(b)-u,dz=v.getZ(b)-w,ex=v.getX(c)-u,ez=v.getZ(c)-w;
          const det=dx*ez-dz*ex;
          if(!det)continue;
          const f=((x-u)*ez-(z-w)*ex)/det,g=((z-w)*dx-(x-u)*dz)/det;
          if(f>=-1e-5&&g>=-1e-5&&f+g<=1.00001&&v.getY(a)>1.5)return true;
        }
        return false;
      }
      function height(x,z){
        const i=(x-t.i*500)/5,j=(z+3500)/5,k=Math.floor(i)+101*Math.floor(j);
        const u=i%1,w=j%1;
        return u+w<=1 ? p.getY(k)*(1-u-w)+p.getY(k+1)*u+p.getY(k+101)*w :
          p.getY(k+102)*(u+w-1)+p.getY(k+1)*(1-w)+p.getY(k+101)*(1-u);
      }
      for(const [x,z,u,w] of t.data.quays.w){
        if(Math.min(x,u)<880||Math.max(z,w)>-3160||Math.max(z,w)>-3210&&Math.max(x,u)<995)continue;
        const len=Math.hypot(u-x,w-z);
        if(len<5)continue;
        for(let s=2;s<len-2;s+=.5){
          for(const side of [-1,1]){
            const a=x+((u-x)*s+side*(w-z)*.35)/len,b=z+((w-z)*s-side*(u-x)*.35)/len;
            if(a<891||a<t.i*500||a>=(t.i+1)*500)continue;
            if(game.groundY(a,b)<-.3){wet++; if(height(a,b)>-.2)soil++;}
          }
        }
      }
      for(let x=Math.max(t.i*500,885)+.25;x<Math.min((t.i+1)*500,1060);x+=.5){
        for(let z=-3335.25;z<-3160;z+=.5){
          if(game.groundY(x,z)<1.59||game.groundY(x,z)>1.61)continue;
          dry++;
          if(!covered(x,z)&&height(x,z)<1.39)gaps++;
        }
      }
    }
    return {dry,gaps,wet,soil,draws,tris};
  });
  console.log(data);
  assert.deepEqual(errors,[]);
  if(!process.argv.includes('--baseline')){
    assert.ok(data.wet>1100&&data.dry>16000);
    assert.equal(data.draws,6);
    assert.ok(data.tris<=353);
    assert.equal(data.soil+data.gaps,0);
    // Move out of full resolution but stay inside the low-detail ring.
    // A deck must cover every frame where the detailed soil is lowered.
    const stages=await page.evaluate(async()=>{
      const seen=[];
      const tile=()=>[...game.world.tiles.values()].find(t=>t.id==='2_-7');
      for(const [x,z,target] of [[1002,-3222,2],[190,-3300,1],[1002,-3222,2]]){
        window.__missions.X.vehicle.teleport(x,z,0);
        const start=performance.now();
        let frames=0;
        for(;;){
          await new Promise(requestAnimationFrame);
          frames++;
          const t=tile(),parts=t?.parts;
          const count=parts?.terrain?.geometry?.attributes.position.count||0;
          const deck=!!parts?.quays?.parent;
          if(count>10000 && !deck)throw Error('Exposed terrain during '+t.stage);
          if(t?.lod===target && deck===(target===2) && count){
            seen.push({target,count,deck,frames});
            break;
          }
          if(performance.now()-start>60000)throw Error(JSON.stringify({x,z,target,count,deck,lod:t?.lod,stage:t?.stage}));
        }
      }
      return seen;
    });
    console.log(stages);
    assert.deepEqual(stages.map(s=>s.count>10000),[true,false,true]);
    assert.deepEqual(errors,[]);
  }
} finally { server.close(); await browser.close(); }
