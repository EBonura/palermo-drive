// Offline only. Intersect a cross-section every 50 cm with nearby facade
// segments. Allow a driver to move off the centreline on an asymmetric road.
export function clearanceFor(buildings) {
  const grid = new Map(), cell = v => Math.floor(v / 16);
  for (const rings of buildings.values()) for (const p of rings) {
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const x = p[j], z = p[j+1], u = p[i], v = p[i+1];
      const wall = [x,z,u,v];
      for (let a = cell(Math.min(x,u)-5); a <= cell(Math.max(x,u)+5); a++)
        for (let b = cell(Math.min(z,v)-5); b <= cell(Math.max(z,v)+5); b++) {
          const key = a * 100003 + b;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(wall);
        }
    }
  }
  return ([x,z], [u,v], road) => {
    let width = Math.min(10, road.w || 8);
    if (road.br || road.tn) return width;
    const len = Math.hypot(u-x,v-z), steps = Math.ceil(len * 2);
    const dx = (u-x)/len, dz = (v-z)/len;
    for (let k = 0; k <= steps; k++) {
      const px = x + (u-x)*k/steps, pz = z + (v-z)*k/steps;
      const walls = grid.get(cell(px)*100003 + cell(pz));
      if (!walls) continue;
      let left = 5, right = 5;
      for (const [ax,az,bx,bz] of walls) {
        const a = (ax-px)*dx + (az-pz)*dz, b = (bx-px)*dx + (bz-pz)*dz;
        if ((a > 0) === (b > 0)) continue;
        const t = a / (a-b);
        const side = (az-pz+(bz-az)*t)*dx - (ax-px+(bx-ax)*t)*dz;
        if (side < 0) left = Math.min(left,-side);
        else right = Math.min(right,side);
      }
      width = Math.min(width, left+right);
    }
    return width;
  };
}
