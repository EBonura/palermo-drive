// Both mapped centre lines and tracks entering from neighbouring tiles.
// Thousands of grass cards per tile can ask, so bin the segments once.
// A 6 m margin includes the bed (1.5 m either side, tram-track.js) and
// half of even the tallest rotating plant card. Keep the actual distance
// test tight so small tufts on the verge survive.
const PAD = 6, CELL = 25;
const key = (i, j) => i * 4096 + j;
export function tramClearance({ tram, x0, x1, z0, z1 }) {
  if (!tram?.length) return null;
  const cells = new Map();
  for (const p of tram) for (let i = 0; i + 3 < p.length; i += 2) {
    const x = p[i], z = p[i+1], u = p[i+2], v = p[i+3];
    const l = Math.min(x,u) - PAD, r = Math.max(x,u) + PAD;
    const t = Math.min(z,v) - PAD, b = Math.max(z,v) + PAD;
    if (l >= x1 || r <= x0 || t >= z1 || b <= z0) continue;
    const dx = u-x, dz = v-z;
    const segment = { x, z, dx, dz, length2: dx*dx + dz*dz || 1 };
    for (let a = Math.floor(l/CELL); a <= Math.floor(r/CELL); a++) {
      for (let c = Math.floor(t/CELL); c <= Math.floor(b/CELL); c++) {
        const k = key(a,c);
        let list = cells.get(k);
        if (!list) cells.set(k, list = []);
        list.push(segment);
      }
    }
  }
  if (!cells.size) return null;
  return (x, z, clearance = 2.4) => {
    const list = cells.get(key(Math.floor(x/CELL), Math.floor(z/CELL)));
    if (!list) return false;
    for (const s of list) {
      const a = x-s.x, b = z-s.z;
      const t = Math.max(0, Math.min(1, (a*s.dx + b*s.dz)/s.length2));
      const dx = a-s.dx*t, dz = b-s.dz*t;
      if (dx*dx + dz*dz < clearance*clearance) return true;
    }
    return false;
  };
}
