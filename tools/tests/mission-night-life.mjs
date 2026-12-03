import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import lines from '../../assets/missions/lines.json' with { type: 'json' };

const events = new EventTarget();
globalThis.addEventListener = events.addEventListener.bind(events);
globalThis.removeEventListener = events.removeEventListener.bind(events);
globalThis.dispatchEvent = events.dispatchEvent.bind(events);

const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

const THREE = await import('three');
const { createNightLife } = await import('../../src/missions-night.js');
const zoneKeys = new Set(lines.SPACCIA_ZONES.map(({ lat, lon }) => `${lat}:${lon}`));
const siteKeys = lines.APPARTATI.sites.map(({ lat, lon }) => `${lat}:${lon}`);

function makeLife({ activeZone = false, activeSite = -1 } = {}) {
  const car = { x: 0, z: 0, vx: 0, vz: 0 }, spawned = [], removed = [], walks = [], speech = [], walls = [];
  const pedestrians = {
    spawnScripted(kind, x, z) { const id = spawned.length + 1; spawned.push({ id, kind, x, z }); return id; },
    remove(id) { removed.push(id); }, face() {},
    walkTo(id, x, z, speed, done) { walks.push({ id, x, z, speed, done }); },
  };
  const canvasContext = new Proxy({ createRadialGradient: () => ({ addColorStop() {} }) }, { get(target, key) { return key in target ? target[key] : () => {}; } });
  globalThis.document = { createElement: () => ({ getContext: () => canvasContext }) };
  const scene = new THREE.Scene(), walls2d = {
    addSeg: segment => walls.push(segment),
    removeSegments: segments => { for (const segment of segments) walls.splice(walls.indexOf(segment), 1); },
  };
  const env = {
    scene, car, walls2d, pedestrians,
    proj(lat, lon) {
      const key = `${lat}:${lon}`;
      if (zoneKeys.has(key)) return activeZone ? [0, 0] : [1e6 + lat, 1e6 + lon];
      const index = siteKeys.indexOf(key);
      return index === activeSite ? [0, 0] : [2e6 + lat, 2e6 + lon];
    },
  };
  let night = false;
  const life = createNightLife({ env, say: (...args) => speech.push(args), groundAt: () => 0,
    findSpot: () => ({ x: 9, z: 0 }), isNight: () => night, driverPos: () => ({ x: 0, y: 1, z: 0 }),
    charHead: id => () => ({ x: id, y: 1, z: 0 }) });
  return { car, life, spawned, removed, walks, speech, walls, sites: life.sites, scene,
    setNight: value => { night = value; } };
}

{
  const state = makeLife({ activeZone: true });
  state.setNight(true);
  state.car.vx = 5;
  state.life.update(8, false);
  assert.equal(state.spawned.length, 0, 'disabled ambient interactions do not spawn a caller');
  state.car.vx = 0;
  state.life.update(3.4, false);
  assert.equal(state.spawned.length, 0, 'a stop shorter than 3.5 seconds does not trigger a caller');
  state.life.update(0.1, false);
  assert.equal(state.spawned.length, 0, 'disabled interactions stay suppressed after the stop threshold');
  state.life.update(0.01, true);
  assert.equal(state.spawned.length, 1, 'a stopped lapa can trigger the night caller after cooldown');
  assert.equal(state.spawned[0].kind, 'hooded');
  state.walks[0].done();
  assert.equal(state.speech.length, 2, 'the caller and driver lines play after approach');
  state.life.update(6.1, true);
  assert.equal(state.walks.length, 2, 'the caller leaves after the conversation');
  state.walks[1].done();
  assert.deepEqual(state.removed, [1]);
  state.car.vx = 5;
  state.life.update(0.1, true);
  state.car.vx = 0;
  state.life.update(3.5, true);
  assert.equal(state.spawned.length, 1, 're-armed callers remain suppressed during the 75 second cooldown');
  state.life.update(71.39, true);
  assert.equal(state.spawned.length, 1, 'the cooldown remains active just before expiry');
  state.life.update(0.02, true);
  assert.equal(state.spawned.length, 2, 'the caller can return after its cooldown once the lapa has re-armed');
  state.life.dispose();
  state.walks.at(-1).done();
  state.life.update(90, true);
  assert.deepEqual(state.removed, [1, 2]);
  assert.equal(state.speech.length, 2, 'an abandoned approach cannot start a conversation');
}

{
  const state = makeLife({ activeSite: 0 });
  state.car.x = 500;
  state.life.update(0.1, true);
  assert.equal(state.sites.filter(site => site.built).length, 1, 'only a nearby Appartati scene is constructed');
  assert.equal(state.walls.length, 4, 'the parked car contributes its four collision edges');
  state.car.x = 20;
  dispatchEvent(new CustomEvent('pd-horn', { detail: { x: 0, z: 0 } }));
  state.life.update(0.1, true);
  assert.equal(state.sites[0].state, 'rock', 'a daytime horn does not disturb the parked car');
  state.setNight(true);
  state.car.x = 40;
  dispatchEvent(new CustomEvent('pd-horn', { detail: { x: 0, z: 0 } }));
  state.life.update(0.1, true);
  assert.equal(state.sites[0].state, 'rock', 'a horn heard at 40 metres is outside the disturbance radius');
  state.car.x = 20;
  dispatchEvent(new CustomEvent('pd-horn', { detail: { x: 0, z: 0 } }));
  state.life.update(0.1, true);
  assert.equal(state.sites[0].state, 'angry', 'a nearby night horn disturbs the parked car');
  assert.equal(state.sites[0].cd, 40);
  state.sites[0].state = 'rock';
  dispatchEvent(new CustomEvent('pd-horn', { detail: { x: 0, z: 0 } }));
  state.life.update(0.1, true);
  assert.equal(state.sites[0].state, 'rock', 'the disturbance cooldown blocks a new horn event');
  let releases = 0;
  for (const texture of new Set(state.sites[0].glass.map(material => material.map))) {
    texture.addEventListener('dispose', () => releases++);
  }
  state.life.dispose();
  state.life.dispose();
  assert.equal(releases, 2);
  assert.equal(state.scene.children.length, 0);
  assert.equal(state.walls.length, 0);
}

console.log('Night activity lifecycle checks passed');
