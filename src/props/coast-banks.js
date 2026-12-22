// The bank over Via Monte Ercta at the Addaura, and the garden between Via Messina Marine and the beach at Romagnolo (22 Dec 2026). The game had a bare slope and a wire fence.
// Mapillary (looked at, not copied): 321732995985251, 497976968062106, 1212900422474899 (long dry grass hanging over the road's edge all the way, thicker tufts and shrubs higher up, rock between them);
// 825151335073617, 154001243363940, 142302771255764 (a loose hedge of tamarisk and oleander behind the pavement, no fence, palms in it).
// 2D sprites only, placed by position hashes, so they are the same on every visit. Not verified: the species.
import { ERCTA, ROMAGNOLO } from '../roads/coast-lines.js';
const GRASS = ['spr_oats', 'spr_grass', 'spr_oats', 'spr_grass_b', 'spr_grass'], HIGH = ['spr_oats', 'spr_grass', 'spr_lentisk', 'spr_oats', 'spr_bush', 'spr_grass', 'spr_fennel', 'spr_ailanthus'];
const HEDGE = ['spr_bush', 'spr_lentisk', 'spr_bush', 'spr_bush', 'spr_fennel_b'];
const BANDS = [
  { line: ERCTA, step: 1.15, rows: [[3.7, GRASS, .95, 1], [5, GRASS, 1.15, .85], [6.8, HIGH, 1.2, .7], [9, HIGH, 1.3, .55], [12, HIGH, 1.4, .4], [-4.2, GRASS, .7, .5]] },
  { line: ROMAGNOLO, step: 1.5, rows: [[-1.6, HEDGE, 1.05, .8], [-3.2, HEDGE, 1.25, .6], [-.5, GRASS, .5, .5]] },
];
// E: { S, spr, hash3, inB, asphalt, over }
export function* coastBanks({ S, spr, hash3, inB, asphalt, over }) {
  let n = 0;
  for (const { line, step, rows } of BANDS) {
    const [ax, az] = line.at(0, 0), [bx, bz] = line.at(line.length - .01, 0);
    if (Math.max(ax, bx) < S.x0 - 20 || Math.min(ax, bx) > S.x1 + 20 || Math.max(az, bz) < S.z0 - 20 || Math.min(az, bz) > S.z1 + 20) continue;
    for (let s = 0, i = 0; s < line.length; s += step, i++) {
      if ((i & 15) === 0 && over()) yield;
      for (const [d, kinds, k, fill] of rows) {
        const a = hash3(i * 1.7, d * 3.1, 51.3), b = hash3(i * .9, d * 5.3, 52.7), c = hash3(i * 2.3, d * 1.9, 53.9);
        if (a > fill) continue;
        const [x, z] = line.at(Math.min(line.length - .01, s + (b - .5) * step), d + (c - .5) * .9);
        if (!S.inBounds(x, z) || inB(x, z) || asphalt(x, z)) continue;
        spr(kinds[Math.floor(b * kinds.length) % kinds.length], x, z, k * (.75 + c * .5), a, b, c); n++;
      }
    }
  }
  return n;
}
