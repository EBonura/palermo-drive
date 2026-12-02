import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Reference traces describe the two independent implementations at 077719d.
const daynight = readFileSync(new URL('../../src/daynight.js', import.meta.url), 'utf8');
const discSource = daynight.match(/function paintLampDisc\(g, x, z, rad\) \{[\s\S]*?\n\}/)?.[0];
assert.ok(discSource, 'lamp-disc painter');
const disc = new Function(`${discSource}; return paintLampDisc;`)();
function discTrace(args) {
  const log = [], gradient = { addColorStop: (...v) => log.push(['stop', ...v]) };
  const g = {
    createRadialGradient: (...v) => (log.push(['gradient', ...v]), gradient),
    set fillStyle(v) { log.push(['fillStyle', v === gradient]); },
    fillRect: (...v) => log.push(['fillRect', ...v]),
  };
  disc(g, ...args);
  return log;
}
for (const [x, z, r] of [[0, 0, 1], [9.33, -51.8, 13.2], [-239.12, 125.77, 0.5]]) {
  assert.deepEqual(discTrace([x, z, r]), [
    ['gradient', x, z, 0, x, z, r], ['stop', 0, 'rgba(255,0,0,0.5)'],
    ['stop', 0.5, 'rgba(255,0,0,0.2)'], ['stop', 1, 'rgba(255,0,0,0)'],
    ['fillStyle', true], ['fillRect', x - r, z - r, r * 2, r * 2],
  ]);
}

const ui = readFileSync(new URL('../../src/ui.js', import.meta.url), 'utf8');
const entrySource = ui.match(/  function enterTurntable\(screen\) \{[\s\S]*?\n  \}/)?.[0];
assert.ok(entrySource, 'turntable entry');
async function entryTrace(screen, initialBusy) {
  const events = [];
  const setup = new Function('events', 'nextTurn', `
    let busy = ${initialBusy}, welPick = 'selected';
    const gesture = () => events.push('gesture');
    const prepareGarageRoom = async () => { await nextTurn(); events.push('prepare-room'); };
    const go = (...args) => events.push(['go', ...args]);
    const garageFrames = async n => events.push(['frames', n]);
    const transition = f => (events.push('transition'), f());
    ${entrySource}
    return { run: screen => enterTurntable(screen), state: () => [busy, welPick] };
  `);
  const entry = setup(events, () => new Promise(resolve => setImmediate(resolve)));
  entry.run(screen);
  await new Promise(resolve => setImmediate(resolve));
  return [events, entry.state()];
}
for (const screen of ['garage', 'welcome']) {
  assert.deepEqual(await entryTrace(screen, true), [[], [true, 'selected']]);
  assert.deepEqual(await entryTrace(screen, false), [
    ['gesture', 'transition', 'prepare-room', ['go', screen, { push: true }], ['frames', 3]],
    [false, screen === 'welcome' ? null : 'selected'],
  ]);
}
console.log('Lamp-disc Canvas commands match 077719d and turntable entry prepares the room before opening.');

const openMissionsSource = ui.match(/  function openMissions\(\) \{[\s\S]*?\n  \}/)?.[0];
assert.ok(openMissionsSource, 'mission list entry');
for (const stay of [true, false]) {
  let resolveJobs;
  const ready = new Promise(resolve => { resolveJobs = resolve; });
  const events = [{ id: 'existing' }], refreshes = [], focused = [];
  const activeElement = { dataset: { go: 'existing' } };
  const msList = {
    scrollTop: 79,
    contains: el => el === activeElement,
    querySelector: selector => ({ focus: options => focused.push([selector, options.preventScroll]) }),
  };
  const setup = new Function('missions', 'msList', 'doc', 'CSS', 'refreshes', `
    const document = doc;
    let cur = 'missions', missionListReady, msRows;
    const renderMissions = options => { msRows = missions.events().slice(); refreshes.push(options); msList.scrollTop = 0; };
    ${openMissionsSource}
    return { openMissions, leave: () => { cur = 'menu'; } };
  `);
  const { openMissions, leave } = setup({ events: () => events, preloadJobs: () => ready }, msList,
    { activeElement }, { escape: value => value }, refreshes);
  openMissions();
  msList.scrollTop = 79;
  if (!stay) leave();
  events.push({ id: 'delivery' });
  resolveJobs();
  await ready;
  assert.deepEqual(refreshes, stay ? [undefined, { keepPrompt: true }] : [undefined]);
  assert.deepEqual(focused, stay ? [['[data-go="existing"]', true]] : []);
  assert.equal(msList.scrollTop, 79);
}
console.log('An open mission list refreshes after job registration and retains focus, prompt and scroll.');
