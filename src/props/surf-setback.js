// Sea fields use a moving 3 m raster. A pole right on the dry side of the
// manifest edge can still fall in the water as that field recentres. Reserve
// half a cell plus room for the near end of a lounger. Work from the same
// world-space coastline at every load, independent of camera and tile order.
const MARGIN=2.55;
export function beachEdge(flat,x0,z0,x1,z1){
  if(!flat?.length)return null;
  const edges=[];
  for(let i=0,j=flat.length-2;i<flat.length;j=i,i+=2){
    const x=flat[j],z=flat[j+1],u=flat[i],v=flat[i+1];
    if(Math.max(x,u)<x0-MARGIN||Math.min(x,u)>x1+MARGIN||
       Math.max(z,v)<z0-MARGIN||Math.min(z,v)>z1+MARGIN)continue;
    const dx=u-x,dz=v-z,len2=dx*dx+dz*dz;
    if(len2>0)edges.push(x,z,dx,dz,1/len2);
  }
  if(!edges.length)return null;
  function project(x,z){
    let best=MARGIN*MARGIN,nx=0,nz=0;
    for(let i=0;i<edges.length;i+=5){
      const ax=x-edges[i],az=z-edges[i+1],dx=edges[i+2],dz=edges[i+3];
      const t=Math.max(0,Math.min(1,(ax*dx+az*dz)*edges[i+4]));
      const rx=ax-t*dx,rz=az-t*dz,d=rx*rx+rz*rz;
      if(d<best){best=d;nx=rx;nz=rz;}
    }
    if(best>=MARGIN*MARGIN-1e-8||best<1e-10)return null;
    const k=MARGIN/Math.sqrt(best)-1;
    return {x:x+nx*k,z:z+nz*k};
  }
  return (x,z)=>{
    const first=project(x,z);
    if(!first)return null;
    // At a corner the first projection can still leave a sunbed past
    // the second edge. Turn the set along the combined inward offset.
    const p=project(first.x,first.z)||first;
    p.yaw=Math.atan2(x-p.x,z-p.z);
    return p;
  };
}
