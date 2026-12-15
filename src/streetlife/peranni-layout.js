// Piazza Domenico Peranni, way 40631060. Metres from Corso Alberto Amedeo,
// measured along the same centreline as src/roads/peranni-asphalt.js.
// Leave breaks at the existing orange, ficus, tree pits and the steep east end.
const length = Math.hypot(137.8, 51.1), tx = 137.8 / length, tz = -51.1 / length;
const rows = [
  [-1, [20,26,32,38,44, 53,59,65, 83,89,95, 104,110]],
  [ 1, [18,24,30, 39,45, 61, 78,84,90, 101,107,113]],
];
const enabled = typeof location === 'undefined' || new URLSearchParams(location.search).get('markets') !== '0';
export const peranni = enabled ? rows.flatMap(([side, positions]) => positions.map((u,i) => {
  const v = side * (5.95 + .32 * Math.cos(u)), x = -809.6 + tx*u - tz*v, z = 125.5 + tz*u + tx*v;
  const cos = -tx*side, sin = tz*side; // front faces +Z in booth space
  const at = (a,b) => [x + cos*a + sin*b, z - sin*a + cos*b];
  const w = 2.56 + .16 * Math.sin(u), h = 3.1 + .12 * Math.sin(u*.44);
  const ring = [...at(-w,-2), ...at(w,-2), ...at(w,2.48), ...at(-w,2.48)];
  const end = !(positions[i+1]-u<=6 && u-positions[i-1]<=6);
  return { x,z,cos,sin,w,h,ring,at,end,kind:(i+(side>0?2:0))%4 };
})) : [];
