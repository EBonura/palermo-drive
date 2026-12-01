// The ordered pedestrian cast defines Palermitan character types, outfits and crowd weights per zone.
import { makePerson, hashStr, PEDESTRIAN_CAST_ID } from './people.js';
import { CELL_U } from './raster.js';
import { entries } from '../../src/engine/assets/compiled.js';
export const CELL_W = CELL_U.w, CELL_H = CELL_U.h, GROUND = CELL_U.ground;
export const POSES = 8, DIRS = 4, DIRS_DRAWN = 3;   // poses: idle, four walking, drink, sit (on the ground, knees up), sit and sip; directions: front, back, left, right (right is the mirror of left)
export const POSE_DRINK = 5, POSE_SIT = 6, POSE_SIT_SIP = 7;
export const CELLS_PER_ENTRY = DIRS_DRAWN * POSES;   // cell number inside an entry = direction * POSES + pose
export const FRONT = 0, BACK = 1, LEFT = 2, RIGHT = 3;

const { definition: { castSize, types } } = entries.find(({ definition }) => definition.id === PEDESTRIAN_CAST_ID);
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
      const seed = hashStr(t.id) + k * 7919;
      let sp;
      if (t.pair) sp = { ...t, pair: t.pair.map((p, i) => makePerson({ ...p, sex: i ? 'f' : 'm', age: 'young', gen: true }, k + i, seed + i * 101)), skin: '#000', top: '#000', bottom: { type: 'trousers', col: '#000' }, shoes: '#000', hair: '#000' };
      else { sp = makePerson(t, k, seed); if (t.bare) sp.top = sp.skin; }
      sp.n = n; sp.w = wz.map(x => x / n); sp.wn = wn.map(x => x / n);
      sp.sit = !sp.pair && !sp.dog && !sp.chair && !sp.stroller && !t.run && !(t.hat && (t.hat.type === 'peaked' || t.hat.type === 'helmet')) && (!!sp.drink || sitting);   // can sit on the ground (spawnCrowd pose 'sit'): people with a drink and the young everyday types
      VARIANTS.push(sp);
    }
  }
}
export const ROWS = VARIANTS.length;
export const variantIndex = id => VARIANTS.findIndex(v => v.id === id);
export const variantsOf = id => { const r = []; for (let i = 0; i < VARIANTS.length; i++) if (VARIANTS[i].id === id) r.push(i); return r; };
