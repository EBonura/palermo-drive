// The chased player owns the pursuit. Only visual replicas enter the other
// phone's instance pools. Peers cannot fine, arrest or hit the local player.
const types=['polizia','carab','apePol','vespaPol','vespaVig'];
const turn=2*Math.PI, route=[];
export function pursuitFeed(typesByName) {
  const cars=[];
  let next=0;
  function write(vs,car,t,view,start) {
    if(t<next || start>=32)return start;
    let i=start;
    for(const v of vs) {
      if(!v.cop?.pursue || v.dead || v.fly || v.cop.mob || (v.x-car.x)**2+(v.z-car.z)**2>100**2)continue;
      const model=types.indexOf(v.name);
      if(model<0)continue;
      view.setUint8(i,0x56);
      view.setUint16(i+1,Math.round(v.x*32),true);
      view.setUint16(i+3,Math.round(v.z*32),true);
      view.setUint8(i+5,Math.round(v.h*256/turn));
      view.setInt8(i+6,Math.max(-127,Math.min(127,Math.round((v.v-(v.rv||0))*3))));
      view.setUint8(i+7,(model<<5)|(v.cop.id&31));
      i+=8;
      if(i===32 || i-start===16)break;
    }
    if(i>start)next=t+300;
    return i;
  }
  function receive(p,t,b,i,delay) {
    const code=b.getUint8(i+7),name=types[code>>5];
    if(!name || !p.handle)return false;
    const x0=b.getUint16(i+1,true)/32,z0=b.getUint16(i+3,true)/32;
    const x=x0+2048*Math.round((p.x-x0)/2048), z=z0+2048*Math.round((p.z-z0)/2048);
    if(!((x-p.x)**2+(z-p.z)**2<=112**2))return false;
    const id=-(1+p.handle*256+code);
    let v=cars.find(c=>c.id===id);
    if(!v){
      if(cars.length>=6)return false;
      const ty=typesByName[name];
      cars.push(v={id,name,ty,col:ty.colObjs[0][0],route,roll:0,yaw:0,metres:0,x,z,street:true});
    }
    const h=b.getUint8(i+5)*turn/256;
    v.v=b.getInt8(i+6)/3;
    v.dx=Math.sin(h)*v.v; v.dz=Math.cos(h)*v.v;
    v.ox=x+v.dx*delay; v.oz=z+v.dz*delay;
    v.h=h;v.at=t;
    return true;
  }
  function step(t,dt,fx,ground) {
    const f=1-Math.exp(-25*dt);
    for(let i=cars.length-1;i>=0;i--) {
      const v=cars[i], age=(t-v.at)/1000;
      if(age>1.65){ cars.splice(i,1);continue; }
      const lead=Math.min(age+.04,.65);
      v.x+=(v.ox+v.dx*lead-v.x)*f;
      v.z+=(v.oz+v.dz*lead-v.z)*f;
      v.metres+=v.v*dt;
      const blue=((t/160+v.id)&1)===0;
      fx.add(v.x,ground(v.x,v.z)+(v.ty.ped?1.25:1.65),v.z,blue?.2:1,.3,blue?1:.15,1.6);
    }
  }
  return {cars,write,receive,step,clear(){cars.length=0;next=0;}};
}
