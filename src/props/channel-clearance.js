// Test trunk centres against the mapped channel, including near a tile
// boundary. Most tiles have no river at all. Reject whole lines before
// walking individual segments on the few tiles that do.
export function channelClearance(tile) {
  const lines = [];
  for (const {rv,rw} of tile?.structs || []) {
    if (!rv || !(rw > 0)) continue;
    const radius = rw * .4;
    for (const p of rv) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < p.length; i += 2) {
        x0 = Math.min(x0,p[i]); x1 = Math.max(x1,p[i]);
        z0 = Math.min(z0,p[i+1]); z1 = Math.max(z1,p[i+1]);
      }
      lines.push({p,x0:x0-radius,x1:x1+radius,z0:z0-radius,z1:z1+radius,r2:radius*radius});
    }
  }
  if (!lines.length) return null;
  return (x,z) => {
    for (const {p,x0,x1,z0,z1,r2} of lines) {
      if (x<x0 || x>x1 || z<z0 || z>z1) continue;
      for (let i=2; i<p.length; i+=2) {
        const ax=p[i-2], az=p[i-1], dx=p[i]-ax, dz=p[i+1]-az;
        const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
        if ((x-ax-t*dx)**2 + (z-az-t*dz)**2 < r2) return true;
      }
    }
    return false;
  };
}
