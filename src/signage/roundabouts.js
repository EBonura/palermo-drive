// Ring roads are directed counterclockwise. An entering driver sees a
// roundabout board on the right and a keep-right disc on the centre island.
// Use the same sign atlas and the same tile lifetime as surveyed signs.
export function roundaboutBoards(roads, clear, boards) {
  if (!roads?.some(r => r.j === 'roundabout')) return [];
  const nodes = new Map(), added = [];
  for (const r of roads) {
    if (r.j !== 'roundabout' || r.br || r.tn) continue;
    const p = r.p;
    for (let i = 0; i < p.length; i += 2) {
      const a = Math.max(i-2,0), b = Math.min(i+2,p.length-2);
      const dx = p[b]-p[a], dz = p[b+1]-p[a+1], l = Math.hypot(dx,dz);
      if (l > .1) nodes.set(p[i]+','+p[i+1], { tx:dx/l, tz:dz/l, half:r.w/2 });
    }
  }
  for (const r of roads) {
    if (r.j === 'roundabout' || r.tn || r.br || r.w < 4 || !/^(primary|secondary|tertiary|residential|unclassified|trunk)(_link)?$/.test(r.k)) continue;
    for (const forward of [true,false]) {
      if (r.o && r.o !== (forward ? 1 : -1)) continue;
      const i = forward ? r.p.length-2 : 0, step = forward ? -2 : 2;
      const x = r.p[i], z = r.p[i+1], ring = nodes.get(x+','+z);
      if (!ring) continue;
      let j = i+step;
      while (j>=0 && j<r.p.length && Math.hypot(r.p[j]-x,r.p[j+1]-z)<9) j+=step;
      if (j<0 || j>=r.p.length) continue;
      const dx = r.p[j]-x, dz = r.p[j+1]-z, len = Math.hypot(dx,dz);
      const bx = dx/len, bz = dz/len, dir = Math.atan2(bx,-bz)*180/Math.PI;
      const place = (sid,ox,oz,nx,nz) => {
        for (const off of [.65,1.2,1.9,2.6]) {
          const px = ox+nx*off, pz = oz+nz*off;
          if (!clear(px,pz)) continue;
          if (boards.some(b=>Math.hypot(px-b.x,pz-b.z)<2) || added.some(b=>Math.hypot(px-b.x,pz-b.z)<5)) return;
          added.push({ k:'sign',sid,x:px,z:pz,dir,prov:'inferred' });
          return;
        }
      };
      const back = Math.min(len,ring.half+6);
      place('mandatory.roundabout',x+bx*back+bz*r.w/2,z+bz*back-bx*r.w/2,bz,-bx);
      // At tangential joins a keep-right disc would face along the ring.
      if (bx*ring.tz-bz*ring.tx < -.42)
        place('mandatory.keep-right',x+ring.tz*ring.half,z-ring.tx*ring.half,ring.tz,-ring.tx);
    }
  }
  return added;
}
