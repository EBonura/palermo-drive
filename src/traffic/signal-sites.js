// Traffic signals: which road legs each mapped signal (OpenStreetMap highway=traffic_signals, props k 'signal') governs and what light each leg sees at any moment.
// Owned by the traffic work. Everything is a pure function of the tile's roads, the signal's own position and a wall clock, so the heads (src/props/props.js) and the
// cars (src/traffic/traffic.js) agree without talking to each other, and so do two players: the clock is shared with moving shops, nothing is sent between them.
//
// The plan is a design value, not data (the tiles only say where a signal stands): a junction runs two phases, one for the legs along its main road and one for the
// rest, each with a green, an amber and an all-red gap, and every signal starts at an offset of its own so the whole city does not change at once. A signal that has
// no cross road to stop (a pedestrian crossing in the middle of a road) is green for the cars most of the time and red for the walkers' turn.
// seconds. Two-phase junction: [0, G) green for group 0, then A amber, then R all red, and the same again for group 1 (cycle 2 * (G + A + R)).
export const PLAN = { G: 20, A: 3, R: 2, crossCycle: 40, crossGreen: 28 };
export const STOP_BACK = 6.5;   // m before the signal's node where the stop line is painted (src/roads/streets.js) and the pole stands a metre beyond it
const CLUSTER = 35;             // m: signals this close belong to one junction
const SNAP = 3;                 // m: a signal further than this from every road vertex does not stand at a junction, so it governs nothing
const RANK = { trunk: 5, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 2, trunk_link: 4, primary_link: 4, secondary_link: 3, tertiary_link: 3 };   // the roads cars queue on (no service roads, alleys or pedestrian streets)

const hash01 = (x, z) => ((Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663)) >>> 0) % 10007 / 10007;

// The signals of one tile: roads = tile roads[], items = props items (k 'signal' ones are used).
// Returns [{ x, z (the junction vertex), ix, iz (the mapped position), off (clock offset, 0..1), cross (nothing to stop but one axis), legs: [{ ax, az (unit, away from the
// junction), pts (the road's own line away from it), inb (cars arrive along it), g (phase group), w (road width), k (class), ow (one-way), rank }] }].
export function signalSites(roads, items) {
  const out = [], seen = new Set();
  for (const it of items) {
    if (it.k !== 'signal') continue;
    let bx = 0, bz = 0, bd = SNAP * SNAP, found = false;
    for (const r of roads) {
      if (!RANK[r.k] || r.tn || r.br) continue;
      const p = r.p;
      for (let i = 0; i + 1 < p.length; i += 2) { const d = (p[i] - it.x) * (p[i] - it.x) + (p[i + 1] - it.z) * (p[i + 1] - it.z); if (d < bd) { bd = d; bx = p[i]; bz = p[i + 1]; found = true; } }
    }
    if (!found) continue;
    const key = Math.round(bx * 2) + ',' + Math.round(bz * 2); if (seen.has(key)) continue; seen.add(key);
    const legs = [];
    for (const r of roads) {
      if (!RANK[r.k] || r.tn || r.br) continue;
      const p = r.p, n = p.length;
      for (let i = 0; i + 1 < n; i += 2) {
        if (Math.abs(p[i] - bx) > 0.35 || Math.abs(p[i + 1] - bz) > 0.35) continue;
        const add = (step, inb) => {   // step -2 / +2: along the road towards the start / the end; pts: the road's own line away from the junction for the first 30 m
          const dx = p[i + step] - bx, dz = p[i + step + 1] - bz, l = Math.sqrt(dx * dx + dz * dz); if (l < 0.5) return;
          const pts = [bx, bz]; let run = 0;
          for (let j = i + step; j >= 0 && j + 1 < n && run < 30; j += step) { pts.push(p[j], p[j + 1]); run += Math.hypot(pts[pts.length - 2] - pts[pts.length - 4], pts[pts.length - 1] - pts[pts.length - 3]); }
          legs.push({ ax: dx / l, az: dz / l, inb, g: 0, w: r.w || 4, k: r.k, ow: !!r.o, rank: RANK[r.k], pts });
        };
        if (i >= 2) add(-2, r.o !== -1);   // towards the previous vertex: cars come from there when the road runs forward (o 1) or both ways
        if (i + 3 < n) add(2, r.o !== 1);
      }
    }
    if (!legs.some(l => l.inb)) continue;
    out.push({ x: bx, z: bz, ix: it.x, iz: it.z, off: 0, cross: false, legs });
  }
  // A big junction is often mapped as several signals a few metres apart (one per arm, or per carriageway): they share one clock and one reference axis (the widest
  // road of the lot), or the phases of its arms would disagree. A site with no cross road of its own then simply takes the phase of its road.
  const par = out.map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) if (Math.hypot(out[i].x - out[j].x, out[i].z - out[j].z) < CLUSTER) par[find(j)] = find(i);
  const groups = new Map(); out.forEach((st, i) => { const r = find(i); (groups.get(r) || groups.set(r, []).get(r)).push(st); });
  for (const sites of groups.values()) {
    let ref = null, first = sites[0];
    for (const st of sites) {
      if (st.ix < first.ix || (st.ix === first.ix && st.iz < first.iz)) first = st;
      for (const l of st.legs) if (!ref || l.rank * 100 + l.w > ref.rank * 100 + ref.w) ref = l;
    }
    const off = hash01(first.ix, first.iz);
    let cross = true;
    for (const st of sites) for (const l of st.legs) { l.g = Math.abs(l.ax * ref.ax + l.az * ref.az) >= 0.7071 ? 0 : 1; if (l.inb && l.g === 1) cross = false; }   // within 45 degrees of the main road's line: its phase
    for (const st of sites) { st.off = off; st.cross = cross; }
  }
  return out;
}
