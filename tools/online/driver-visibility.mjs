// Two clients on the local relay. A visible mesh isn't enough: read back the
// observer's actual view with and without the driver to catch opaque glazing.
import {start,player,sleep,until,arg} from './lib.mjs';
import {vehicleTypeForStreetModel} from '../../src/online/street-codes.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const h=await start(), shots=arg('shots','');
if(shots)fs.mkdirSync(shots,{recursive:true});
try {
  const at=(name,x)=>player(h,{name,x,z:-187,th:0,size:[960,540],isolated:true,extra:'cloud=off&time=12'});
  const A=await at('Anna',158),B=await at('Bob',164);
  for(const id of ['tascia','street:panda','street:modern-hatch','street:van','street:apePick','street:bus']){
    const model=id.slice(7);
    await A.page.evaluate(({id,model,type})=>{
      const v=game.vehicle;
      v.restoreOwn?.();
      if(id.startsWith('street:'))v.takeStreetVehicle(type,{model,geometry:v.rig.meshes[0].geometry,material:v.rig.meshes[0].material});
      else game.car.type=id;
    },{id,model,type:vehicleTypeForStreetModel(model)});
    assert.ok(await until(()=>B.page.evaluate(id=>{
      const r=[...__p2p.remotes.values()][0];
      if(r?.type!==id||!r.shown||!r.model?.driverMesh)return false;
      game.filmCam=cam=>{
        const d=r.model.driverMesh;
        if(!d)return;
        const p=d.getWorldPosition(d.position.clone());
        p.y+=.87;
        cam.position.set(p.x+2.7,p.y+.18,p.z+1.1);
        cam.lookAt(p);
      };
      return true;
    },id),16000),id+' driver missing');
    await sleep(1300);
    const delta=await B.page.evaluate(()=>{
      const {renderer,scene,camera}=game,gl=renderer.getContext(),d=[...__p2p.remotes.values()][0].model.driverMesh;
      const shot=()=>{
        renderer.render(scene,camera);
        const pixels=new Uint8Array(320*320*4);
        gl.readPixels(320,110,320,320,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      };
      const a=shot();d.visible=false;const b=shot();d.visible=true;const c=shot();
      let n=0;
      for(let i=0;i<a.length;i+=4)if(a[i]===c[i]&&Math.abs(a[i]-b[i])>5)n++;
      return n;
    });
    console.log(id,delta,'driver pixels');
    if(shots)await B.page.screenshot({path:shots+'/'+id.replace(':','-')+'.png'});
    assert.ok(delta>50,id+' driver obscured');
  }
}finally{await h.close();}
