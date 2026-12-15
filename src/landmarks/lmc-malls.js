// The big shopping centres of Palermo, built in code with the landmark kit (src/landmarks/lmc-kit.js) in place of the generic blocks the tiles drew for them (Conca d'Oro was a 15 m block of flats with
// windows and a red roof). Sources: the OSM footprints (Conca d'Oro w242727204, Forum Palermo w182699073, La Torre w197367305, as baked in the tiles), aerial imagery for the roofs (skylit
// galleries, round piazze, solar fields, the rooftop car park of La Torre) and street photos found on Bing Images:
//   Conca d'Oro (Fondo Raffo, by the ZEN, 2012): a long low hall clad in golden-ochre panels with a diamond lattice, glazed entrances in the notches of the footprint, and at the entrances
//     pairs of very tall tapering blades in the same lattice that lean apart in a V; a white roof with a skylit gallery that runs the length of the hall through two round domed piazze;
//     the hypermarket's roof (the east half) under solar panels.
//   Forum Palermo (Roccella, 2009): a single-storey "village" of volumes: beige tufa ashlar below and dark grey panels above, white boxes stacked on the front, a square dark brick tower on the
//     axis of the pink boulevard from the car park, a wave-shaped canopy on slanted white posts over the curved entrance, a round skylit piazza inside, the cinema as the tallest block.
//   La Torre (Borgo Nuovo, 2010): two red brick halls with a white coping, joined by a glazed bridge with a curved metal roof over the Celona canal; car parks on both roofs with rows of
//     solar canopies; a terracotta paved fan-shaped piazza in front of the east hall.
// No brands, logos or shop names anywhere (the owner's rule): the shopfronts are plain glass, the tower and the pylons carry no signs.
import * as THREE from 'three';
import { paintMallGlass } from './mall-glass.js';
import { streamed } from './parts.js';
import { palm, PI, bx, box, cyl, lathe, defMat, panel, prism, frame, groundY, initShared, begin, endSteps, pauseModel, gridMesh, RNG, noiseDots } from './lmc-kit.js';
import { TREE_CLEAR } from '../props/tree-clear.js';

const FP_CONCA = [[-4744.6,-7699.8],[-4757.0,-7629.8],[-4771.9,-7546.0],[-4770.5,-7540.9],[-4774.9,-7540.1],[-4775.2,-7536.2],[-4775.0,-7533.7],[-4770.4,-7534.1],[-4769.5,-7527.4],[-4708.1,-7468.1],[-4712.3,-7465.1],[-4707.7,-7458.3],[-4703.3,-7451.8],[-4698.6,-7455.1],[-4661.0,-7376.8],[-4655.8,-7374.0],[-4658.5,-7369.2],[-4656.2,-7367.6],[-4651.6,-7365.1],[-4648.8,-7370.7],[-4644.5,-7368.4],[-4588.1,-7359.2],[-4533.7,-7350.2],[-4487.5,-7383.9],[-4537.4,-7453.7],[-4592.9,-7414.6],[-4597.1,-7421.1],[-4529.4,-7468.6],[-4631.9,-7617.8],[-4644.3,-7609.1],[-4703.3,-7567.9],[-4707.0,-7574.4],[-4649.3,-7614.1],[-4638.4,-7684.0],[-4666.1,-7688.1],[-4671.4,-7688.9]];
const FP_FORUM = [[4521.6,3062.1],[4523.7,3064.7],[4527.5,3061.9],[4535.2,3074.5],[4530.3,3078.2],[4509.4,3118.1],[4482.4,3103.9],[4480.2,3107.6],[4474.6,3104.8],[4477.1,3100.5],[4469.6,3096.8],[4463.3,3108.8],[4449.2,3101.5],[4455.1,3090.1],[4444.8,3085.0],[4440.1,3093.1],[4446.2,3096.6],[4441.6,3105.7],[4440.4,3105.2],[4433.7,3118.1],[4441.4,3122.1],[4439.4,3126.0],[4441.3,3127.0],[4433.3,3141.4],[4424.1,3136.3],[4422.2,3139.8],[4389.8,3123.5],[4378.5,3144.7],[4339.5,3124.2],[4334.1,3134.2],[4303.6,3117.9],[4302.2,3119.7],[4290.9,3114.6],[4291.8,3112.3],[4283.8,3108.3],[4309.2,3060.9],[4325.0,3069.6],[4327.1,3065.1],[4319.1,3060.7],[4321.8,3055.8],[4325.0,3049.3],[4350.3,3063.7],[4352.4,3059.5],[4343.3,3054.2],[4382.3,2980.2],[4375.0,2978.3],[4377.8,2966.2],[4382.7,2967.4],[4386.5,2960.6],[4381.6,2953.4],[4381.3,2945.7],[4383.5,2942.2],[4386.5,2941.2],[4389.6,2943.1],[4392.9,2947.1],[4394.3,2944.4],[4395.7,2941.9],[4394.7,2935.4],[4396.8,2929.1],[4401.1,2926.3],[4405.5,2925.6],[4409.8,2926.5],[4413.3,2921.4],[4417.8,2924.0],[4421.5,2917.0],[4423.2,2917.4],[4426.2,2912.8],[4430.2,2914.6],[4455.6,2866.6],[4450.9,2855.1],[4453.5,2850.2],[4451.9,2849.6],[4457.6,2838.1],[4459.8,2833.6],[4456.5,2831.8],[4457.9,2828.5],[4455.1,2827.0],[4452.3,2825.5],[4448.3,2825.7],[4447.6,2819.2],[4449.9,2810.3],[4457.2,2793.7],[4463.8,2783.9],[4471.5,2775.8],[4477.0,2770.9],[4491.5,2781.8],[4563.9,2820.4],[4545.8,2853.7],[4540.6,2851.1],[4535.7,2860.3],[4626.6,2907.1],[4622.4,2914.9],[4622.4,2923.7],[4615.8,2924.0],[4615.8,2929.1],[4607.8,2929.1],[4604.7,2927.7],[4593.0,2949.6],[4596.3,2951.3],[4594.4,2954.5],[4595.1,2972.0],[4585.5,2972.5],[4582.9,2977.6],[4569.3,2970.6],[4554.9,2997.7],[4535.2,3036.2],[4539.0,3038.3],[4534.7,3046.7],[4531.0,3044.8]];
const FP_TORREW = [[-5260.1,-1987.1],[-5244.7,-1964.0],[-5253.8,-1958.1],[-5249.5,-1951.3],[-5266.4,-1940.4],[-5352.5,-1966.5],[-5360.7,-1978.5],[-5371.6,-1971.6],[-5380.4,-1985.0],[-5387.6,-1980.0],[-5404.5,-2006.7],[-5410.2,-2021.2],[-5426.1,-2044.8],[-5428.4,-2043.5],[-5437.1,-2056.1],[-5434.3,-2057.7],[-5442.7,-2070.6],[-5438.4,-2073.5],[-5470.3,-2123.2],[-5435.6,-2145.6],[-5461.5,-2185.5],[-5448.5,-2193.8],[-5440.2,-2194.1],[-5404.7,-2182.6],[-5401.4,-2173.3],[-5398.4,-2170.7],[-5394.7,-2168.4],[-5390.3,-2165.5],[-5384.1,-2161.5],[-5381.4,-2163.8],[-5376.3,-2159.3],[-5373.1,-2162.4],[-5356.5,-2135.2],[-5347.9,-2127.0],[-5349.4,-2125.5],[-5269.9,-2002.6]];
const FP_TORREE = [[-5246.0,-2012.8],[-5254.1,-2034.3],[-5233.9,-2044.8],[-5222.6,-2053.6],[-5209.3,-2066.3],[-5197.5,-2080.1],[-5124.4,-2019.6],[-5126.5,-2017.2],[-5128.7,-2014.6],[-5126.2,-2012.0],[-5138.8,-2007.9],[-5153.3,-2002.8],[-5167.9,-1996.8],[-5170.2,-1995.7],[-5170.1,-1992.9],[-5186.8,-1984.5],[-5201.0,-1975.1],[-5212.8,-1965.3],[-5237.5,-2001.9]];
const FP_TORREBRIDGE = [[-5269.9,-2002.6],[-5246.0,-2012.8],[-5237.5,-2001.9],[-5260.1,-1987.1]];

const PARK_CONCA = [[[-4737.9,-7165.4],[-4757.6,-7182.8],[-4771.0,-7206.1],[-4775.2,-7220.5],[-4773.4,-7260.1],[-4777.9,-7276.2],[-4792.0,-7298.0],[-4814.7,-7323.1],[-4833.9,-7350.7],[-4779.3,-7388.6],[-4775.7,-7397.4],[-4732.4,-7428.4],[-4716.0,-7430.8],[-4711.6,-7427.3],[-4699.4,-7435.4],[-4666.6,-7366.2],[-4721.7,-7327.2],[-4722.5,-7324.5],[-4705.0,-7284.1],[-4662.2,-7239.0]],[[-4726.0,-7469.9],[-4738.9,-7463.9],[-4739.5,-7455.0],[-4743.0,-7446.1],[-4746.0,-7443.8],[-4787.7,-7415.6],[-4799.1,-7414.0],[-4804.6,-7417.9],[-4814.5,-7410.6],[-4814.0,-7404.5],[-4817.4,-7400.1],[-4866.2,-7365.1],[-4886.7,-7357.6],[-4909.2,-7359.6],[-4928.3,-7370.9],[-4979.3,-7440.5],[-4979.9,-7444.6],[-4969.5,-7464.2],[-4945.2,-7484.2],[-4904.1,-7490.0],[-4886.4,-7500.0],[-4865.6,-7521.2],[-4819.5,-7580.2],[-4822.4,-7584.3],[-4807.4,-7605.1],[-4787.6,-7626.7],[-4783.4,-7635.6],[-4763.3,-7715.9],[-4754.5,-7733.4],[-4758.4,-7736.1],[-4727.8,-7793.4],[-4721.0,-7796.3],[-4713.4,-7806.3],[-4709.1,-7806.6],[-4701.5,-7802.3],[-4698.2,-7797.0],[-4655.9,-7711.4],[-4662.4,-7689.3],[-4746.2,-7702.0],[-4758.5,-7633.4],[-4763.3,-7634.4],[-4778.5,-7544.6],[-4779.0,-7527.0],[-4774.9,-7519.9],[-4773.3,-7521.4],[-4734.2,-7483.6]],[[-4515.7,-7360.0],[-4470.2,-7393.2],[-4466.4,-7387.6],[-4477.4,-7379.6],[-4468.4,-7367.1],[-4456.4,-7374.2],[-4435.0,-7344.4],[-4435.0,-7338.4],[-4461.1,-7282.3]]];
const PARK_FORUM = [[[4291.5,2710.3],[4254.9,2780.1],[4159.0,2730.3],[4183.0,2701.5],[4202.0,2687.9],[4202.2,2681.6],[4230.9,2670.2],[4251.5,2671.6],[4263.5,2674.8],[4293.2,2687.5],[4295.5,2694.0]],[[4641.6,2915.8],[4542.3,2862.1],[4557.1,2836.7],[4584.8,2851.4],[4596.3,2831.1],[4601.2,2830.6],[4652.2,2860.0],[4660.9,2873.8],[4660.7,2887.3],[4647.3,2915.3]],[[4469.6,3097.8],[4519.9,3125.6],[4464.7,3223.1],[4436.6,3219.8],[4447.4,3206.1],[4449.2,3207.2],[4476.0,3168.3],[4478.4,3169.4],[4482.1,3164.3],[4477.9,3161.8],[4476.7,3163.4],[4453.2,3149.8],[4460.7,3137.2],[4440.1,3126.3],[4442.6,3121.4],[4435.1,3118.1],[4445.2,3100.4],[4463.3,3110.2]],[[4237.1,2858.5],[4325.8,2905.8],[4380.6,2801.8],[4303.0,2761.0],[4300.3,2756.5],[4299.0,2747.0],[4328.4,2694.2],[4332.6,2693.8],[4478.5,2758.8],[4471.6,2771.3],[4458.9,2782.7],[4448.0,2802.9],[4443.2,2820.2],[4444.5,2827.8],[4437.0,2864.1],[4428.1,2883.1],[4410.4,2910.4],[4400.0,2921.6],[4379.8,2934.3],[4371.9,2945.2],[4363.0,2973.4],[4347.3,3007.4],[4332.5,3028.1],[4294.9,3067.4],[4268.6,3108.9],[4140.7,3044.4]]];
const PARK_TORRE = [[[-5197.5,-2080.1],[-5184.9,-2104.1],[-5176.7,-2133.6],[-5127.5,-2126.7],[-5116.1,-2118.2],[-5098.6,-2034.1],[-5112.4,-2022.5],[-5124.4,-2019.6]],[[-5161.9,-1940.9],[-5158.1,-1950.2],[-5135.3,-1971.4],[-5130.3,-1979.3],[-5128.6,-1987.2],[-5126.3,-1988.4],[-5105.1,-1967.5],[-5083.8,-1911.2],[-5071.6,-1894.1],[-5084.6,-1882.8]]];

// ====================================================================================================
// geometry helpers on footprints ([x, z] rings)
// ====================================================================================================
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const dSeg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); };
const dEdge = (x, z, P) => { let m = 1e9; for (let i = 0; i < P.length; i++) m = Math.min(m, dSeg(x, z, P[i], P[(i + 1) % P.length])); return m; };
// the edges of a ring with their outward normals
function edgesOf(P) {
  const o = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.05) continue;
    const ux = dx / L, uz = dz / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    let nx = uz, nz = -ux; if (inPoly(mx + nx * 0.3, mz + nz * 0.3, P)) { nx = -nx; nz = -nz; }
    o.push({ a, b, L, ux, uz, nx, nz, mx, mz });
  }
  return o;
}
// the frame on the wall nearest to (x, z): origin on the wall at the ground, +z outward, +x along the wall
function wallAt(P, x, z, y) {
  let best = null;
  for (const e of edgesOf(P)) { const d = dSeg(x, z, e.a, e.b); if (!best || d < best.d) best = { d, e }; }
  const e = best.e, t = Math.max(0, Math.min(e.L, (x - e.a[0]) * e.ux + (z - e.a[1]) * e.uz)), px = e.a[0] + e.ux * t, pz = e.a[1] + e.uz * t;
  return { M: frame(px, y === undefined ? groundY(px, pz) : y, pz, e.nx, e.nz), px, pz, e, t };
}
function groundOf(P) { let lo = 1e9, hi = -1e9, s = 0, n = 0; const ck = (x, z) => { const y = groundY(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); s += y; n++; }; for (const p of P) ck(p[0], p[1]); for (const e of edgesOf(P)) ck(e.mx, e.mz); return { lo, hi, avg: s / n }; }
// where the line p + s*u crosses the ring: the inside intervals [s0, s1]
function cutLine(px, pz, ux, uz, P) {
  const ss = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ez = b[1] - a[1], den = ux * ez - uz * ex; if (Math.abs(den) < 1e-9) continue;
    const t = ((a[0] - px) * ez - (a[1] - pz) * ex) / den, k = ((a[0] - px) * uz - (a[1] - pz) * ux) / den;
    if (k >= 0 && k < 1) ss.push(t);
  }
  ss.sort((a, b) => a - b); const o = []; for (let i = 0; i + 1 < ss.length; i += 2) o.push([ss[i], ss[i + 1]]); return o;
}

// ====================================================================================================
// materials
// ====================================================================================================
let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  const grain = (g, w, h, n, seed, a = 0.08) => { const r = RNG(seed); for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(60,45,25,${a})` : `rgba(255,250,235,${a})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } };
  // Conca d'Oro: golden ochre panels under a diamond lattice (a diamond every 2.5 m)
  const lattice = (g, w, h, base, line, seed) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); grain(g, w, h, 600, seed, 0.07);
    // Raised golden folds with a highlight along the upper edge.
    g.shadowOffsetY = -2; g.shadowColor = '#ffedbfad';
    g.strokeStyle = line; g.lineWidth = 3;
    for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(k * w / 2 - w / 2, h); g.lineTo(k * w / 2 + w / 2, 0); g.stroke(); g.beginPath(); g.moveTo(k * w / 2 - w / 2, 0); g.lineTo(k * w / 2 + w / 2, h); g.stroke(); }
    g.shadowColor = 'transparent'; g.shadowOffsetY = 0;
    g.fillStyle = 'rgba(70,50,20,0.25)'; g.fillRect(0, h - 2, w, 2);   // a panel joint every 2.5 m up
  };
  defMat('mlConca', 128, 128, [2.5, 2.5], (g, w, h) => lattice(g, w, h, '#c9a354', 'rgba(100,80,45,0.36)', 9701));
  defMat('mlPylon', 128, 128, [2.2, 2.2], (g, w, h) => lattice(g, w, h, '#d1a856', 'rgba(90,70,38,0.5)', 9702), { side: THREE.DoubleSide });
  defMat('mlOchre', 128, 128, [4, 4], (g, w, h) => { g.fillStyle = '#d3b97f'; g.fillRect(0, 0, w, h); grain(g, w, h, 500, 9703); });
  // roofs: a pale membrane with seams (Conca d'Oro, La Torre's halls), dark bitumen with seams (the Forum)
  defMat('mlRoof', 128, 128, [10, 10], (g, w, h) => { g.fillStyle = '#d7d4cc'; g.fillRect(0, 0, w, h); grain(g, w, h, 900, 9704, 0.06); g.fillStyle = 'rgba(90,85,75,0.16)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 1, h); });
  defMat('mlRoofDark', 128, 128, [10, 10], (g, w, h) => { g.fillStyle = '#6c6d6e'; g.fillRect(0, 0, w, h); grain(g, w, h, 900, 9705, 0.09); g.fillStyle = 'rgba(30,30,30,0.18)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 1, h); });
  // a rooftop car park: dark asphalt, white bay lines every 2.5 m across rows 16 m deep (u along the row, v across)
  defMat('mlDeck', 256, 256, [20, 16], (g, w, h) => {
    g.fillStyle = '#56585a'; g.fillRect(0, 0, w, h); grain(g, w, h, 2000, 9706, 0.08);
    g.fillStyle = '#e8e6df'; for (let x = 0; x < w; x += w / 8) { g.fillRect(x, 0, 2, h * 0.31); g.fillRect(x, h * 0.69, 2, h * 0.31); }
    g.fillRect(0, h * 0.31, w, 2); g.fillRect(0, h * 0.69, w, 2);
  });
  defMat('mlShop', 96, 64, [1, 1], paintMallGlass);
  defMat('mlSky', 0, 0, [1, 1], null, { color: '#8fa6b0', roughness: 0.15, metalness: 0.2 });
  defMat('mlSolar', 64, 64, [1.6, 1.6], (g, w, h) => {
    g.fillStyle = '#8799ab'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) for (let y = 0; y < h; y += 8) {
      g.fillStyle = ((x + 3 * y) % 40) ? '#192f4e' : '#203e60'; g.fillRect(x, y, 7.6, 7.6);
      g.fillStyle = '#7897c066'; g.fillRect(x + 3, y, 0.8, 8);
    }
    g.fillStyle = '#b4bac2'; g.fillRect(0, 0, 1, h); g.fillRect(32, 0, 1, h); g.fillRect(0, 0, w, 1);
  }, { roughness: 0.3, metalness: 0.3 });
  defMat('mlAC', 0, 0, [1, 1], null, { color: '#b9bbb8', roughness: 0.6, metalness: 0.2 });
  defMat('mlSteel', 0, 0, [1, 1], null, { color: '#f1f1ee', roughness: 0.5, metalness: 0.1 });
  defMat('mlMetal', 128, 64, [3, 1.5], (g, w, h) => { g.fillStyle = '#9ea3a6'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,45,50,0.25)'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 2, h); }, { roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide });
  // Forum: tufa ashlar for 4.5 m, a steel band, dark grey cladding panels above (one tile is the whole 12 m wall, laid from the wall foot by uvo)
  defMat('mlForum', 256, 256, [9, 12], (g, w, h) => {
    const t = h * (7.5 / 12);
    g.fillStyle = '#5f6366'; g.fillRect(0, 0, w, t); g.fillStyle = 'rgba(25,28,30,0.35)'; for (let x = 0; x < w; x += w / 6) g.fillRect(x, 0, 2, t); for (let y = 0; y < t; y += t / 3) g.fillRect(0, y, w, 2);
    g.fillStyle = '#d9c9a2'; g.fillRect(0, t, w, h - t);
    const r = RNG(9707), rows = 7, rh = (h - t) / rows;
    for (let k = 0; k < rows; k++) { const y = t + k * rh, off = (k % 2) * w / 12; g.fillStyle = 'rgba(120,100,70,0.45)'; g.fillRect(0, y, w, 1.5); for (let x = off; x < w; x += w / 6) g.fillRect(x, y, 1.5, rh); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '110,90,60' : '250,240,215'},${0.08 + r() * 0.1})`; g.fillRect(r() * w, y + r() * rh, 3 + r() * 6, 2 + r() * 4); } }
    g.fillStyle = '#c4c6c6'; g.fillRect(0, t - 4, w, 4);
  });
  defMat('mlWhite', 128, 128, [6, 6], (g, w, h) => { g.fillStyle = '#efefea'; g.fillRect(0, 0, w, h); grain(g, w, h, 300, 9708, 0.05); g.fillStyle = 'rgba(120,120,115,0.3)'; g.fillRect(0, h / 2, w, 1.5); g.fillRect(w / 2, 0, 1.5, h); });
  defMat('mlTufa', 128, 128, [4, 4], (g, w, h) => { g.fillStyle = '#d9c9a2'; g.fillRect(0, 0, w, h); for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(120,100,70,0.45)'; g.fillRect(0, k * 32, w, 1.5); for (let x = (k % 2) * 32; x < w; x += 64) g.fillRect(x, k * 32, 1.5, 32); } grain(g, w, h, 300, 9709, 0.08); });
  defMat('mlBrickDark', 128, 128, [2, 2], (g, w, h) => { g.fillStyle = '#5b3d30'; g.fillRect(0, 0, w, h); const r = RNG(9710); for (let y = 0; y < h; y += 8) for (let x = ((y / 8) % 2) * 8; x < w; x += 16) { g.fillStyle = `hsl(${14 + r() * 10},${22 + r() * 10}%,${22 + r() * 9}%)`; g.fillRect(x, y, 15, 7); } });
  defMat('mlBrick', 128, 128, [2, 2], (g, w, h) => { g.fillStyle = '#6e4a3c'; g.fillRect(0, 0, w, h); const r = RNG(9711); for (let y = 0; y < h; y += 8) for (let x = ((y / 8) % 2) * 8; x < w; x += 16) { g.fillStyle = `hsl(${10 + r() * 9},${24 + r() * 8}%,${28 + r() * 8}%)`; g.fillRect(x, y, 15, 7); } });
  defMat('mlCanopyUnder', 0, 0, [1, 1], null, { color: '#7a5a3f', roughness: 0.7, side: THREE.DoubleSide });
  defMat('mlFan', 128, 128, [3, 3], (g, w, h) => { g.fillStyle = '#b98266'; g.fillRect(0, 0, w, h); grain(g, w, h, 600, 9712, 0.1); g.fillStyle = 'rgba(80,35,20,0.3)'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 1.5); for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 1.5, h); }, { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, side: THREE.DoubleSide });
  defMat('mlPink', 128, 128, [3, 3], (g, w, h) => { g.fillStyle = '#c98f86'; g.fillRect(0, 0, w, h); grain(g, w, h, 600, 9713, 0.1); g.fillStyle = 'rgba(90,50,45,0.25)'; for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 1.5); for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 1.5, h); }, { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, side: THREE.DoubleSide });
  defMat('mlPanel', 128, 128, [6, 6], (g, w, h) => { g.fillStyle = '#5d6164'; g.fillRect(0, 0, w, h); grain(g, w, h, 300, 9714, 0.06); g.fillStyle = 'rgba(25,28,30,0.35)'; g.fillRect(0, h / 2, w, 2); g.fillRect(w / 2, 0, 2, h); g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); });
  defMat('mlDeckPlain', 128, 128, [8, 8], (g, w, h) => { g.fillStyle = '#5a5c5e'; g.fillRect(0, 0, w, h); grain(g, w, h, 1200, 9715, 0.09); });
  defMat('mlPalmTrunk', 32, 32, [1.2, 0.8], (g, w, h) => { g.fillStyle = '#7d6a50'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(45,35,22,0.5)'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2); });
  defMat('mlFrond', 32, 128, [1, 1], (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#4d7a35'; g.fillRect(w / 2 - 1, 0, 2, h); for (let y = 4; y < h; y += 5) { const l = (w / 2 - 2) * (1 - y / h * 0.6); g.fillRect(w / 2 - l, y, l * 2, 2); } }, { alphaTest: 0.4, side: THREE.DoubleSide, noShadow: true });
  defMat('mlLamp', 0, 0, [1, 1], null, { color: '#fffbe8', emissive: '#fff3c4', emissiveIntensity: 0.5, roughness: 0.4 });
}

// ====================================================================================================
// parts shared by the three centres
// ====================================================================================================
// the hall: walls from below the lowest ground to y1 (wall material key, laid from the foot by uvo when tall textures need it), a roof skin and a coping along every edge
function hall(P, y0, y1, key, o = {}) {
  prism(key, P, y0, y1, { c: o.c, uvo: o.uvo });
  prism(o.roof || 'mlRoof', P, y1, y1 + 0.06, { noao: true });
  if (o.plinth) for (const e of edgesOf(P)) if (e.L > 0.8) { const gy = Math.min(groundY(e.a[0], e.a[1]), groundY(e.b[0], e.b[1])); bx('flat', frame(e.mx, gy, e.mz, e.nx, e.nz), -e.L / 2, e.L / 2, -1, o.plinth, 0, 0.12, { c: o.pc || '#8d8a82' }); }
  const cc = o.cope || '#e9e6de';
  for (const e of edgesOf(P)) if (e.L > 0.8) bx('flat', frame(e.mx, y1, e.mz, e.nx, e.nz), -e.L / 2 - 0.2, e.L / 2 + 0.2, -0.3, 0.75, -0.45, 0.05, { c: cc, noao: true });
}
// plant on a flat roof: AC units, extract fans, small vents and roof hatches on a jittered grid, kept 4 m from the edges and out of ok()==false
function* roofKit(P, y, seed, ok = () => true, o = {}) {
  const r = RNG(seed), step = o.step || 14, xs = P.map(p => p[0]), zs = P.map(p => p[1]), ca = Math.cos(o.ang || 0), sa = Math.sin(o.ang || 0);
  for (let x = Math.min(...xs); x < Math.max(...xs); x += step) for (let z = Math.min(...zs); z < Math.max(...zs); z += step) {
    const px = x + (r() - 0.5) * step * 0.8, pz = z + (r() - 0.5) * step * 0.8, k = r();
    if (k > (o.dens || 0.55) || !inPoly(px, pz, P) || dEdge(px, pz, P) < 4 || !ok(px, pz)) continue;
    yield* pauseModel();
    const M = frame(px, y, pz, sa, ca);
    if (k < 0.18) { bx('mlAC', M, -2.2, 2.2, 0, 1.6, -1.1, 1.1); cyl('dark', 0.55, 0.55, 0.12, 10, { M, p: [-1.1, 1.6, 0] }); cyl('dark', 0.55, 0.55, 0.12, 10, { M, p: [1.1, 1.6, 0] }); }
    else if (k < 0.3) { bx('mlAC', M, -4, 4, 0, 2.2, -1.6, 1.6, { c: '#d6d7d3' }); bx('mlAC', M, -3.6, 3.6, 2.2, 2.6, -1.2, 1.2, { c: '#9ea2a0' }); }
    else if (k < 0.4) { cyl('mlAC', 0.45, 0.45, 1.4, 8, { M }); cyl('mlAC', 0.7, 0.5, 0.35, 8, { M, p: [0, 1.4, 0] }); }
    else if (k < 0.48) { bx('mlSky', M, -1.5, 1.5, 0, 0.6, -1.5, 1.5); bx('flat', M, -1.7, 1.7, 0, 0.4, -1.7, 1.7, { c: '#c8c6be' }); }
    else bx('mlAC', M, -0.6, 0.6, 0, 0.9, -0.6, 0.6, { c: '#c9cbc8' });
  }
}
// solar panels in rows along angle ang, clipped to the region Q and the hall P (and ok)
function* solarField(Q, P, y, ang, o = {}) {
  const ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux, step = o.step || 2.6, tilt = o.tilt || 0.22, W = o.w || 1.8;
  const cx = Q.reduce((s, p) => s + p[0], 0) / Q.length, cz = Q.reduce((s, p) => s + p[1], 0) / Q.length;
  const ok = o.ok || (() => true);
  for (let k = -80; k <= 80; k++) {
    yield* pauseModel();
    const px = cx + vx * k * step, pz = cz + vz * k * step;
    for (const [s0, s1] of cutLine(px, pz, ux, uz, Q)) {
      for (let s = s0 + 1; s < s1 - 1; s += 6) {
        const e = Math.min(s + 6, s1 - 1), m = (s + e) / 2, mx = px + ux * m, mz = pz + uz * m;
        if (!inPoly(mx, mz, P) || dEdge(mx, mz, P) < 3 || !ok(mx, mz)) continue;
        const M = frame(mx, y, mz, vx, vz);
        // Low flight exposes both the ends and undersides. Keep each panel
        // closed, with a single thin folded steel bracket under the frame.
        const w = e - s - 0.2;
        if (w <= 0) continue;
        box('mlSolar', w, 0.06, W, { M, p: [0, 0.35, 0], rx: tilt, noao: true });
        for (const side of [-1, 1]) {
          panel('flat', 1.2, 0.35, { M, p: [-(e - s) / 2 + 0.35, 0, 0], ry: side * PI / 2, c: '#8a8c8c' });
        }
      }
    }
  }
}
// a skylit gallery along a polyline at roof height: low upstands and a glazed ridge
function gallery(path, y, w, key = 'mlOchre') {
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 1) continue;
    const M = frame((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, dz / L, -dx / L);   // local x along the gallery
    for (const s of [-1, 1]) bx(key, M, -L / 2, L / 2, 0, 1.1, s * w / 2 - 0.35, s * w / 2);
    const run = w / 2 - 0.3, rise = 1.4, sl = Math.hypot(run, rise), th = Math.atan2(rise, run);
    for (const s of [-1, 1]) box('mlSky', L, 0.08, sl, { M, p: [0, 1.1 + rise / 2 - 0.04, s * run / 2], rx: s * th, noao: true });
    box('mlSteel', L, 0.2, 0.3, { M, p: [0, 1.1 + rise - 0.1, 0], noao: true });   // the ridge beam
  }
}
// a round piazza under a glass dome on a drum
function dome(c, y, R, key = 'mlOchre', o = {}) {
  cyl(key, R, R, o.drum || 2.4, 32, { p: [c[0], y, c[1]] });
  const prof = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * PI / 2; prof.push([R * 0.98 * Math.cos(a), (o.k || 0.38) * R * Math.sin(a)]); }
  lathe('mlSky', prof.reverse().map(p => [Math.max(0.01, p[0]), p[1]]).reverse(), 32, { p: [c[0], y + (o.drum || 2.4), c[1]], noao: true });
  for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI, M = frame(c[0], y + (o.drum || 2.4), c[1], Math.sin(a), Math.cos(a)); box('mlSteel', 0.18, 0.18, R * 0.98, { M, p: [0, (o.k || 0.38) * R * 0.5, R * 0.49], rx: -Math.atan2((o.k || 0.38) * R, R) * 0.9, noao: true }); }
  cyl('mlSteel', R * 0.12, R * 0.12, 0.5, 12, { p: [c[0], y + (o.drum || 2.4) + (o.k || 0.38) * R - 0.2, c[1]] });
}
// Pair of sliding doors under a projecting operator rail. The metalwork
// runs over the corresponding strokes in the 96 by 64 glass map.
function vestibule(M, w, h) {
  panel('mlShop', w, h, { M, p: [0, -.3, .29] });
  for (const x of [-w/4, w/4]) bx('mlSteel', M, x-.07, x+.07, -.3, h*.58-.3, .26, .47);
  bx('mlSteel', M, -w*.27, w*.27, h*.56-.3, h*.59-.3, .27, .6);
  bx('mlSteel', M, -w/2, w/2, h*.64-.3, h*.64-.21, .26, .41);
}
// a glazed entrance in the wall nearest (x, z): glass w x h, a frame, a canopy on two posts
function entrance(P, x, z, w, h, o = {}) {
  const { M } = wallAt(P, x, z);
  // The hall plinth projects .12 m. Clear it even at ground level,
  // and return the entrance to the wall across narrow facade notches.
  bx('flat', M, -w/2, w/2, -.45, h, -4.8, .24, { c: '#24323b' });
  vestibule(M, w, h);
  bx('flat', M, -w / 2 - 0.5, w / 2 + 0.5, h - 0.3, h + 0.6, 0, .65, { c: o.fc || '#3a3d40', noao: true });
  for (const s of [-1, 1]) bx('flat', M, s * w / 2, s * (w / 2 + 0.5), -0.3, h, -.3, .65, { c: o.fc || '#3a3d40', noao: true });
  const d = o.depth || 4;
  bx(o.ck || 'flat', M, -w / 2 - 1.2, w / 2 + 1.2, h + 0.6, h + 1.2, 0, d, { c: o.cc || '#e6e3dc', noao: true });
  for (const s of [-1, 1]) cyl('mlSteel', 0.14, 0.14, h + 1.45, 8, { M, open: true, p: [s * (w / 2 + 0.6), -.8, d - 0.5] });
  return M;
}
// a tapering blade standing in frame M: base w0 x d at y=0, top w1 wide shifted by lean, the top cut from hL (at -x) to hR (at +x)
function blade(key, M, w0, w1, d, hL, hR, lean) {
  const B = [[-w0 / 2, 0, -d / 2], [w0 / 2, 0, -d / 2], [w0 / 2, 0, d / 2], [-w0 / 2, 0, d / 2], [-w0 / 2, 0, -d / 2]];
  const top = (x, z) => [x + lean, hL + (hR - hL) * (x / w1 + 0.5), z];
  const T = [top(-w1 / 2, -d * 0.4), top(w1 / 2, -d * 0.4), top(w1 / 2, d * 0.4), top(-w1 / 2, d * 0.4), top(-w1 / 2, -d * 0.4)];
  const per = [0, w0, w0 + d, 2 * w0 + d, 2 * (w0 + d)];
  gridMesh(key, [B, T], (i, j, p) => [per[j] / 2.2, p[1] / 2.2], { M });
  gridMesh(key, [[T[0], T[1]], [T[3], T[2]]], (i, j, p) => [p[0] / 2.2, p[2] / 2.2], { M });
}
// a pair of blades leaning apart in a V, in frame M (local x along the wall)
function pylonPair(M, s = 1) {
  blade('mlPylon', new THREE.Matrix4().makeTranslation(-3.3 * s, 0, 0).premultiply(M).multiply(new THREE.Matrix4().makeRotationZ(0.05)), 5.6 * s, 4.2 * s, 2.6 * s, 34 * s, 29 * s, -0.6 * s);
  blade('mlPylon', new THREE.Matrix4().makeTranslation(3.3 * s, 0, 0).premultiply(M).multiply(new THREE.Matrix4().makeRotationZ(-0.05)), 5.6 * s, 4.2 * s, 2.6 * s, 27 * s, 32 * s, 0.6 * s);
}
// a car park lamp post with two heads
function lamp(x, z, h = 9) { const y = groundY(x, z); cyl('mlAC', 0.1, 0.14, h + .14, 6, { open: true, p: [x, y - .1, z], c: '#8d9294' }); box('mlAC', 2.4, 0.12, 0.22, { p: [x, y + h, z], c: '#8d9294' }); for (const s of [-1, 1]) box('mlLamp', 0.6, 0.15, 0.3, { p: [x + s * 1.1, y + h - 0.15, z] }); }
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// ====================================================================================================
// 1. Conca d'Oro
// ====================================================================================================
const C = FP_CONCA;
const CONCA_NB = [C[0], C[1], [-4761.5, -7605], C[32], C[33], C[34], C[35]];   // the north block (the anchor stores), 2.5 m taller
const CONCA_SOLAR = [[-4703.5, -7566.1], [-4637.8, -7604.9], [-4536.3, -7455.7], [-4607.9, -7419.9]];   // the hypermarket's roof
const CP1 = [-4680.8, -7467.6], CP2 = [-4639.0, -7396.0], GN0 = [-4733.3, -7600.0], GN1 = [-4731.5, -7530.3];   // the two round piazze, the gallery's north end and its node by the west entrance
const CONCA_GAL = [[GN0, GN1, CP1, CP2, [-4612, -7374]], [GN1, [-4764, -7533]], [CP1, [-4703, -7461]]];
const CONCA_IN = [  // the entrances, in the notches of the footprint: [x, z, glass width, pylon scale (0: none)]
  [-4773.5, -7537.2, 10, 0.9], [-4705.5, -7461.0, 12, 1.1], [-4653.5, -7369.0, 10, 0.9], [-4668.8, -7689.0, 9, 0]];
const nearGal = (x, z, gal, d) => gal.some(pl => pl.some((p, i) => i + 1 < pl.length && dSeg(x, z, p, pl[i + 1]) < d));

function* buildConca() {
  mats();
  const g = groundOf(C), y0 = g.lo - 0.6, yT = g.avg + 12, yN = yT + 2.5;
  begin(g.lo);
  hall(C, y0, yT, 'mlConca', { plinth: 0.9 });
  hall(CONCA_NB, yT - 0.3, yN, 'mlConca');
  yield* pauseModel();
  // the gallery and its domed piazze
  for (const pl of CONCA_GAL) gallery(pl, yT, 11);
  dome(CP1, yT, 16, 'mlOchre', { k: 0.2, drum: 0.6 }); dome(CP2, yT, 11, 'mlOchre', { k: 0.2, drum: 0.6 }); dome(GN1, yT, 7.5, 'mlOchre', { k: 0.22, drum: 0.6 });
  const clear = (x, z) => !nearGal(x, z, CONCA_GAL, 9) && Math.hypot(x - CP1[0], z - CP1[1]) > 20 && Math.hypot(x - CP2[0], z - CP2[1]) > 15 && Math.hypot(x - GN1[0], z - GN1[1]) > 11;
  // solar panels in rows along the hall
  const a = C[28], b = C[27], ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
  yield* solarField(CONCA_SOLAR, C, yT + 0.06, ang, { ok: (x, z) => clear(x, z) && !inPoly(x, z, CONCA_NB) });
  yield* roofKit(C, yT + 0.06, 9721, (x, z) => clear(x, z) && !inPoly(x, z, CONCA_NB) && !inPoly(x, z, CONCA_SOLAR), { ang, dens: 0.5 });
  yield* roofKit(CONCA_NB, yN + 0.06, 9722, () => true, { ang: Math.atan2(C[33][1] - C[0][1], C[33][0] - C[0][0]), step: 11, dens: 0.75 });
  yield* pauseModel();
  // entrances and the pylons
  for (const [x, z, w, s] of CONCA_IN) {
    const M = entrance(C, x, z, w, 6, { cc: '#efe7d2', depth: 5 });
    if (s) pylonPair(new THREE.Matrix4().makeTranslation(0, -0.5, -3.5).premultiply(M), s);
  }
  // lamp posts in the car parks
  for (const Pk of PARK_CONCA) yield* parkLamps(Pk, C, 9723);
  const o = yield* endSteps("Conca d'Oro");
  o.userData.solids = [[C.flat(), null, yT], [CONCA_NB.flat(), null, yN]];
  return o;
}
// lamp posts on a 34 m grid in a car park, away from the hall
function* parkLamps(Pk, hallP, seed) {
  const xs = Pk.map(p => p[0]), zs = Pk.map(p => p[1]), r = RNG(seed);
  for (let x = Math.min(...xs) + 10; x < Math.max(...xs); x += 34) for (let z = Math.min(...zs) + 10; z < Math.max(...zs); z += 34) {
    yield* pauseModel();
    const px = x + (r() - 0.5) * 6, pz = z + (r() - 0.5) * 6;
    if (inPoly(px, pz, Pk) && dEdge(px, pz, Pk) > 3 && !inPoly(px, pz, hallP) && dEdge(px, pz, hallP) > 8) lamp(px, pz);
  }
}

// ====================================================================================================
// 2. Forum Palermo
// ====================================================================================================
const F = FP_FORUM;
const FORUM_CINEMA = F.slice(69, 88);   // the cinema at the north end, the tallest block
const FORUM_RING = [4463.4, 2928.6];
const FORUM_TOWER = [4375.7, 2971.5];
const FORUM_BULGE = F.slice(51, 61);

function* buildForum() {
  mats();
  const g = groundOf(F), y0 = g.lo - 0.6, yT = g.avg + 11.5, yC = g.avg + 17.5;
  begin(g.lo);
  hall(F, y0, yT, 'mlForum', { roof: 'mlRoofDark', uvo: [0, -g.avg / 12], cope: '#d8d6d0' });
  hall(FORUM_CINEMA, yT - 0.3, yC, 'mlPanel', { roof: 'mlRoofDark', cope: '#d8d6d0' });
  yield* pauseModel();
  // the white boxes stacked on the front south of the tower
  const A = F[45], B = F[42];
  [[0.06, 13, 3.5, 2.2], [0.2, 10, 5.5, 3.4], [0.33, 15, 2.5, 2.4], [0.5, 12, 4.8, 3.0], [0.64, 9, 3.2, 2.0], [0.78, 14, 5.2, 3.2], [0.92, 11, 2.2, 2.4]].forEach(([t, w, up, out]) => {
    const p = lerp2(A, B, t), { M } = wallAt(F, p[0], p[1], yT - 7);
    bx('mlWhite', M, -w / 2, w / 2, 0, 7 + up, -1, out);
    bx('flat', M, -w / 2 - 0.05, w / 2 + 0.05, 7 + up - 0.4, 7 + up, -1, out + 0.05, { c: '#dcdcd6', noao: true });
    if (w > 10) panel('mlShop', w * 0.5, 2.2, { M, p: [-w * 0.15, 2.5, out + 0.03], uvo: [0, .64], uvk: [1, .35] });
  });
  yield* pauseModel();
  // the tower on the boulevard's axis: dark brick, slit windows, no sign
  const tw = wallAt(F, FORUM_TOWER[0], FORUM_TOWER[1]), tx = tw.px + tw.e.nx * 6, tz = tw.pz + tw.e.nz * 6, ty = groundY(tx, tz), TM = frame(tx, ty, tz, tw.e.nx, tw.e.nz);
  bx('mlBrickDark', TM, -4, 4, -0.5, 27, -4, 4);
  bx('flat', TM, -4.2, 4.2, 27, 27.6, -4.2, 4.2, { c: '#3c2a22', noao: true });
  for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (const u of [-1.6, 1.6]) bx('dark', frame(tx + nx * 4.0, ty, tz + nz * 4.0, nx, nz), u - 0.25, u + 0.25, 9, 21, 0, 0.06, { c: '#24272a', noao: true });
  for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) bx('mlSky', frame(tx + nx * 4.03, ty, tz + nz * 4.03, nx, nz), -1.5, 1.5, 0, 3.4, 0, 0.05);
  yield* pauseModel();
  // the boulevard: pink paving out to the car park, palms both sides
  const bn = [tw.e.nx, tw.e.nz], bu = [tw.e.ux, tw.e.uz];
  { const rows = []; for (let s = 10; s <= 100; s += 6) { const cx = tx + bn[0] * s, cz = tz + bn[1] * s; rows.push([-5.5, 5.5].map(u => { const x = cx + bu[0] * u, z = cz + bu[1] * u; return [x, groundY(x, z) + 0.06, z]; })); }
    gridMesh('mlPink', rows, (i, j, p) => [p[0] / 3, p[2] / 3], { flip: true });
    for (let s = 16; s <= 100; s += 12) for (const u of [-7, 7]) { const x = tx + bn[0] * s + bu[0] * u, z = tz + bn[1] * s + bu[1] * u; palmTree(x, groundY(x, z), z, 8 + ((s * 7) % 3)); } }
  yield* pauseModel();
  // the wave canopy over the curved entrance, on slanted white posts
  { const cx = FORUM_BULGE.reduce((s, p) => s + p[0], 0) / FORUM_BULGE.length, cz = FORUM_BULGE.reduce((s, p) => s + p[1], 0) / FORUM_BULGE.length;
    const w = wallAt(F, cx, cz), M = frame(cx, groundY(cx, cz), cz, w.e.nx, w.e.nz), rows = [];
    // The wave is linear along each row of constant x. Retain the
    // support line at z=10, interpolating the straight spans in between.
    for (const z of [-6, 4, 10, 16]) { const r = []; for (let x = -20; x <= 20; x += 2.5) r.push([x, 9.8 + 1.3 * Math.sin((x + 20) / 40 * PI * 1.5) * (0.5 + z / 30) + z * 0.1, z]); rows.push(r); }
    gridMesh('mlCanopyUnder', rows, (i, j, p) => [p[0] / 4, p[2] / 4], { M });
    gridMesh('mlSteel', rows.map(r => r.map(p => [p[0], p[1] + 0.35, p[2]])), (i, j, p) => [0, 0], { M, flip: true });
    for (const x of [-17, -9, -1, 7, 15]) { const P0 = [x - 1.5, -.5, 12], top = rows[2][Math.round((x + 20) / 2.5)]; const dx = top[0] - P0[0], dy = top[1] - P0[1], dz = top[2] - P0[2], L = Math.hypot(dx, dy, dz);
      const R = new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), new THREE.Vector3(dx, dy, dz), new THREE.Vector3(0, 1, 0)); R.multiply(new THREE.Matrix4().makeRotationX(-PI / 2)); R.setPosition(P0[0], P0[1], P0[2]);
      cyl('mlSteel', 0.22, 0.3, L, 8, { M: new THREE.Matrix4().multiplyMatrices(M, R), noao: true }); }
    // Close the recess between the rounded wings. A flat pane on the
    // canopy axis used to stick out several metres into the plaza.
    const [ax,az] = F[54], [ex,ez] = F[57], dx = ex-ax, dz = ez-az;
    const width = Math.hypot(dx,dz), x = (ax+ex)/2, z = (az+ez)/2;
    const face = frame(x, groundY(x,z), z, dz, -dx);
    bx('flat', face, -width/2, width/2, -.6, 7.7, -2.4, .24, { c: '#24323b' });
    vestibule(face, width, 7.7);
    bx('mlSteel', face, -width/2, width/2, 7.35, 7.7, -.1, .45);
  }
  yield* pauseModel();
  // the round piazza inside, and the plant on the roofs
  dome(FORUM_RING, yT, 16, 'mlPanel', { k: 0.16, drum: 0.8 });
  const clear = (x, z) => Math.hypot(x - FORUM_RING[0], z - FORUM_RING[1]) > 20 && !inPoly(x, z, FORUM_CINEMA);
  const ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
  yield* roofKit(F, yT + 0.06, 9731, clear, { ang, dens: 0.6, step: 12 });
  yield* roofKit(FORUM_CINEMA, yC + 0.06, 9732, () => true, { ang, dens: 0.5 });
  yield* pauseModel();
  // the white steel pergola over the north-west entrance
  { const p = lerp2(F[63], F[66], 0.5), M = entrance(F, p[0], p[1], 12, 5.5, { cc: '#d9d9d4' });
    for (let k = 0; k <= 8; k++) { const x = -9 + k * 2.25; box('mlSteel', 0.25, 0.4, 13, { M, p: [x, 9 + k * 0.15, 4.5], rx: -0.18, noao: true }); }
    for (let k = 0; k <= 5; k++) box('mlSteel', 19, 0.3, 0.25, { M, p: [0, 9.2 + k * 0.05 + (5 - k) * 0.38 * 0, -1 + k * 2.4], rx: 0, noao: true });
    for (const s of [-1, 1]) { const R = new THREE.Matrix4().makeRotationZ(s * 0.25); R.setPosition(s * 8.5, 0, 10); cyl('mlSteel', 0.25, 0.35, 10.2, 8, { M: new THREE.Matrix4().multiplyMatrices(M, R) }); } }
  for (const Pk of PARK_FORUM) yield* parkLamps(Pk, F, 9733);
  const o = yield* endSteps('Forum Palermo');
  o.userData.solids = [[F.flat(), null, yT], [FORUM_CINEMA.flat(), null, yC], [[tx - 4, tz - 4, tx + 4, tz - 4, tx + 4, tz + 4, tx - 4, tz + 4], null, ty + 27]];
  return o;
}
// a palm: a leaning ringed trunk and a crown of drooping fronds
function palmTree(x, y, z, h) {
  palm(x, y, z, h, { r: x });
}

// ====================================================================================================
// 3. La Torre
// ====================================================================================================
const TW = FP_TORREW, TE = FP_TORREE, TB = FP_TORREBRIDGE;
const TORRE_FAN = lerp2(TE[14], TE[15], .5);

function* buildTorre() {
  mats();
  const gW = groundOf(TW), gE = groundOf(TE), yW = gW.avg + 9.5, yE = gE.avg + 9.5;
  begin(Math.min(gW.lo, gE.lo));
  hall(TW, gW.lo - 0.6, yW, 'mlBrick', { roof: 'mlDeckPlain', cope: '#f1efe9', plinth: 0.7, pc: '#a9a59b' });
  hall(TE, gE.lo - 0.6, yE, 'mlBrick', { roof: 'mlDeckPlain', cope: '#f1efe9', plinth: 0.7, pc: '#a9a59b' });
  yield* pauseModel();
  // the car parks on the roofs: parapet rails, bay lines, solar canopies in rows, lamp posts
  for (const [P, y, seed] of [[TW, yW, 9741], [TE, yE, 9742]]) {
    const e = edgesOf(P).sort((a, b) => b.L - a.L)[0], ux = e.ux, uz = e.uz, vx = -uz, vz = ux, cx = P.reduce((s, p) => s + p[0], 0) / P.length, cz = P.reduce((s, p) => s + p[1], 0) / P.length;
    for (const ed of edgesOf(P)) if (ed.L > 1) bx('flat', frame(ed.mx, y + 0.75, ed.mz, ed.nx, ed.nz), -ed.L / 2, ed.L / 2, 0, 0.35, -0.4, -0.25, { c: '#9aa0a3', noao: true });
    for (let k = -14; k <= 14; k++) {
      yield* pauseModel();
      const px = cx + vx * k * 17, pz = cz + vz * k * 17;
      for (const [s0, s1] of cutLine(px, pz, ux, uz, P)) {
        if (s1 - s0 < 16) continue;
        const L = s1 - s0 - 8, m = (s0 + s1) / 2, M = frame(px + ux * m, y + 0.06, pz + uz * m, vx, vz);
        for (const dv of [-5.6, 5.6]) for (let s = -L / 2; s <= L / 2; s += 2.5) {
          panel('flat', 0.12, 4.8, { M, p: [s, 0.03, dv + 2.4], rx: -PI / 2, c: '#e9e7e0' });
        }
        for (let s = -L / 2 + 5; s <= L / 2 - 5; s += 12.5) {
          if (!inPoly(px + ux * (m + s), pz + uz * (m + s), P)) continue;
          box('mlSolar', 10, 0.12, 6.4, { M, p: [s, 3.6, 0], rx: 0.12, noao: true });
          for (const dx of [-3.5, 3.5]) bx('mlAC', M, s + dx - 0.12, s + dx + 0.12, 0, 3.7, -0.12, 0.12, { c: '#d9dbd8' });
        }
        for (let s = -L / 2 + 11; s <= L / 2 - 5; s += 25) { const lx = px + ux * (m + s) + vx * 9, lz = pz + uz * (m + s) + vz * 9; if (inPoly(lx, lz, P)) { cyl('mlAC', 0.09, 0.12, 6, 6, { p: [lx, y, lz], c: '#8d9294' }); box('mlLamp', 0.6, 0.15, 0.3, { p: [lx, y + 6, lz] }); } }
      }
    }
  }
  yield* pauseModel();
  // the glazed bridge over the canal, under a curved metal roof
  { const m0 = lerp2(TB[0], TB[3], 0.5), m1 = lerp2(TB[1], TB[2], 0.5), dx = m1[0] - m0[0], dz = m1[1] - m0[1], L = Math.hypot(dx, dz), W = Math.hypot(TB[3][0] - TB[0][0], TB[3][1] - TB[0][1]);
    const yb = Math.max(groundY(m0[0], m0[1]), groundY(m1[0], m1[1])), M = frame((m0[0] + m1[0]) / 2, yb, (m0[1] + m1[1]) / 2, dz / L, -dx / L), hl = L / 2 + 1;
    bx('mlBrick', M, -hl, hl, -6, 0.6, -W / 2, W / 2);
    for (const s of [-1, 1]) panel('mlShop', 2 * hl, 5, { M: new THREE.Matrix4().multiplyMatrices(M, new THREE.Matrix4().makeRotationY(s > 0 ? 0 : PI)), p: [0, 0.6, W / 2 - 0.6], uvo: [0, .64], uvk: [2, .35] });
    const rows = []; for (const x of [-hl - 1, hl + 1]) { const r = []; for (let k = 0; k <= 14; k++) { const a = k / 14 * PI; r.push([x, 5.6 + Math.sin(a) * 3.2, -Math.cos(a) * (W / 2 + 0.8)]); } rows.push(r); }
    gridMesh('mlMetal', rows, (i, j, p) => [j * 0.5, i * 4], { M });
    // Seat the uprights in the brick plinth and the beam under the
    // barrel roof, omitting the concealed cylinder end caps.
    for (const s of [-1, 1]) {
      bx('mlSteel', M, -hl-.15, hl+.15, 5.48, 5.68, s*(W/2-.62), s*(W/2+.8));
      for (let x = -hl; x <= hl; x += 3.5)
        cyl('mlSteel', .12, .12, 5, 6, { M, open: true, p: [x, .56, s * (W/2-.3)] });
    }
  }
  yield* pauseModel();
  // the fan-shaped piazza in front of the east hall
  { const w = wallAt(TE, TORRE_FAN[0], TORRE_FAN[1]), c = [w.px, w.pz], rows = [], a0 = Math.atan2(w.e.nz, w.e.nx);
    for (let r = 0; r <= 22; r += 2.75) { const row = []; for (let k = 0; k <= 16; k++) { const a = a0 - PI / 2 + k / 16 * PI, x = c[0] + Math.cos(a) * Math.max(r, 0.5), z = c[1] + Math.sin(a) * Math.max(r, 0.5); row.push([x, groundY(x, z) + 0.07, z]); } rows.push(row); }
    gridMesh('mlFan', rows, (i, j, p) => [p[0] / 3, p[2] / 3], {});
    entrance(TE, c[0], c[1], 14, 5.2, { cc: '#f1efe9' });
    // the entrance's curved metal canopy, as in the photos
    const M = w.M, rr = []; for (const x of [-12, 12]) { const r = []; for (let k = 0; k <= 10; k++) { const a = k / 10 * PI * 0.55; r.push([x, 7.2 + Math.sin(a) * 2.4, Math.cos(a) * -1 + k * 0.9]); } rr.push(r); }
    gridMesh('mlMetal', rr, (i, j, p) => [j * 0.5, i * 4], { M });
    for (const x of [-10, 0, 10]) cyl('mlSteel', 0.18, 0.18, 10.1, 8, { M, p: [x, -.5, 8.6] }); }
  yield* pauseModel();
  // the other entrances: the south end of the west hall, the bridge's west side
  entrance(TW, TW[0][0] + 6, TW[0][1] - 10, 12, 5.2, { cc: '#f1efe9' });
  entrance(TW, -5404, -2176, 10, 5.2, { cc: '#f1efe9' });
  for (const Pk of PARK_TORRE) yield* parkLamps(Pk, TW, 9743);
  const o = yield* endSteps('La Torre');
  o.userData.solids = [[TW.flat(), null, yW], [TE.flat(), null, yE]];
  return o;
}

// (each anchor lies in the tile that holds its generic building, which the model replaces)
export const MALL_LANDMARKS = [
  { name: "Conca d'Oro", x: -4672, z: -7496, radius: 210, skipIds: ['w242727204'], ...streamed(buildConca) },
  { name: 'Forum Palermo', x: 4465, z: 2979, radius: 230, skipIds: ['w182699073'], ...streamed(buildForum) },
  { name: 'La Torre', x: -5330, z: -2060, radius: 200, skipIds: ['w197367305'], ...streamed(buildTorre) },
];
