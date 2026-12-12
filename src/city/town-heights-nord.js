// Towns beyond the lidar coverage (13 Dec 2026, lane nord). Their buildings carry only the generic estimate (11.2, 14.6, 18.0 or 21.4 m, or 3.9 and 7.3 m for small ones), which drew every house
// as a 4 to 6 storey block (Isola delle Femmine, Mapillary c29: two-storey houses). Counted per area, the share on estimates is 98% at Isola delle Femmine, 100% at Capaci and Altofonte, 89% at
// Monreale, 73% at Villabate. Here the height of an estimated building in these areas is chosen by a hash of its id from a storey mix read off Mapillary photos of each town:
//   Isola delle Femmine (9 photos): mostly one to three storeys, a few blocks of four.  Capaci (2 photos): three to four storeys along the main street.  Monreale (9 photos): dense three and four storeys, some two and five.
// Sheds (under 35 m2) and big footprints (over 900 m2, halls and schools) keep their estimate. Not verified per building: which house is which.
const GENERIC = new Set([3.9, 7.3, 11.2, 14.6, 18, 21.4]);
const AREAS = [
  { x: [-6560, -5900], z: [3380, 4060], mix: [0, 0, 0.5, 1], any: true },              // Monreale old town: 3 or 4 storeys whatever the footprint (merged blocks included), Mapillary m0 to m5, mm0 to mm2
  { x: [5500, 8100], z: [2800, 5400], mix: [0.1, 0.45, 0.85, 1] },                       // Villabate
  { x: [-10300, -9450], z: [-9400, -8800], mix: [0.25, 0.70, 0.95, 1] },            // Isola delle Femmine: cumulative share of 1, 2, 3, 4 storeys
  { x: [-10350, -9450], z: [-6800, -5000], mix: [0, 0.15, 0.55, 1] },                // Capaci: up to 4 storeys
  { x: [-7500, -5200], z: [2500, 4900], mix: [0, 0.20, 0.60, 1] },                  // Monreale: 2 to 4 storeys, photos show an even 3 to 4
  { x: [-7300, -5300], z: [7600, 9200], mix: [0, 0.20, 0.60, 1] },                  // Altofonte
];
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10007) / 10007; };
export function townHeight(b, skip) {
  if (skip || b.n || (b.t && !/^(apartments|house|residential|detached|semidetached_house|yes)$/.test(b.t)) || b.r !== undefined || b.lv !== undefined || !GENERIC.has(b.h)) return 0;
  const p = b.p; let cx = 0, cz = 0; const n = p.length / 2; for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; } cx /= n; cz /= n;
  const A = AREAS.find(a => cx > a.x[0] && cx < a.x[1] && cz > a.z[0] && cz < a.z[1]); if (!A) return 0;
  let s = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; s += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; } s = Math.abs(s) / 2;
  if (s < 35 || (s > 900 && !A.any)) return 0;
  // by block: the storeys come from a 60 m cell, so a street reads even; one house in three differs by one storey
  const uc = hash('c' + Math.floor(cx / 60) + ',' + Math.floor(cz / 60)), pick = (u) => { let f = 1; while (f < A.mix.length && u >= A.mix[f - 1]) f++; return f; };
  let fl = pick(uc); const v = hash(b.id); if (v > 0.8) fl += 1; else if (v > 0.6) fl -= 1; fl = Math.max(1, Math.min(A.mix.length, fl));
  return Math.round((fl * 3.1 + 1.0) * 10) / 10;
}
