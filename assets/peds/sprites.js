// The ordered pedestrian cast defines Palermitan character types, outfits and crowd weights per zone.
import { hashString } from '../../src/rng.js';
import { makePerson, PEDESTRIAN_CAST_ID } from './people.js';
import { CELL_U } from './raster.js';
import { assetDefinition } from '../../src/engine/assets/compiled-street.js';
export const CELL_W = CELL_U.w, CELL_H = CELL_U.h, GROUND = CELL_U.ground;
export const POSES = 8, DIRS = 4, DIRS_DRAWN = 3;   // poses: idle, four walking, drink, sit (on the ground, knees up), sit and sip; directions: front, back, left, right (right is the mirror of left)
export const POSE_DRINK = 5, POSE_SIT = 6, POSE_SIT_SIP = 7;
export const POSE_RIDE = 7;   // standing with both hands forward at the handlebar of a monopattino: the slot of sit-and-sip, which the riders (none can sit or hold a drink) do not use
export const POSE_UP = 5, POSE_JUMP = 6, POSE_SIDE = 7;   // the dancers' own cells (src/pedestrians.js): arms up on the accent, a hop, the arms out to the side; the slots of drink, sit and sit-and-sip, which no dancer uses
export const DANCE_CAST = [106, 70, 60, 19, 62, 41, 30, 124, 73, 16, 88, 68];   // the entries of the cast (numbers in VARIANTS) who dance in Piazza Bellini, ordinary people of the crowd (src/dancers.js): the six men first, then the six women. The LPC atlas holds the dance cells for these entries only; none of them sits, holds a drink or rides, whose cells the dance poses share
export const RIDE_TYPES = ['teen', 'teen2', 'ragazzo', 'ragazzo2', 'skinny', 'motorino', 'summer_m', 'summer_w', 'borsa', 'shopper'];   // who rides the monopattini of the traffic (src/pedestrians.js spawnRider); the LPC atlas holds the ride cell for these only
export const CELLS_PER_ENTRY = DIRS_DRAWN * POSES;   // cell number inside an entry = direction * POSES + pose
export const FRONT = 0, BACK = 1, LEFT = 2, RIGHT = 3;

const { castSize, types } = assetDefinition(PEDESTRIAN_CAST_ID);
export const CAST_SIZE = castSize;
const sum = weights => weights.reduce((total, weight) => total + weight, 0);
function castWeight({ dayWeights, nightWeights, nightMultiplier = 1 }) {
  // The fallback nightlife extension affects spawning only. An explicit night table also contributes to allocation.
  const night = nightWeights ?? dayWeights.map(weight => weight * nightMultiplier);
  return sum(dayWeights) + sum(night) * 0.6;
}

export const VARIANTS = [];
{
  const tot = types.reduce((a, type) => a + castWeight(type), 0);
  for (const { appearance: t, dayWeights, nightWeights, nightMultiplier = 1, pubNightWeight = 0, minimumEntries = 1, sitting = false } of types) {
    const n = t.gen === false || t.chair ? 1 : t.pair ? 2 : Math.max(minimumEntries, Math.min(5, Math.round(CAST_SIZE * castWeight({ dayWeights, nightWeights, nightMultiplier }) / tot)));
    const wz = [...dayWeights, dayWeights[3]];
    const wn = nightWeights ?? [...dayWeights.map(weight => weight * nightMultiplier), pubNightWeight];
    for (let k = 0; k < n; k++) {
      const seed = hashString(t.id) + k * 7919;
      let sp;
      if (t.pair) sp = { ...t, pair: t.pair.map((p, i) => makePerson({ ...p, sex: i ? 'f' : 'm', age: 'young', gen: true }, k + i, seed + i * 101)), skin: '#000', top: '#000', bottom: { type: 'trousers', col: '#000' }, shoes: '#000', hair: '#000' };
      else { sp = makePerson(t, k, seed); if (t.bare) sp.top = sp.skin; }
      sp.n = n; sp.w = wz.map(x => x / n); sp.wn = wn.map(x => x / n);
      sp.sit = !sp.pair && !sp.dog && !sp.chair && !sp.stroller && !t.run && !(t.hat && (t.hat.type === 'peaked' || t.hat.type === 'helmet')) && (!!sp.drink || sitting);   // can sit on the ground (spawnCrowd pose 'sit'): people with a drink and the young everyday types
      sp.ride = RIDE_TYPES.includes(t.id); sp.dance = DANCE_CAST.includes(VARIANTS.length);
      VARIANTS.push(sp);
    }
  }
}
export const ROWS = VARIANTS.length;
export const variantsOf = id => { const r = []; for (let i = 0; i < VARIANTS.length; i++) if (VARIANTS[i].id === id) r.push(i); return r; };
