// The Costa Sud, from Romagnolo to Acqua dei Corsari and Ficarazzi, is not a resort: the Esri aerial shows bare tan ground, stones, dry scrub and dirt tracks between Via Messina Marine
// and the sea, with a boat yard at Bandita. OSM tags those strips as beach (sand) and park (green), which draws cream resort sand with umbrellas and bathers (pedestrians.js and props.js
// read streets.sand) and striped lawn. A tile of the south-east shore gets those polygons moved to the dry-ground layers once, when it is loaded:
//   streets.sand are dropped (no umbrellas, no sunbeds, no bathers: nothing sees a beach any more) and areas 'sand' become 'dirt' (tan stony ground)
//   streets.green are dropped east of x 2300 (Foro Italico and the Sant'Erasmo park stay lawn) and areas 'green' become 'scrub' (dry khaki scrub)
// Only polygons whose centre is on the sea side of Via Messina Marine (the line below, plus a margin) and east of x 1700 are touched, so Mondello, Sferracavallo, Arenella and the rest are not.
// To re-apply after a bake: nothing to do, it runs on the loaded data; the tile files are not patched.
const ROAD = [[1700, 870], [2049, 1000], [3000, 1458], [3956, 1891], [4903, 2015], [5956, 2146], [6672, 2427], [7500, 2788], [8300, 3100]];   // Via Messina Marine, from its OSM centre line
const roadZ = (x) => { for (let i = 0; i < ROAD.length - 1; i++) if (x <= ROAD[i + 1][0]) { const [a, b] = [ROAD[i], ROAD[i + 1]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return 1e9; };
const onShore = (x, z) => x > 1700 && x < 8300 && z < roadZ(x) + 15;
const ctr = (r) => { let x = 0, z = 0, n = r.length / 2; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } return [x / n, z / n]; };
export function roughShore(d) {
  const st = d.streets; if (!st) return;
  const first = (st.sand && st.sand[0]) || (st.green && st.green[0]) || (d.areas && d.areas[0] && d.areas[0].p); if (!first) return;
  const move = (from, minX) => {
    if (!st[from]?.length) return;
    const keep = [], go = [];
    for (const p of st[from]) { const [x, z] = ctr(p[0] || p); (x > minX && onShore(x, z) ? go : keep).push(p); }
    if (go.length) st[from] = keep;   // dropped: the terrain's own colour (areas below) shows, with its stone and scrub detail, instead of a flat slab
  };
  move('sand', 1700); move('green', 2300);
  for (const a of d.areas || []) {
    if (a.k !== 'sand' && a.k !== 'green') continue;
    const p = a.p && (Array.isArray(a.p[0]) ? a.p[0] : a.p); if (!p) continue;
    const [x, z] = ctr(p); if (!(x > (a.k === 'sand' ? 1700 : 2300) && onShore(x, z))) continue;
    if (a.k === 'sand') { a.k = 'dirt'; a.shore = 1; } else a.k = 'scrub';   // shore: stays tan ground whatever the yards say (world.js, t.tint)
  }
}
