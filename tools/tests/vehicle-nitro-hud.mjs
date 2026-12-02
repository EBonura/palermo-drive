import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Exercise the real frame update with a small DOM stand-in, including a pause
// while the values continue to change and the subsequent return to play.
const source = readFileSync(new URL('../../src/vehicles/vehicle.js', import.meta.url), 'utf8');
const update = source.match(/    if \(active === nosHidden\)[\s\S]*?(?=    return car\.onFoot)/)?.[0];
const state = source.match(/  let nosShown = [^\n]+/)?.[0];
assert.ok(update, 'nitro HUD frame update');
assert.ok(state, 'nitro HUD state');
const create = new Function(`
  const writes = [], classes = new Set();
  const nosEl = { hidden: true, classList: { toggle(name, on) { writes.push([name, on]); if (on) classes.add(name); else classes.delete(name); } } };
  const nosFill = { style: { setProperty(name, value) { writes.push(['fill', value]); } } };
  const nosOver = { style: { setProperty(name, value) { writes.push(['overfill', value]); } } };
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  ${state}
  return { frame(car, active) { ${update} }, writes, classes, nosEl };
`);
const hud = create();
const car = { flying: false, agl: 0, nosFreeT: 0, nos: 0.1, nosAmt: 0, nosMax: 2 };
hud.frame(car, true);
assert.equal(hud.nosEl.hidden, false);
assert.equal(hud.classes.has('low'), true);
hud.writes.length = 0;
for (let i = 0; i < 120; i++) hud.frame(car, true);
assert.equal(hud.writes.length, 0, 'unchanged gauge does not write attributes or styles');
hud.frame({ ...car, nos: 1, nosAmt: 0.5 }, false);
assert.equal(hud.nosEl.hidden, true);
for (let i = 0; i < 120; i++) hud.frame({ ...car, nos: i / 120, nosAmt: i / 120 }, false);
assert.equal(hud.writes.length, 0, 'hidden gauge defers values and classes');
hud.frame({ ...car, nos: 1, nosAmt: 0.5 }, true);
assert.equal(hud.nosEl.hidden, false);
assert.deepEqual([...hud.classes].sort(), ['full', 'on']);
assert.ok(hud.writes.some(([name, value]) => name === 'fill' && value === 1), 'reopening renders current fill');
console.log('Nitro HUD avoids unchanged frame writes and retains current state after reopening.');
