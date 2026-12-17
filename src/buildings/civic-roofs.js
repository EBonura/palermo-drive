// Orthophoto-only sites. Keep the surveyed footprint, splits and courtyard holes.
// Stripes are [count, length share, width share, colour, transverse].
export const civicRoofs = {
  'w44331824': { tint: '#f3eedf', stripes: [8, 0.62, 0.48, '#475562', true] },
  'w44331869': { tint: '#faf6e9', stripes: [1, 0.7, 0.14, '#475562', false] },
  'w143741768': { tiled: true },
  'w245494195': { tiled: true },
  'r3706610.0': { tint: '#fffdf7' },
  'w82216878': { tint: '#d9c7b4', stripes: [2, 0.32, 0.21, '#af8975', false] },
  'w278475128': { tint: '#ffffff' },
  'w34356894': { tint: '#fff9e9', stripes: [1, 0.65, 0.17, '#475562', false] },
  'r324777.0': { tint: '#d4cdbd', stripes: [2, 0.82, 0.12, '#475562', false] },
  'r324780.0': { tint: '#e9e3d8', stripes: [3, 0.66, 0.09, '#475562', false] },
  'w44335413': { tiled: true },
  'w44335414': { tint: '#faf3e7' },
  'w44335418': { tint: '#b6b4ad', stripes: [3, 0.88, 0.16, '#87857f', false] },
  'w44335419': { tint: '#faf6ec' },
  'w44335431': { tint: '#fffaf1', stripes: [1, 0.24, 0.24, '#b75443', false] },
  'w44335467': { tint: '#e3d9c5' },
  'r324440.0': { tint: '#e4dcca', stripes: [1, 0.87, 0.06, '#475562', false] },
  'r15682152.0': { tint: '#fffff8', stripes: [9, 0.66, 0.48, '#475562', true] },
  'r324778.0': { tint: '#d9d0bf', stripes: [2, 0.84, 0.1, '#475562', false] },
  'w191810313': { tint: '#e9d5b8', stripes: [1, 0.72, 0.05, '#a28872', false] },
  'w278477251': { tint: '#e6d8c0' },
  'w191810306': { tint: '#f9ebdb' },
  'w335336846': { tiled: true },
  'w1359007929': { tiled: true },
  'w24818426': { tint: '#d48966', stripes: [1, 0.35, 0.78, '#ede0ce', false] },
  'w44331834': { tint: '#fff6e6', stripes: [8, 0.72, 0.51, '#475562', true] },
  'w279328543': { tiled: true },
};

// Use the longest edge as the local axis. Each mark is a single quad in the
// existing roof buffer. Reject marks crossing the edge or a courtyard.
export function roofStripes(B, outer, holes, y, gb, layer, contains) {
  const [n, length, width, color, transverse] = B.civicRoof.stripes;
  let span = 0, ux = 0, uz = 0;
  for (let i = 0; i < outer.length; ++i) {
    const [x, z] = outer[i], [X, Z] = outer[(i + 1) % outer.length];
    const d = Math.hypot(X - x, Z - z);
    if (d > span) { span = d; ux = (X - x) / d; uz = (Z - z) / d; }
  }
  if (span < 6) return;
  if (ux < 0) { ux *= -1; uz *= -1; }
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of outer) {
    const u = ux*x + uz*z, v = ux*z - uz*x;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u);
    v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const du = u1-u0, dv = v1-v0;
  if (dv < 3 || du < 5) return;
  const col = B.roofCol.clone().set(color);
  const at = (u,v) => [u*ux-v*uz, y+.055, u*uz+v*ux, u, v, 1];
  const inside = ([x,,z]) => contains(outer,x,z) && !holes.some(h => contains(h,x,z));
  for (let i = 0; i < n; i++) {
    const offset = ((i+.5)/n-.5)*.82;
    const u = u0 + du*(.5 + (transverse ? offset : 0));
    const v = v0 + dv*(.5 + (transverse ? 0 : offset) - (color === '#b75443' ? .18 : 0));
    const a = du*(transverse ? width/n : length)/2;
    const b = dv*(transverse ? length : width)/2;
    const pts = [at(u-a,v-b), at(u-a,v+b), at(u+a,v+b), at(u+a,v-b)];
    if (pts.every(inside) && inside(at(u,v)) && inside(at(u-a,v)) && inside(at(u+a,v)) &&
        inside(at(u,v-b)) && inside(at(u,v+b))) gb.q(...pts,0,1,0,layer,col);
  }
}
