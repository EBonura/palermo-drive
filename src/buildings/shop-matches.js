// Match OSM shop points to a single nearby facade. Use existing atlas
// layers only. The four pwg variants follow atlas-layers.js's PWG order.
const trades = new Map(Object.entries({
  optician: 'pwg_0', clothes: 'pwg_1', hairdresser: 'pwg_2', florist: 'pwg_3',
  bakery: 'g_pane', tobacco: 'g_tabacchi', greengrocer: 'g_bottega',
  butcher: 'g_mk_b', seafood: 'g_mk_c', vacant: 'g_shop_s',
  tailor: 'g_shop_o', wine: 'pw_shop',
}));

// Index just the shop points, once per tile across the base and detail
// passes. The index is discarded after matching. A weak key lets the
// building matches disappear with their tile on eviction.
const tiles = new WeakMap();
const CELL = 16, RANGE = 3, GAP = 1, PAD = RANGE + GAP;
function matchTile(data) {
  const matched = new Map(), grid = new Map(), shops = [];
  for (const item of data.props?.items || []) {
    if (item.k !== 'shop') continue;
    const lay = trades.get(item.shop);
    if (!lay) continue;
    const { x, z } = item;
    const key = Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
    let cell = grid.get(key);
    if (!cell) grid.set(key, cell = []);
    const shop = { x, z, lay, best: Infinity, second: Infinity };
    shops.push(shop);
    cell.push(shop);
  }
  if (!shops.length) return matched;
  for (const b of data.buildings) {
    const p = b.p;
    for (let j = 0; j < p.length; j += 2) {
      const k = (j + 2) % p.length;
      const x = p[j], z = p[j + 1], X = p[k], Z = p[k + 1];
      const dx = X - x, dz = Z - z, len2 = dx * dx + dz * dz;
      if (len2 < 9) continue;
      const i1 = Math.floor((Math.max(x, X) + PAD) / CELL);
      const h1 = Math.floor((Math.max(z, Z) + PAD) / CELL);
      for (let i = Math.floor((Math.min(x, X) - PAD) / CELL); i <= i1; i++) {
        for (let h = Math.floor((Math.min(z, Z) - PAD) / CELL); h <= h1; h++) {
          const cell = grid.get(i * 65536 + h);
          if (!cell) continue;
          for (const s of cell) {
            const u = s.x - x, v = s.z - z;
            const t = (u * dx + v * dz) / len2;
            if (t < .05 || t > .95) continue;
            const d = Math.abs(u * dz - v * dx) / Math.sqrt(len2);
            if (d < s.best) {
              s.second = s.best;
              s.best = d;
              s.edge = j;
              s.t = t;
              s.building = b;
            } else if (d < s.second) s.second = d;
          }
        }
      }
    }
  }
  for (const s of shops) {
    const b = s.building;
    if (s.best > RANGE || s.second - s.best < GAP || b.split || b.yb) continue;
    let matches = matched.get(b);
    if (!matches) matched.set(b, matches = []);
    matches.push({ edge: s.edge, t: s.t, lay: s.lay });
  }
  return matched;
}

// The binary build resolves points while baking each tile. Attach the result
// directly to its building so eviction, winding and ordering need no id table.
// Unpacked development maps still use the identical matcher lazily.
export function bakeShopFronts(data) {
  for (const [building, matches] of matchTile(data)) building.shopFronts = matches;
  data.shopsBaked = true;
}

// Only an exact contour edge can claim a point. Winding may be reversed
// when the renderer normalises the footprint.
export function shopsOnWall(data, building, ax, az, bx, bz) {
  if (!building || building.split || building.yb || !data.props) return null;
  let matches = building.shopFronts;
  if (!data.shopsBaked) {
    let tile = tiles.get(data);
    if (!tile) tiles.set(data, tile = matchTile(data));
    matches = tile.get(building);
  }
  if (!matches) return null;
  const p = building.p;
  let result = null;
  for (const { edge: j, t, lay } of matches) {
    const k = (j + 2) % p.length;
    const forward = p[j] === ax && p[j + 1] === az && p[k] === bx && p[k + 1] === bz;
    if (!forward && !(p[j] === bx && p[j + 1] === bz && p[k] === ax && p[k + 1] === az)) continue;
    (result ||= []).push({ t: forward ? t : 1 - t, lay });
  }
  return result && result.sort((a, b) => a.t - b.t);
}
