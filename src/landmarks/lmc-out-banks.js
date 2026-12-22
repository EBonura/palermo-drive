// The stones in the bank over Via Monte Ercta at the Addaura, and the palms along the garden of Romagnolo (22 Dec 2026). The plants between them, and the photos: src/props/coast-banks.js.
// Not verified: where each palm of Romagnolo stands (the photos show Canary palms and taller, thinner ones in one row, unevenly spaced).
import { armour } from './riprap.js';
import { streamed } from './parts.js';
import { ERCTA, ROMAGNOLO } from '../roads/coast-lines.js';
import { TREE_CLEAR } from '../props/tree-clear.js';
import { defMats as shoreMats } from './lmc-corallo.js';
import { begin, endSteps, pauseModel, collectPart, palm, groundY, initShared } from './lmc-kit.js';

const tileOf = (x, z) => Math.floor(x / 500) + '_' + Math.floor(z / 500);
const lumpy = (x, z) => Math.sin(x * .31 + z * .17) + Math.sin(z * .43 - x * .11) + Math.sin(z * .083) * .8;   // the rock shows in patches a few metres long
function* rocks(key) {
  initShared(); shoreMats();
  const [stones, , near] = yield* armour({ line: ERCTA, from: 2, to: ERCTA.length - 2, seed: 733, ground: groundY, lift: 6, mine: (x, z) => tileOf(x, z) === key && lumpy(x, z) > .75,
    inner: () => 13, outer: () => 5.2, crest: () => -500 });   // (no crest: every stone sits in the slope)
  begin(0);
  if (stones) collectPart('bcScoglio', stones);
  for (const p of near) collectPart('bcScoglio', p);
  yield* pauseModel();
  return yield* endSteps('Via Monte Ercta bank ' + key);
}
function* palms() {
  initShared(); begin(0);
  for (let s = 6, i = 0; s < ROMAGNOLO.length; s += [17, 26, 13, 21, 34][i++ % 5]) { const [x, z] = ROMAGNOLO.at(s, -1.3); palm(x, groundY(x, z), z, [4.6, 7.4, 4.2, 6.2, 5][i % 5]); }
  return yield* endSteps('Romagnolo palms');
}
for (let s = 0; s < ROMAGNOLO.length; s += 7) for (const d of [-3, -10]) { const [x, z] = ROMAGNOLO.at(s, d); TREE_CLEAR.push([x, z, 6]); }   // no big trees between the road and the sea here
const wire = o => o.k === 'f' && Math.abs(o.p[0] - 2919.1) < .5 && Math.abs(o.p[1] - 1410.9) < .5;
export const OUT_BANKS = [
  ...['-4_-17', '-4_-18'].map(key => { const [i, j] = key.split('_').map(Number); return { name: 'Via Monte Ercta bank ' + key, x: i * 500 + 250, z: j * 500 + 250, radius: 360, skipIds: [], ...streamed(() => rocks(key)) }; }),
  { name: 'Romagnolo palms', x: 2806, z: 1354, radius: 150, skipIds: [], clearFences: f => (f || []).filter(o => !wire(o)), ...streamed(palms) },
];
