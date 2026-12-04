import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import eventPlaces from '../../assets/missions/event-places.json' with { type: 'json' };
import pubPlaces from '../../assets/missions/pub-places.json' with { type: 'json' };
import eventRoutes from '../../assets/missions/event-routes.json' with { type: 'json' };
import PUB_ROUTES from '../../assets/missions/pub-routes.json' with { type: 'json' };

const { HUNT, ROUTES, SNAP } = eventRoutes;

const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

const { Scene, BoxGeometry } = await import('three');
const { createFood, createErrand, createHuntItems } = await import('../../src/event-hunts.js');
const { createRaveEvents } = await import('../../src/event-rave.js');
const hash = value => createHash('sha256').update(value).digest('hex');
const arrayHash = value => hash(Buffer.from(value.buffer, value.byteOffset, value.byteLength));

{
  const scene = new Scene(), dropped = [], geometry = new BoxGeometry();
  let disposals = 0;
  geometry.addEventListener('dispose', () => disposals++);
  const pickups = createHuntItems({ car: { x: 0, z: 0 }, scene, groundAt: () => 0, now: () => 0,
    makeBeacon: () => ({ beam: { scale: { set() {} } } }), addMarker: () => 1, dropMarker: id => dropped.push(id) }, '#ffffff');
  const state = { items: [] };
  pickups.spawn(state, geometry, [0, 0], 1);
  pickups.dispose(state); pickups.dispose(state);
  assert.deepEqual(dropped, [1]);
  assert.equal(disposals, 1);
  assert.equal(scene.children.length, 0);
}

// Normalize structured result data to the independently captured legacy markup
// so the original trace fingerprints still cover all visible text and rows.
function legacyResult(title, rows) {
  const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const indent = rows.length > 1 ? '\n      ' : '';
  return `<h3>${escape(title)}</h3>` + rows.map(row => {
    if (!row) return indent;
    const [label, value, total, negative] = row;
    return `${indent}<div class="row${total ? ' tot' : ''}"><span>${escape(label)}</span>${value === undefined ? '' : `<span${negative ? ' class="neg"' : ''}>${escape(value)}</span>`}</div>`;
  }).join('');
}

// Omitted fields on a fresh card have the same visible defaults as the
// historical explicit fields. Retain the original trace and its ordering.
function legacyCard(card) {
  if ('time' in card) return card;
  return { label: card.label, title: card.title, sub: card.sub ?? '', time: '', frac: null, target: card.target ?? null };
}

function fingerprints(scene) {
  return scene.children.map(mesh => [mesh.type, mesh.count, mesh.renderOrder, mesh.frustumCulled, mesh.visible,
    ...Object.entries(mesh.geometry?.attributes ?? {}).map(([name, attribute]) => [name, arrayHash(attribute.array)]),
    mesh.instanceMatrix ? arrayHash(mesh.instanceMatrix.array) : null, mesh.material?.color.getHex()]);
}

function scenario(family, intent, language, key) {
  const trace = [], frames = [], activeMarkers = new Set(), actors = new Map(), scene = new Scene();
  const knockListeners = new Set();
  const record = (event, ...args) => trace.push(structuredClone([event, ...args]));
  const car = { x: 0, z: 0, th: 0, scrape: 0 };
  let markerId = 0, actorId = 0, rolls = 0, seconds = 0, velocity = 0, controller;
  const beacon = (id, R) => ({ R, beam: { scale: { set: (...args) => record('beaconScale', id, ...args) } },
    set: (...args) => record('beaconSet', id, ...args), show: on => record('beaconShow', id, on), dispose: () => record('beaconDispose', id) });
  const actor = (x, z) => ({ x, y: 1.5, z });
  const X = {
    car, scene, ITEMS: eventPlaces.ITEMS, ROUTES, HUNT,
    T: (it, en) => language === 'en' ? en : it, lang: () => language, eur: pay => pay.toFixed(2),
    makeBeacon: beacon, destBeacon: beacon('destination', 8), now: () => seconds, speed: () => velocity,
    groundAt: (x, z) => 4 + x / 1024 - z / 2048,
    sideSpot: ({ x, z }, distance) => ({ x: x + distance, z }),
    driverPos: () => ({ ...car }), seatPos: () => ({ ...car, y: 3 }), seatFn: i => () => i,
    calls: { hideBeacon: () => record('hideCaller') },
    guide: { off: () => record('guideOff'), to: (...args) => record('guideTo', ...args), path: path => record('guidePath', path) },
    vehicle: { puff: (...args) => record('puff', ...args) },
    pubs: { cheer: venue => record('cheer', venue.def.id) },
    pedestrians: {
      info: id => actors.get(id), spawnScripted(kind, x, z) { const id = ++actorId; actors.set(id, actor(x, z)); record('spawn', kind, id, x, z); return id; },
      onKnock(fn) { knockListeners.add(fn); return () => knockListeners.delete(fn); },
      attachTo: (id, seat, options) => record('attach', id, seat(), options), detach: id => record('detach', id),
      walkTo: (...args) => record('walkTo', ...args), face: (...args) => record('face', ...args), setBounce: (...args) => record('bounce', ...args),
      remove: id => { actors.delete(id); record('removeActor', id); },
    },
    hud: Object.fromEntries(['set', 'toast', 'result', 'burst'].map(key => [key, (...args) => record(key, ...(key === 'result' ? [legacyResult(args[0], args[1]), ...args.slice(2)] : key === 'set' ? [legacyCard(args[0])] : args))])),
    say: (line, point, delay) => record('say', line, point(), delay),
    addMarker: (...args) => { const marker = ++markerId; activeMarkers.add(marker); record('addMarker', marker, ...args); return marker; },
    dropMarker: marker => { activeMarkers.delete(marker); record('dropMarker', marker); },
    seek: items => record('seek', items?.map(({ x, z, marker }) => [x, z, marker]) ?? null), seekAt: () => null,
    aim: (...args) => record('aim', ...args), setPhase: phase => record('phase', phase),
    addFare: (...args) => record('reward', ...args), endEvent: (...args) => { record('end', ...args); controller.stop(); },
  };
  function tick(dt, target, speed = 0) {
    if (target) { car.x = target.x; car.z = target.z; }
    velocity = speed; seconds += dt; controller.update(dt);
    const state = controller.state;
    frames.push(state ? [state.phase, state.left, state.t, state.got, state.huntGot, state.total, state.pay, state.resultLeft ?? state.thanks,
      state.items?.map(({ x, z, y, ph, got, marker }) => [x, z, y, ph, got, marker]), fingerprints(scene)] : null);
  }
  const oldRandom = Math.random;
  Math.random = () => (++rolls * 982451653 % 2147483647) / 2147483647;
  try {
    let subject, home;
    if (family === 'food') {
      const def = eventPlaces.FOOD_PLACES.find(place => place.id === key);
      const [x, z] = SNAP['food:' + key];
      subject = home = { id: 'food:' + key, kind: 'food', pid: key, item: def.item, who: 'Caller', food: def, x, z, kerb: { x, z }, name: def.name };
      controller = createFood(X);
      if (intent === 'short-route') X.HUNT = { ...HUNT, [key]: { hunt: HUNT[key].hunt.slice(0, 4) } };
      if (intent === 'fallback-art') { subject.item = 'legacy'; X.ITEMS = { legacy: { ...eventPlaces.ITEMS[def.item] } }; }
    } else if (family === 'pub') {
      const def = pubPlaces.PUBS.find(place => place.id === key), route = PUB_ROUTES[key];
      const [x, z] = route.road;
      home = { id: 'pub:' + key, x, z, name: def.name };
      subject = { def, route, slot: home, door: { x: route.door[0], z: route.door[1] }, n: { x: route.n[0], z: route.n[1] }, caller: 0 };
      if (intent === 'full') { actors.set(25, actor(x, z)); subject.caller = 25; }
      controller = createErrand(X);
    } else {
      const [x, z] = SNAP['rave:site'];
      subject = { id: 'rave:' + family, kind: family, x, z, callers: [] };
      home = { x: SNAP['rave:leaf'][0], z: SNAP['rave:leaf'][1] };
      controller = createRaveEvents(X, { stage: { x, z }, setPowered: on => record('powered', on) });
    }
    car.x = subject.x ?? home.x; car.z = subject.z ?? home.z;
    controller.start(subject);
    assert.equal(knockListeners.size, family === 'leaf' ? 1 : 0, `${family} registers only its active knock behavior`);
    if (intent === 'dispose') {
      if (family === 'leaf') { tick(4.1); tick(0.1, home); }
      controller.dispose(); controller.dispose();
      assert.equal(controller.active(), false, `${family} terminal dispose stops the controller`);
      assert.equal(knockListeners.size, 0, `${family} terminal dispose removes subscriptions`);
      assert.equal(scene.children.length, 0, `${family} terminal dispose releases meshes`);
      assert.equal(activeMarkers.size, 0, `${family} terminal dispose releases markers`);
      assert.equal(trace.filter(([type]) => type === 'beaconDispose').length, 1, `${family} releases its owned beacon once`);
      return { trace, frames, rolls };
    }
    if (family === 'leaf') { tick(4.1); tick(0.1, home); }
    if (family === 'rave') {
      const state = controller.state;
      const disposals = new Map();
      state.cargo.traverse(({ material }) => {
        if (!material || disposals.has(material)) return;
        disposals.set(material, 0);
        material.addEventListener('dispose', () => disposals.set(material, disposals.get(material) + 1));
      });
      const away = { x: state.dest.x + 450, z: state.dest.z };
      if (intent === 'broken') {
        for (let hit = 0; hit < 3; hit++) {
          tick(1, away, 20);
          tick(0.1, hit === 2 ? state.dest : away);
        }
      } else tick(intent === 'deadline' ? state.limit : 0.1, state.dest);
      assert.equal(state.phase, 'done');
      assert.equal(trace.filter(([type]) => type === 'reward').length, intent === 'success' ? 1 : 0);
      assert.equal(trace.filter(([type]) => type === 'powered').length, intent === 'success' ? 1 : 0);
      if (intent !== 'success') assert.match(trace.find(([type]) => type === 'result')[1],
        intent === 'broken' ? /^<h3>Speakers broken!<\/h3>/ : /^<h3>Far too late!<\/h3>/);
      tick(6);
      assert.deepEqual([...disposals.values()], [1, 1]);
    } else if (intent === 'replace') {
      const before = trace.length;
      controller.start(subject);
      assert.deepEqual(trace[before], ['seek', null], `${family} clears the old pickup navigation before replacement`);
      assert.equal(knockListeners.size, family === 'leaf' ? 1 : 0);
      controller.stop(); controller.stop();
    } else if (intent === 'cancel') {
      tick(0.1);
      controller.stop(); controller.stop();
    } else {
      const state = controller.state;
      const first = state.items[0];
      tick(0.1, { x: first.x, z: first.z + 3.60001 }, 25);
      const count = intent === 'empty' ? 0 : ['partial', 'short-route'].includes(intent) ? Math.min(2, state.items.length) : state.items.length;
      for (const item of state.items.slice(0, count)) tick(0.13, item, 25);
      if (state.phase === 'hunt') tick(state.left, { x: home.x + 450, z: home.z });
      if (state.phase === 'return' || state.phase === 'hand') {
        const matrixVersions = [state.mesh.instanceMatrix.version, state.beams.instanceMatrix.version];
        tick(0.1, home, 6);
        assert.deepEqual([state.mesh.instanceMatrix.version, state.beams.instanceMatrix.version], matrixVersions,
          'hidden pickups do not upload instance transforms during the return');
        tick(0.1, home, 5.999);
      }
      tick(6.0);
    }
    assert.equal(controller.active(), false, `${family} ${intent} inactive after cleanup`);
    assert.equal(knockListeners.size, 0, `${family} ${intent} removed temporary knock listeners`);
    assert.equal(scene.children.length, 0, `${family} ${intent} released meshes`);
    assert.equal(activeMarkers.size, 0, `${family} ${intent} released markers`);
    return { trace, frames, rolls };
  } finally { Math.random = oldRandom; }
}

const cases = [
  ...['full', 'partial', 'empty', 'cancel', 'short-route', 'fallback-art'].map(intent => ['food', intent, intent === 'partial' ? 'it' : 'en', 'benny']),
  ...['full', 'partial', 'empty', 'cancel'].map(intent => ['pub', intent, intent === 'partial' ? 'it' : 'en', 'krust']),
  ...['full', 'partial', 'empty', 'cancel'].map(intent => ['leaf', intent, intent === 'partial' ? 'it' : 'en']),
];
for (const [family, key] of [['food', 'benny'], ['pub', 'krust'], ['leaf', undefined]]) scenario(family, 'replace', 'en', key);
for (const [family, key] of [['food', 'benny'], ['pub', 'krust'], ['leaf', undefined]]) scenario(family, 'dispose', 'en', key);
scenario('rave', 'dispose', 'en');
for (const intent of ['success', 'deadline', 'broken']) scenario('rave', intent, 'en');
const result = Object.fromEntries(cases.map(([family, intent, ...args]) => {
  const { trace, frames, rolls } = scenario(family, intent, ...args);
  return [family + ':' + intent, { trace: hash(JSON.stringify(trace)), frames: hash(JSON.stringify(frames)), rolls,
    rewards: trace.filter(([event]) => event === 'reward').map(([, pay, kind]) => [pay, kind]) }];
}));
if (process.argv.includes('--capture')) console.log(JSON.stringify(result, null, 2));
else {
  const baseline = JSON.parse(readFileSync(new URL('./fixtures/mission-collect-hunts-368f079.json', import.meta.url)));
  assert.deepEqual(result, baseline);
  console.log(`${cases.length} food, pub and rave-leaf controller scenarios match the independent baseline.`);
}
