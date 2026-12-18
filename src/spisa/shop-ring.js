// A single mission circle for the nearest open counter, even before the
// player brakes. The actual offer wins when several doors overlap.
export function createShopRing(makeBeacon) {
  const ring=makeBeacon('#5affca',4.5,{beam:false});
  ring.group.name='spisa:purchase-ring';
  return (car,nearby,offer,visible,ready)=>{
    if(!visible) { ring.show(false); return; }
    let best=32*32, x, z;
    function consider(px,pz) {
      const d=(car.x-px)**2+(car.z-pz)**2;
      if(d<best) { best=d; x=px; z=pz; }
    }
    if(offer && !offer.mobile) {
      consider(offer.x,offer.z);
      if(offer.door) consider(...offer.door);
    } else for(const v of nearby) {
      if(offer && !v.mobile) continue;
      const pos=v.vehicle || v;
      // Keep the marker on the seller named by the prompt when vans cross.
      if (offer?.vendorId !== undefined && pos.vendorId !== offer.vendorId) continue;
      consider(pos.x,pos.z);
      if(v.door) consider(...v.door);
    }
    if(x===undefined) { ring.show(false); return; }
    // Refit the terrain only after substantial travel. Translate the mesh
    // between samples so a passing lapino doesn't drag a stuttering ring.
    if(!ring.group.visible || (x-ring.x)**2+(z-ring.z)**2>4) ring.set(x,z);
    ring.group.position.set(x-ring.x,0,z-ring.z);
    ring.u.uAlpha.value=ready ? 1 : .75;
    ring.show(true);
  };
}
