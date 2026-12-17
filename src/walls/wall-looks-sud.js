// Outskirts, lane sud (12 Dec): walls on the Brasca and Monreale roads, from Mapillary 1169766067131224, 994961141310744 (Via Brasca, both sides: tufa ashlar in big courses, pale grey-tan, about 3 m, wire above),
// 2073377076136644 (Via Bonagia: the same stone, lower, hedge on top; not traced: the side is not certain).
export const GROVE_TUFA = { h: 3.0, th: 0.5, ly: 'r', col: '#f2eee2', coping: '#a9a392' };
// Circonvallazione di Monreale (Mapillary 2860635084252404, 800912707477170, 183118380347273: a pale grey cast concrete wall about 1.3 m, graffiti, a rendered top faced with white rubble in places,
// a wire mesh and oleanders behind it).
export const MON_WALL = { h: 1.3, th: 0.35, ly: 'j', col: '#d6d3c8', rail: { s: 2, h: 1.0 } };
// Walls that the survey never mapped, traced as offsets of the road line (about 4.6 m from the centre on Via Brasca, 6.5 m on the Monreale road), with gaps at side roads, drives and buildings
// (the tools are outskirts/sud/sw/genextra.py). addExtraWalls drops the survey's own pieces that lie on a traced line and adds the traced ones; called from buildFences (src/walls/fences.js).
export const EXTRA = [
  { name: 'Via Brasca grove wall', look: GROVE_TUFA, line: [1908.1, 3059.4, 1903.6, 3064.0, 1899.2, 3068.5, 1894.7, 3073.1, 1890.2, 3077.6, 1885.6, 3082.3] },
  { name: 'Via Brasca grove wall', look: GROVE_TUFA, line: [1876.4, 3090.8, 1871.8, 3095.0, 1867.1, 3099.2, 1862.5, 3103.4, 1857.9, 3107.7, 1853.3, 3111.9, 1848.7, 3116.1, 1844.0, 3120.4, 1839.4, 3124.6, 1834.8, 3128.8, 1830.2, 3133.1, 1825.6, 3137.3, 1820.9, 3141.5, 1816.3, 3145.8, 1811.8, 3149.9, 1807.5, 3154.2, 1803.2, 3158.4, 1798.9, 3162.7, 1794.6, 3167.0, 1790.2, 3171.3, 1785.9, 3175.6, 1781.6, 3179.9, 1777.3, 3184.2, 1772.9, 3188.5, 1768.6, 3192.8, 1764.3, 3197.1, 1760.0, 3201.4, 1755.7, 3205.7, 1751.2, 3210.1, 1746.5, 3214.5, 1741.7, 3219.0, 1737.0, 3223.4, 1732.2, 3227.9, 1727.5, 3232.4, 1722.7, 3236.8, 1718.0, 3241.3, 1713.2, 3245.8] },
  { name: 'Via Brasca grove wall', look: GROVE_TUFA, line: [1694.3, 3263.6, 1689.6, 3268.0, 1684.9, 3272.4, 1680.1, 3277.0, 1674.1, 3282.1, 1668.1, 3287.1, 1661.9, 3292.3, 1655.7, 3297.2, 1649.4, 3302.1] },
  { name: 'Via Brasca grove wall', look: GROVE_TUFA, line: [1638.1, 3310.6, 1633.1, 3314.2, 1628.2, 3317.9, 1623.2, 3321.5, 1618.3, 3325.1, 1613.2, 3328.8, 1608.1, 3332.4, 1603.0, 3336.0, 1597.8, 3339.6, 1592.7, 3343.2, 1587.5, 3346.8, 1582.4, 3350.4, 1577.2, 3354.0, 1572.1, 3357.6, 1567.0, 3361.2, 1561.8, 3364.8, 1556.7, 3368.4, 1551.5, 3372.1, 1546.4, 3375.7, 1541.3, 3379.2, 1535.8, 3383.2, 1530.3, 3387.2, 1524.8, 3391.2, 1519.2, 3395.2, 1513.7, 3399.2, 1508.2, 3403.1] },
  { name: 'Via Brasca grove wall', look: GROVE_TUFA, line: [1486.7, 3418.5, 1481.4, 3422.2, 1476.1, 3425.9, 1470.8, 3429.5, 1465.6, 3433.2, 1460.3, 3436.9, 1455.0, 3440.5, 1449.7, 3444.2, 1444.4, 3447.8, 1439.1, 3451.5, 1433.8, 3455.2, 1428.5, 3458.8, 1423.9, 3461.9, 1419.5, 3466.4, 1415.1, 3470.9, 1410.8, 3475.3] },
  { name: 'Via Brasca grove wall', look: GROVE_TUFA, line: [1910.5, 3043.9, 1906.0, 3048.4, 1901.5, 3053.0, 1897.1, 3057.5, 1892.6, 3062.1, 1888.1, 3066.6, 1883.7, 3071.1, 1879.4, 3075.5, 1874.8, 3079.7, 1870.2, 3084.0, 1865.5, 3088.2, 1860.9, 3092.4, 1856.3, 3096.7, 1851.7, 3100.9, 1847.1, 3105.1, 1842.4, 3109.4, 1837.8, 3113.6, 1833.2, 3117.8, 1828.6, 3122.1, 1824.0, 3126.3, 1819.3, 3130.5, 1814.7, 3134.7, 1810.1, 3139.0, 1805.4, 3143.3, 1801.0, 3147.6, 1796.7, 3151.9, 1792.4, 3156.2, 1788.1, 3160.5, 1783.8, 3164.8, 1779.4, 3169.1, 1775.1, 3173.4] },
  { name: 'Via Brasca grove wall', look: GROVE_TUFA, line: [1740.2, 3207.8, 1735.4, 3212.3, 1730.7, 3216.7, 1725.9, 3221.2, 1721.2, 3225.7, 1716.4, 3230.1, 1711.7, 3234.6, 1706.9, 3239.1, 1702.2, 3243.5, 1697.4, 3248.0, 1692.6, 3252.5, 1688.0, 3256.9, 1683.3, 3261.3, 1678.6, 3265.7, 1674.1, 3270.0, 1668.1, 3275.1, 1662.1, 3280.1, 1656.3, 3285.1, 1650.0, 3289.9, 1643.7, 3294.8] },
  { name: 'Via Brasca grove wall', look: GROVE_TUFA, line: [1632.6, 3303.2, 1627.7, 3306.8, 1622.7, 3310.4] },
  { name: 'Via Brasca grove wall', look: GROVE_TUFA, line: [1546.2, 3364.5, 1541.1, 3368.1, 1535.9, 3371.8, 1530.4, 3375.8, 1524.9, 3379.7, 1519.4, 3383.7, 1513.8, 3387.7, 1508.3, 3391.7, 1502.8, 3395.7] },
  { name: 'Via Brasca grove wall', look: GROVE_TUFA, line: [1486.8, 3407.3, 1481.5, 3411.0, 1476.2, 3414.6, 1470.9, 3418.3, 1465.6, 3422.0, 1460.3, 3425.6, 1455.0, 3429.3, 1449.7, 3432.9, 1444.4, 3436.6, 1439.2, 3440.3, 1433.9, 3443.9, 1428.6, 3447.6, 1423.3, 3451.3, 1417.3, 3455.5, 1412.9, 3460.0, 1408.6, 3464.4] },
  { name: 'Monreale road wall', look: MON_WALL, line: [-5128.1, 3015.6, -5124.6, 3009.3, -5121.1, 3003.1] },
  { name: 'Monreale road wall', look: MON_WALL, line: [-5004.0, 2850.1, -5003.0, 2849.3, -4997.4, 2845.1, -4991.9, 2840.9, -4986.2, 2836.6, -4981.3, 2833.0, -4976.3, 2829.4, -4971.3, 2825.8] },
  { name: 'Monreale road wall', look: MON_WALL, line: [-4950.5, 2811.9, -4945.4, 2808.6, -4940.2, 2805.3, -4935.2, 2802.0] },
  { name: 'Monreale road wall', look: MON_WALL, line: [-4918.7, 2790.8, -4913.6, 2787.4, -4908.5, 2783.9, -4903.4, 2780.4, -4898.3, 2776.9, -4893.2, 2773.4, -4887.8, 2769.8, -4882.5, 2766.1, -4877.2, 2762.4, -4871.8, 2758.8, -4866.5, 2755.1, -4861.1, 2751.4, -4855.1, 2747.3, -4849.0, 2743.3, -4843.0, 2739.2, -4837.5, 2735.7, -4831.7, 2730.7, -4826.3, 2726.2, -4820.4, 2719.9, -4815.4, 2714.7, -4810.9, 2707.2, -4806.8, 2700.2, -4803.4, 2693.2, -4800.0, 2686.2, -4797.0, 2680.2, -4795.3, 2674.3, -4793.6, 2668.4, -4791.8, 2662.5, -4790.1, 2656.6, -4788.4, 2651.1, -4786.7, 2644.1, -4785.1, 2637.2, -4783.4, 2630.2] },
  { name: 'Monreale road wall', look: MON_WALL, line: [-4778.1, 2606.3, -4777.0, 2600.1, -4776.0, 2593.8, -4774.9, 2587.6, -4773.8, 2581.3] },
  { name: 'Monreale road wall', look: MON_WALL, line: [-5117.6, 2996.8, -5115.4, 2992.9, -5112.3, 2987.5, -5109.3, 2982.1, -5106.3, 2976.6, -5103.2, 2971.2, -5100.2, 2965.8, -5097.1, 2960.4, -5094.1, 2954.9, -5091.0, 2949.3, -5087.6, 2943.7, -5084.2, 2938.0, -5080.8, 2932.4, -5077.0, 2926.3, -5073.0, 2920.7, -5068.9, 2915.2, -5064.8, 2909.6, -5060.8, 2904.1, -5056.7, 2898.5, -5052.0, 2892.2, -5047.4, 2887.7, -5042.8, 2883.1, -5038.0, 2878.3, -5032.4, 2873.4, -5026.7, 2868.4, -5020.8, 2863.2, -5015.2, 2858.8, -5009.6, 2854.4] },
];
import { MESSINA_RAILS } from './wall-looks-messina.js';
import { MONREALE_PARAPETS } from './wall-looks-monreale.js';
// the valley side of the Monreale road: a low concrete parapet of about 0.9 m (Mapillary 196714472295072, 327302878798436, 311612850560959)
const PARAPET = { h: 0.9, th: 0.35, ly: 'j', col: '#d2cfc5', coping: '#b9b5a8' };
function segd(ax, az, bx, bz, x, z) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)); return Math.hypot(x - ax - dx * t, z - az - dz * t); }
function onLines(runs, x, z, tol) { for (const e of runs) for (let i = 0; i + 3 < e.line.length; i += 2) if (segd(e.line[i], e.line[i + 1], e.line[i + 2], e.line[i + 3], x, z) < tol) return true; return false; }
// Padded overlap is for matching existing survey lines only. Draw each
// segment in exactly one tile, splitting only where the tile owner changes.
function ownedParts(line, i, j) {
  const parts = [];
  let run;
  for (let k=0; k+3<line.length; k+=2) {
    const x=(line[k]+line[k+2])/2, z=(line[k+1]+line[k+3])/2;
    if (Math.floor(x/500)!==i || Math.floor(z/500)!==j) { run=null; continue; }
    if (!run) { run=[line[k],line[k+1]]; parts.push(run); }
    run.push(line[k+2],line[k+3]);
  }
  return parts;
}
export function addExtraWalls(list, key) {
  const [ti, tj] = typeof key === 'number' ? [Math.floor(key / 1000) - 200, (key % 1000) - 200] : String(key).split('_').map(Number);   // (world.js nk: (i + 200) * 1000 + (j + 200)) if (!(ti === ti && tj === tj)) return list;
  const x0 = ti * 500 - 10, z0 = tj * 500 - 10, mine = EXTRA.filter(e => { const l = e.line; let hit = false; for (let i = 0; i < l.length; i += 2) if (l[i] >= x0 && l[i] <= x0 + 520 && l[i + 1] >= z0 && l[i + 1] <= z0 + 520) { hit = true; break; } return hit; });
  const rails = MESSINA_RAILS.filter(l => l[0] >= ti * 500 && l[0] < ti * 500 + 500 && l[1] >= tj * 500 && l[1] < tj * 500 + 500).map(l => ({ k: 'g', h: 0.8, s: 3, p: l }));   // (a run belongs to the tile its first point is in)
  rails.push(...MONREALE_PARAPETS.filter(l => l[0] >= ti * 500 && l[0] < ti * 500 + 500 && l[1] >= tj * 500 && l[1] < tj * 500 + 500).map(l => ({ p: l, bk: 'w', k: 'w', h: PARAPET.h, look: PARAPET })));
  // Via Falsomiele, Mapillary 173502544658070. The missing north edge
  // follows the asphalt outline in 0_8 with a 0.9 m verge. Keep the
  // entrance by the cross-wall open. Use exact tile ownership here since
  // EXTRA's padded bounds would duplicate the first section in -1_8.
  if (ti === 0 && tj === 8) {
    const stone = { h: 1.45, th: .42, ly: 'k', col: '#ebd6b4' };
    const yard = { h: 2.05, th: .44, ly: 'r', col: '#c8b99c', coping: '#b7a888' };
    rails.push(
      { k: 'w', bk: 'w', h: stone.h, look: stone, p: [1,4474.5, 7.5,4472.5, 15,4470.2, 22.4,4467.9, 28,4466.1] },
      { k: 'w', bk: 'w', h: yard.h, look: yard, p: [33.5,4464.7, 37.5,4463.8, 44.7,4461.7, 52,4459.7] }
    );
  }
  if (!mine.length) return rails.length ? (list || []).concat(rails) : list;
  const keep = (list || []).filter(r => { if (!r.p || r.k === 'g') return true; let on = 0, n = 0; for (let i = 0; i < r.p.length; i += 2) { n++; if (onLines(mine, r.p[i], r.p[i + 1], 6)) on++; } return on * 2 < n; });   // (a survey piece mostly on a traced line is the same wall)
  return keep.concat(mine.flatMap(e => ownedParts(e.line, ti, tj).map(p => ({ p, bk: 'w', k: 'w', h: e.look.h, look: e.look }))), rails);
}
