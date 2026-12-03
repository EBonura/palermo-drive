import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPipMeter, formatClock, missionDistance, missionDistanceTo, showRaceResult, timedRouteCard } from '../../src/hud.js';
import { advanceRaceCheckpoints, stopMissionRoute } from '../../src/route-guide.js';
import { setText } from '../../src/ui/components.js';

{
  const state = { cpi: 0, total: 25 }, passed = [];
  const notify = (_state, next) => passed.push(next);
  advanceRaceCheckpoints(state, [10, 20, 25], 2, notify);
  assert.deepEqual(passed, [1, 2], 'one update can cross multiple checkpoints without counting the finish');
  state.total = 5;
  advanceRaceCheckpoints(state, [10, 20, 25], 2, notify);
  assert.equal(state.cpi, 2, 'backtracking does not reopen checkpoints');
}

const leashMethod = readFileSync(new URL('../../src/event-hud.js', import.meta.url), 'utf8').match(/    leash\(on, big, sub\) \{.*\},/)?.[0];
assert.ok(leashMethod, 'leash update');
const createLeash = new Function('setText', `
  let writes = 0, leashOn = false;
  const text = () => { let value = ''; return { get textContent() { return value; }, set textContent(v) { writes++; value = v; } }; };
  const leashB = text(), leashS = text(), classes = new Set();
  const leashEl = { classList: { add: name => classes.add(name), remove: name => classes.delete(name) } };
  const api = { ${leashMethod} };
  return { api, leashB, leashS, classes, writes: () => writes };
`);
const leash = createLeash(setText);
leash.api.leash(true, 12, 'Return');
const leashWrites = leash.writes();
for (let i = 0; i < 120; i++) leash.api.leash(true, 12, 'Return');
assert.equal(leash.writes(), leashWrites, 'unchanged numeric leash text is not rewritten');
leash.api.leash(false); leash.api.leash(true, 4, 'Come back');
assert.deepEqual([leash.leashB.textContent, leash.leashS.textContent, leash.classes.has('on')], ['4', 'Come back', true]);

const samples = [0, 0.1, 0.999, 1, 1.99, 14.99, 15, 59.99, 60, 61.25, 99.02, 5960.75];
for (const seconds of samples) {
  const baseline = Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  assert.equal(formatClock(seconds), baseline);
  assert.equal(formatClock(seconds, true), baseline + '.' + String(Math.floor((seconds % 1) * 10)));
}
assert.deepEqual([0, 2.499, 2.5, 987.5, 999, 1000, 1049, 1051, 11102].map(missionDistance),
  ['0 m', '0 m', '5 m', '990 m', '1000 m', '1,0 km', '1,0 km', '1,1 km', '11,1 km']);
for (const [x, z] of [[12, -9], [1012, -9], [-10, 1250]]) {
  assert.equal(missionDistanceTo({ x: 12, z: -9 }, x, z), missionDistance(Math.hypot(x - 12, z + 9)));
}

const target = { x: 10, z: 20 };
for (const lowAt of [12, 15, 40]) {
  for (const left of [-0.5, 0, lowAt - 0.1, lowAt, lowAt + 0.1, 61.25]) {
    const time = Math.max(0, left);
    const clock = Math.floor(time / 60) + ':' + String(Math.floor(time % 60)).padStart(2, '0');
    const card = { label: 'Job', title: 'Destination', sub: '10 m', time: clock, low: left < lowAt, frac: left / 90, target };
    assert.deepEqual(timedRouteCard('Job', 'Destination', '10 m', target, left, 90, lowAt), card);
    assert.deepEqual(timedRouteCard('Job', 'Destination', '10 m', target, left, 90, lowAt, ['Fare']),
      { ...card, ledger: ['Fare'] });
  }
}
for (const [marker, alwaysDrop] of [[target, false], [null, true], [null, false]]) {
  const steps = [];
  const X = { destMarker: marker, destBeacon: { show: on => steps.push(['beacon', on]) },
    dropMarker: value => steps.push(['drop', value]), guide: { off: () => steps.push(['guide', X.destMarker]) } };
  stopMissionRoute(X, alwaysDrop);
  assert.deepEqual(steps, [['beacon', false], ...(marker || alwaysDrop ? [['drop', marker]] : []), ['guide', null]]);
}

const trace = [];
const element = id => ({ id, style: {}, get offsetWidth() { trace.push([id, 'layout']); return 1; }, classList: {
  toggle: (...args) => trace.push([id, 'toggle', ...args]),
  add: css => trace.push([id, 'add', css]), remove: css => trace.push([id, 'remove', css]),
} });
const flash = element('flash');
globalThis.document = { createElement: () => flash, body: { appendChild: node => trace.push([node.id, 'append']) } };
const eyes = Array.from({ length: 5 }, (_, i) => element('eye' + i));
const sirens = Array.from({ length: 5 }, (_, i) => element('siren' + i));
const eyeCount = createPipMeter(eyes, count => count === 5 ? 'red' : 'orange', 3);
const sirenCount = createPipMeter(sirens, () => 'pink');
const fill = (prefix, count) => Array.from({ length: 5 }, (_, i) => [prefix + i, 'toggle', 'f', i < count]);
const pop = id => [[id, 'remove', 'pd-pop'], [id, 'layout'], [id, 'add', 'pd-pop']];
const flashSteps = [['flash', 'remove', 'on'], ['flash', 'layout'], ['flash', 'add', 'on']];

eyeCount(0); eyeCount(0); sirenCount(1);
assert.deepEqual(trace.splice(0), [...fill('eye', 0), ...fill('siren', 1)]);
eyeCount(2);
assert.deepEqual(trace.splice(0), [...pop('eye0'), ...pop('eye1'), ['pd-pips-flash', 'append'], ...flashSteps, ...fill('eye', 2)]);
assert.match(flash.style.boxShadow, /orange$/);
eyeCount(5);
assert.deepEqual(trace.splice(0), [...pop('eye2'), ...pop('eye3'), ...pop('eye4'), ...flashSteps, ...fill('eye', 5)]);
assert.match(flash.style.boxShadow, /red$/);
eyeCount(1); sirenCount(2); sirenCount(2);
assert.deepEqual(trace.splice(0), [...fill('eye', 1), ...pop('siren1'), ...flashSteps, ...fill('siren', 2)]);
assert.match(flash.style.boxShadow, /pink$/);

const T = (_it, en) => en, hud = { result: (...args) => trace.push(['result', ...args]), burst: () => trace.push(['burst']) };
const win = { place: 1, prize: 165, t: 60.25 }, loss = { place: 5, prize: 0, t: 300 };
showRaceResult(win, 'Pedalò race', true, T, hud);
showRaceResult(loss, 'Sprint', false, T, hud);
assert.deepEqual(win.hudO, { frac: null, target: null, label: 'Pedalò race', title: 'Place 1!', sub: '', time: '1:00.2' });
assert.deepEqual(loss.hudO, { frac: null, target: null, label: 'Sprint', title: 'Time is up', sub: '', time: '' });
assert.deepEqual(trace.splice(0), [
  ['result', 'Place 1!', [['Time', '1:00.2'], ['Prize', '€ 165', true]], 5.5, 'cash'],
  ['burst'],
  ['result', 'Time is up', [['Time', '-'], ['No prize, try again', '', true]], 5.5, 'fail'],
]);

const { availableByTime, holdToAccept } = await import('../../src/event-calls.js');
const slot = { holdT: 0 };
let reads = 0, velocity = 2.19;
const speed = () => { reads++; return velocity; };
assert.equal(holdToAccept(slot, true, speed, 0.35), false);
assert.equal(holdToAccept(slot, true, speed, 0.001), true);
assert.equal(holdToAccept(slot, false, speed, 1), false);
assert.equal(reads, 2, 'unarmed or out-of-range does not request speed');
assert.equal(slot.holdT, 0);
velocity = 2.2;
assert.equal(holdToAccept(slot, true, speed, 1), false);
assert.equal(slot.holdT, 0);
for (const night of [true, false]) {
  assert.equal(availableByTime({}, night), true);
  assert.equal(availableByTime({ night: true }, night), night);
  assert.equal(availableByTime({ day: true }, night), !night);
  assert.equal(availableByTime({ day: true, night: true }, night), false);
}

console.log('Mission clock, race results, caller thresholds and eye/siren animation match the legacy contract.');
