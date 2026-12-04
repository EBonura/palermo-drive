import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import eventPlaces from '../../assets/missions/event-places.json' with { type: 'json' };
import pubPlaces from '../../assets/missions/pub-places.json' with { type: 'json' };
import friendPlaces from '../../assets/missions/friend-places.json' with { type: 'json' };
import lines from '../../assets/missions/lines.json' with { type: 'json' };
import stadium from '../../assets/gameplay/stadium-lines.json' with { type: 'json' };
import economy from '../../assets/gameplay/economy.json' with { type: 'json' };
import danger from '../../assets/gameplay/danger-zones.json' with { type: 'json' };
import online from '../../assets/online/phrases.json' with { type: 'json' };
import delivery from '../../assets/missions/job-delivery.json' with { type: 'json' };
import wanderer from '../../assets/missions/job-wanderer.json' with { type: 'json' };
import { IN, OUT, parseFrame, sayFrame } from '../../src/online/wire.js';
import { loadLegs } from '../route-check/legs.mjs';

function checkPlaces(places) {
  const ids = new Set();
  for (const { id, lat, lon } of places) {
    assert.ok(typeof id === 'string' && id.length && !ids.has(id), 'unique place identifier: ' + id);
    assert.ok(Number.isFinite(lat) && Math.abs(lat) <= 90, 'valid latitude: ' + id);
    assert.ok(Number.isFinite(lon) && Math.abs(lon) <= 180, 'valid longitude: ' + id);
    ids.add(id);
  }
  return ids;
}

const foodIds = checkPlaces(eventPlaces.FOOD_PLACES);
checkPlaces(eventPlaces.TAXI_DESTS);
checkPlaces(eventPlaces.FARE_SPOTS);
checkPlaces(pubPlaces.PUBS);
checkPlaces(friendPlaces.MANCI_SITES);
checkPlaces(friendPlaces.CORNETTI);
checkPlaces([friendPlaces.SANTUZZA, friendPlaces.CARRO]);
for (const id of eventPlaces.HUNT_PLACES) assert.ok(foodIds.has(id), 'known hunt location: ' + id);
assert.equal(new Set(eventPlaces.HUNT_PLACES).size, eventPlaces.HUNT_PLACES.length);
for (const place of eventPlaces.FOOD_PLACES) assert.ok(Object.hasOwn(eventPlaces.ITEMS, place.item), 'food art for ' + place.id);
for (const fare of eventPlaces.FARE_SPOTS) if (fare.nc) assert.ok(Object.hasOwn(lines.NIGHT_CLIENTS, fare.nc), 'dialogue for ' + fare.id);
for (const [language, weight] of lines.NATIONS) {
  assert.ok(typeof language === 'string' && Number.isFinite(weight) && weight > 0);
}
assert.ok(stadium.SCORE.length === 4 && stadium.SCORE.every(label => typeof label === 'string'));

for (const value of [economy.PAY_X, economy.HIT_GAP, economy.FINE_PER_LEVEL, ...Object.values(economy.HIT)]) {
  assert.ok(Number.isFinite(value) && value >= 0);
}
for (const [share, min, max] of economy.GANG_LOSS) {
  assert.ok(Number.isFinite(share) && share >= 0 && share <= 1 && Number.isFinite(min) && Number.isFinite(max) && min <= max);
}
const { ALPHA, GRID, NAMES, LEVELS, W, H, CELL, X0, Z0, NODATA } = danger;
assert.ok([W, H, CELL].every(value => Number.isInteger(value) && value > 0));
assert.ok(Number.isFinite(X0) && Number.isFinite(Z0));
assert.equal(new Set(ALPHA).size, ALPHA.length);
assert.equal(NAMES.length, ALPHA.length);
assert.equal(LEVELS.length, NAMES.length);
assert.equal(LEVELS[0], NODATA);
assert.ok(LEVELS.every(level => Number.isInteger(level) && level >= 1 && level <= 5));
let offset = 0, cells = 0;
for (const run of GRID.matchAll(/([^\d])(\d+)/g)) {
  assert.equal(run.index, offset, 'no gap in the danger grid encoding');
  assert.ok(ALPHA.includes(run[1]) && Number(run[2]) > 0, 'valid danger grid run');
  offset += run[0].length;
  cells += Number(run[2]);
}
assert.equal(offset, GRID.length);
assert.equal(cells, W * H);

const phraseIDs = online.CATEGORIES.flatMap(category => category.phrases).sort((a, b) => a - b);
assert.deepEqual(phraseIDs, online.PHRASES.map((_, index) => index));
assert.ok(online.PHRASES.length <= 256, 'one byte per wire phrase index');
for (const id of phraseIDs) {
  assert.equal(typeof online.PHRASES[id], 'string');
  assert.deepEqual([...sayFrame(id)], [OUT.SAY, id]);
  assert.deepEqual(parseFrame(Uint8Array.of(IN.SAY, 1, 0, id)), { type: IN.SAY, handle: 1, phrase: id });
}
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
// The original job literals also preserve variant order for random selection.
assert.equal(hash(delivery), '1fa7e298a9c8f7bf99c94b4706672363f2edc134fb39077006600dfac8677aac');
assert.equal(hash(wanderer), '7f0001e7ed12847436b0af8b95f9bd0334d529a12a3a93094c834a5e8870678f');
// Existing IDs are an append-only wire contract with earlier clients.
assert.equal(hash(online.PHRASES.slice(0, 32)), 'f4c488e516b575852236ba3d50bab3a1426fb31c06344bff62c2c20f53b55d31');

const current = await loadLegs();
assert.ok(current.baked.length && current.returns.length, 'mission route reader sees the JSON catalog');
if (process.argv[2]) {
  const snapshot = path.resolve(process.argv[2]);
  const load = rel => import(pathToFileURL(path.join(snapshot, rel)).href);
  const cases = [
    ['src/event-places.js', eventPlaces], ['src/pub-places.js', pubPlaces], ['src/friend-places.js', friendPlaces],
    ['src/stadium-lines.js', stadium], ['src/economy.js', economy], ['src/danger-data.js', danger],
    ['src/online/phrases.js', online], ['assets/missions/lines.js', lines],
  ];
  for (const [source, replacement] of cases) {
    const originals = Object.entries(await load(source)).filter(([, value]) => typeof value !== 'function');
    const previous = Object.fromEntries(originals.map(([name, value]) => [name, value instanceof Set ? [...value] : value]));
    for (const fare of previous.FARE_SPOTS ?? []) {
      if (fare.src === 'assets/missions/lines.js PICKUPS') fare.src = 'assets/missions/lines.json PICKUPS';
    }
    assert.deepEqual(replacement, previous, source + ' export values');
    assert.equal(hash(Object.entries(replacement).sort()), hash(Object.entries(previous).sort()), source + ' nested property order');
  }
  const before = await loadLegs(snapshot);
  assert.deepEqual(current.baked, before.baked);
  assert.deepEqual(current.returns, before.returns);
  console.log('Exact legacy equivalence across all eight gameplay data files and route records');
}
console.log('Gameplay data validation passed');
