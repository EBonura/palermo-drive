// Standing friends outside a pub take one step to let someone pass. Use the
// original gathering point for all decisions, including which side to take.
// Nothing about these brief reactions needs to be sent to the relay.
export function yieldGuest(g,local,peers,dt,clear){
  if(!g.crowd || g.sit || g.dancer || g.att || g.fight || g.state!=='stand')return;
  let near=null,dist=1.65*1.65;
  for(let i=-1;i<peers.length;i++){
    const p=i<0?local:peers[i];
    if(!p || Math.abs(p.x-g.tx)>1.65 || Math.abs(p.z-g.tz)>1.65)continue;
    if(i<0 && Math.abs(p.footY-g.y)>1.6)continue;
    const d=(g.tx-p.x)**2+(g.tz-p.z)**2;
    if(d<dist || (near && d===dist && (p.x<near.x || (p.x===near.x && p.z<near.z)))){
      near=p;dist=d;
    }
  }
  if(!near && !g.yielding)return;
  let x=g.tx,z=g.tz,h=g.restHeading;
  if(near){
    const dx=x-near.x,dz=z-near.z,fx=Math.sin(near.th),fz=Math.cos(near.th);
    const along=fx*dx+fz*dz,across=fz*dx-fx*dz;
    // Offer a little room in advance. Clear the player behind us before
    // stepping back to the conversation.
    const room=Math.max(0,.79-Math.abs(across));
    const amount=room*Math.max(0,Math.min(1,(1.55-along)/.74,(along+1.05)/.6));
    const side=Math.abs(across)>.04?Math.sign(across):g.appearanceId&1?1:-1;
    x+=side*fz*amount;z-=side*fx*amount;
    if(amount && !clear(x,z,g)){
      // If the preferred side is blocked, turn the other way only if
      // we can still clear a shoulder without jumping across the player.
      x=g.tx-side*fz*amount;z=g.tz+side*fx*amount;
      if(Math.abs(across)>.08 || !clear(x,z,g)){x=g.tx;z=g.tz;}
    }
    if(dist>.02)h=Math.atan2(-dx,-dz);
  }
  const diff=h-g.th;
  g.th+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*8);
  const dx=x-g.x,dz=z-g.z,d=Math.sqrt(dx*dx+dz*dz);
  g.stepping=false;g.yielding=true;
  if(d>.001){
    const step=Math.min(d,dt*(near?2.9:1.45));
    const nx=g.x+dx*step/d,nz=g.z+dz*step/d;
    if(clear(nx,nz,g)){
      g.x=nx;g.z=nz;g.ph+=step/1.25;g.stepping=true;
    }
  }else if(!near && Math.abs(Math.sin(diff*.5))<.005){
    g.th=g.restHeading;g.x=g.tx;g.z=g.tz;g.yielding=false;
  }
}
