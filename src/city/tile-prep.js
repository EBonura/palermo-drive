// Ground tint grids contain two hex digits per cell. Unrecognised
// characters and missing cells decode to zero, as in the Uint8Array
// conversion of a failed parseInt. The two grids are 25×25 cells each.
const HEX = new Uint8Array(128);
for (let i = 0; i < 10; i++) HEX[48 + i] = i;
for (let i = 0; i < 6; i++) HEX[65 + i] = HEX[97 + i] = i + 10;
export function decodeTint(str) {
  if (!str) return null;
  // 27 x 27 cells: the tile's 25 x 25 and a ring of its neighbours' (tools/build/tint-ring.mjs). A tile straight from world/tiles has no ring: its own border cells stand in.
  const a = new Uint8Array(1458), ring = str.length === 1458;
  for (let j = 0, o = 0; j < 27; j++) for (let i = 0; i < 27; i++) {
    const k = ring ? o : (Math.max(0, Math.min(24, j - 1)) * 25 + Math.max(0, Math.min(24, i - 1))) * 2;
    a[o++] = HEX[str.charCodeAt(k)]; a[o++] = HEX[str.charCodeAt(k + 1)];
  }
  return a;
}

const corner = (p, i) => Math.round(p[i] * 10) * 1e6 + Math.round(p[i+1] * 10);
function corners(p) {
  const c = [];
  for (let i = 0; i < p.length; i += 2) c.push(corner(p,i));
  return c.sort((x, y) => x - y);
}

// The same hash whatever corner the ring starts from. Pack height
// into the low 16 bits without coercing the 48-bit key to int32. Keep
// unusually tall / negative heights distinct too.
function key(b) {
  let h = b.p.length;
  for (let i = 0; i < b.p.length; i += 2) {
    h = (h + Math.imul(Math.round(b.p[i] * 10) ^ Math.imul(Math.round(b.p[i + 1] * 10), 0x85ebca6b), 0x9e3779b1)) >>> 0;
  }
  const height = Math.round(b.h || 0);
  return height >= 0 && height < 65536 ? h * 65536 + height : h + ':' + height;
}

// South side of Piazza Marina, beside Palazzo Fatta. Two relations trace
// the same 64 edges at slightly different heights. Each lists different
// courtyards. Keep the taller shell and cut all six holes in its roof.
// Leave a later survey alone if its outlines or structure have changed.
export function mergeMarinaBlock(buildings) {
  const main = buildings.find(b => b.id === 'r20450443.0');
  const other = buildings.find(b => b.id === 'r20450444.0');
  if (!main || !other || main.split || other.split || main.yb || other.yb ||
      main.parts || other.parts || main.h < other.h ||
      main.holes?.length !== 5 || other.holes?.length !== 1 ||
      main.p.length !== 128 || main.p.length !== other.p.length ||
      !main.p.every((v, i) => v === other.p[i])) return;
  main.holes = main.holes.concat(other.holes);
  buildings.splice(buildings.indexOf(other), 1);
}

// Some footprints come twice in the map data (two OSM ways for one building: the same corners and height, often starting from another corner):
// drawn twice, every wall of the pair fights for the same pixels and flickers. The richer copy (more fields: type, levels) stays.
export function dropTwins(d) {
  const B = d.buildings; if (!B || B.length < 2) return;
  const seen = new Map(); let drop = null;
  for (let i = 0; i < B.length; i++) {
    const k = key(B[i]), j = seen.get(k);
    if (j === undefined) { seen.set(k, i); continue; }
    const ca = corners(B[j].p), cb = corners(B[i].p); if (ca.some((v, q) => v !== cb[q])) continue;   // a hash collision, not a twin
    const keepB = Object.keys(B[i]).length > Object.keys(B[j]).length;
    (drop = drop || new Set()).add(keepB ? j : i); if (keepB) seen.set(k, i);
  }
  if (drop) d.buildings = B.filter((_, i) => !drop.has(i));
  // A split building whose parts repeat one outline (levels stacked in the map data with no base height: every copy is drawn from the ground,
  // so the copies' facades fight along the whole front, Via Altarello): one part per outline, the tallest.
  const partHashes = new Set();
  for (const b of d.buildings) {
    if (!b.split || !b.parts || b.parts.length < 2) continue;
    // Equal sorted outlines necessarily have the same sum of hashed
    // corners. Only sort and stringify a building's parts on a repeat.
    partHashes.clear();
    let repeat = false;
    for (const q of b.parts) {
      const p = q[0];
      let hash = p.length;
      for (let i = 0; i < p.length; i += 2) {
        const n = corner(p, i);
        hash = (hash + Math.imul(n ^ (n >>> 16), 0x9e3779b1)) | 0;
      }
      if (partHashes.has(hash)) { repeat = true; break; }
      partHashes.add(hash);
    }
    if (!repeat) continue;
    const best = new Map();
    for (const q of b.parts) { const k = corners(q[0]).join(','), o = best.get(k); if (!o || q[1] > o[1]) best.set(k, q); }
    if (best.size < b.parts.length) b.parts = b.parts.filter(q => best.get(corners(q[0]).join(',')) === q);
  }
}
