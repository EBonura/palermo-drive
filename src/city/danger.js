// Danger zones: every place in the city has a level 1 (quiet) to 5 (the ZEN), looked up by position from the grid baked by tools/danger.py
// (src/city/danger-data.js, from the ISTAT UPL outlines; docs/danger.md). It is a game-design call: IDISE measures hardship, not crime.
//   dangerAt(x, z) -> 1..5, areaAt(x, z) -> the area's name ('' where there is no data), wakeSpot(roadVerts, x, z) -> [x, z, th] just outside the area (where the drunk wake up)
// THE STREET'S TEMPER (the owner, 11 Dec 2026). The quarter no longer watches how the player drives: that is the police's alone (src/police/police.js). The level only counts on
// foot, through the Cafuḍḍa and the Sciarra: streetOdds(x, z) says how likely someone slapped slaps back or runs off (src/streetlife/pedestrians.js), how often somebody stops the player
// who walks about a bad quarter (the fermo: a Sciarra that starts at once), how many come, and how likely others join a Sciarra (src/sciarra/sfida.js). A lost Sciarra in the street
// costs cashLoss(level, cash) ('pd-fermo-lost', src/player/vehicle-events.js). There is no score, no eyes, no picciotti on scooters any more.
// createDanger({ car }) -> { level() }. Test link: ?danger=1..5 forces the level everywhere; ?fermofast: somebody stops you within seconds, wherever the level allows it.
import { CELL, X0, Z0, W, H, ALPHA, NAMES, LEVELS, GRID } from './danger-data.js';
import { GANG_LOSS } from '../progress/economy.js';
import { covering } from '../ui/transition.js';

const Q = new URLSearchParams(location.search);
const FORCED = Math.min(5, Math.max(0, Math.round(+Q.get('danger')) || 0)), FAST = Q.has('fermofast');
const PI = Math.PI;

// ---------- the grid: UPL index per cell, decoded once ----------
const cells = new Uint8Array(W * H);
for (let i = 0, p = 0; i < GRID.length;) {   // symbol + run length, repeated
  const s = GRID[i++]; let n = 0; while (i < GRID.length && GRID.charCodeAt(i) >= 48 && GRID.charCodeAt(i) <= 57) n = n * 10 + GRID.charCodeAt(i++) - 48;
  cells.fill(ALPHA.indexOf(s), p, p + n); p += n;
}
const upl = (x, z) => {   // UPL index at a point, 0 where there is no data
  const c = Math.floor((x - X0) / CELL), r = Math.floor((z - Z0) / CELL);
  return c < 0 || r < 0 || c >= W || r >= H ? 0 : cells[r * W + c];
};
export const dangerAt = (x, z) => FORCED || LEVELS[upl(x, z)];
export const areaAt = (x, z) => NAMES[upl(x, z)];
export const areaId = upl;

// the screen is covered: the loading screen, the title, or a transition (src/ui/transition.js says so: this is asked every frame, and a selector query each time was time spent to learn the same thing). #loading stays in the page, hidden with .gone, after the first load (src/loading-tips.js), so it covers only while it is not gone
export const covered = () => !!(document.querySelector('#loading:not(.gone)') || covering() || document.documentElement.classList.contains('pd-title'));
export const toast = (text, sub, neg) => dispatchEvent(new CustomEvent('pd-toast', { detail: { text, sub, neg } }));   // shown by src/events/event-hud.js

// ---------- the rates: the one table to tune by playing ----------
// By the area's level 1..5 (the owner approved these to start with, 11 Dec 2026):
//   back    chance that someone slapped comes back at the player (the runway to a Sciarra)
//   run     chance that they run off shouting instead (what is left of 1: they give a look and an insult, as before)
//   accost  seconds, on average, between two people stopping a player who walks about (0: never). Only where there are people round
//   gang    how many stop the player at once
//   join    chance, at each check during a Sciarra (after 4 to 8 s, then every 8 to 14), that one more comes in; cap: how many may come in over one fight
export const STREET = {
  back: [0.15, 0.3, 0.5, 0.65, 0.8],
  run: [0.6, 0.45, 0.25, 0.12, 0.05],
  accost: [0, 0, 180, 90, 45],
  gang: [1, 1, 1, 2, 2],
  join: [0.1, 0.25, 0.45, 0.65, 0.85],
  cap: [1, 1, 1, 2, 2],     // joiners in one Sciarra at most (it was 1, 1, 2, 3, 4: at the ZEN, with those who start it, "almost endless", the owner, 11 Dec 2026)
  total: [2, 2, 3, 4, 5],   // and people against you in one Sciarra from start to end, joiners counted, at most
  night: 1.3,        // by night the chances count for this much more and the stops come this much sooner
};
let night = false;
addEventListener('pd-time', e => { night = !!(e.detail && e.detail.isNight); });
// The street's patience runs out: every person slapped in the last two minutes (src/sciarra/sfida.js heat, handed over with setStreetHeat) adds HEAT_BACK to the chance that
// the next one comes after you, so that who keeps slapping gets a Sciarra even in a quiet quarter (the owner, 11 Dec 2026: after the first one it was very hard to start another)
const HEAT_BACK = 0.05; let streetHeat = () => 0;
export const setStreetHeat = f => { streetHeat = f; };
export function streetOdds(x, z, level = dangerAt(x, z)) {
  const i = level - 1, k = night ? STREET.night : 1, acc = FAST && STREET.accost[i] ? 4 : STREET.accost[i] / k;
  return { level: i + 1, back: Math.min(0.95, STREET.back[i] * k + HEAT_BACK * streetHeat()), run: STREET.run[i] / k, accost: acc, gang: STREET.gang[i], join: Math.min(0.95, STREET.join[i] * k), cap: STREET.cap[i], total: STREET.total[i] };
}
// Cash lost in a fermo (a Sciarra lost in the street): a share of the wallet, at least MIN and at most MAX, never more than the wallet holds. Level 1 loses nothing.
const LOSS = GANG_LOSS;   // share, min, max (euro) by level (src/progress/economy.js)
export const cashLoss = (lv, cash) => { const [k, lo, hi] = LOSS[lv - 1]; return Math.max(0, Math.min(Math.floor(cash), Math.min(hi, Math.max(lo, Math.round(cash * k))))); };

export function createDanger({ car }) {
  return { level: () => dangerAt(car.x, car.z) };
}

// ---------- where you wake up ----------
// A road point outside the area you were in (no cell of it within 35 m), preferably of a lower level, the nearest one; facing away from where you were.
export function wakeSpot(roadVerts, x, z) {
  const me = upl(x, z), L = dangerAt(x, z), R = 35;
  const outside = (px, pz) => { for (let k = 0; k < 9; k++) { const a = k * PI / 4, id = k === 8 ? upl(px, pz) : upl(px + Math.cos(a) * R, pz + Math.sin(a) * R); if (id === me) return false; } return true; };
  let best = null, bs = Infinity;
  for (let i = 0; i < roadVerts.length; i++) {
    const v = roadVerts[i], d = Math.sqrt((v[0] - x) ** 2 + (v[1] - z) ** 2);
    if (d >= bs || d < 40) continue;
    const s = d + (dangerAt(v[0], v[1]) >= L ? 600 : 0);   // a place as dangerous as this one counts as 600 m farther
    if (s < bs && outside(v[0], v[1])) { bs = s; best = v; }
  }
  let px, pz, th;
  if (best) { px = best[0]; pz = best[1]; th = best[2]; }
  else {   // roads not streamed in: walk straight out of the area
    px = x; pz = z;
    for (let r = 60, f = false; r < 3000 && !f; r += 60) for (let k = 0; k < 16 && !f; k++) { const a = k * PI / 8, qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r; if (outside(qx, qz)) { px = qx; pz = qz; f = true; } }
    th = Math.atan2(px - x, pz - z);
  }
  const ax = px - x, az = pz - z;   // face away from where the block happened
  if (Math.sin(th) * ax + Math.cos(th) * az < 0) th += PI;
  return [px, pz, th];
}
