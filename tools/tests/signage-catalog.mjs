import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});
const THREE = await import('three');
const [authored] = JSON.parse(readFileSync(new URL('../../assets/definitions/signage/road-signage.json', import.meta.url)));
const { validateSignageProfile } = await import('../../src/signage/profile-schema.js');
const rejectProfile = (edit, expected) => {
  const profile = structuredClone(authored);
  edit(profile);
  assert.throws(() => validateSignageProfile(profile, (path, reason) => {
    throw new TypeError(path + ': ' + reason);
  }), expected);
};
rejectProfile(profile => { profile.visual = []; }, /definition\.visual: invalid signage catalog value/);
rejectProfile(profile => { profile.visual.board.extra = true; }, /visual\.board\.extra: unknown field/);
rejectProfile(profile => { delete profile.visual.board.color; }, /visual\.board\.color: invalid signage catalog value/);
rejectProfile(profile => { profile.visual.board.color = '#abc'; }, /visual\.board\.color: invalid signage catalog value/);
rejectProfile(profile => { profile.visual.board.roughness = 1.01; }, /visual\.board\.roughness: invalid signage catalog value/);
rejectProfile(profile => { profile.markings.options.dash = Infinity; }, /markings\.options\.dash: invalid signage catalog value/);
const attributes = geometry => Object.fromEntries(Object.entries(geometry.attributes).map(([name, attr]) => [
  name, [attr.count, attr.itemSize, digest(Buffer.from(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength))],
]));
const digest = value => createHash('sha256').update(value).digest('hex');
const describe = value => digest(JSON.stringify(value));

globalThis.window = { PALERMO_DATA: { bounds: [-500, -500, 500, 500] } };
globalThis.location = { search: '' };
globalThis.requestAnimationFrame = () => {};
let painting = [];
const context = new Proxy({}, {
  get: (_, method) => (...args) => { painting.push([method, ...args]); },
  set: (_, property, value) => (painting.push([property, value]), true),
});
globalThis.document = { createElement: () => ({ getContext: () => context }), getElementById: () => null };

const { SIGN_CATALOG, resolveSign, SPEED_MIN, SPEED_MAX } = await import('../../src/signage/catalog.js');
const { createSignAtlas } = await import('../../src/signage/graphics.js');
const { createSignBoardGeometry, createSignMaterial } = await import('../../src/signage/geometry.js');
const { createSignageEngine } = await import('../../src/signage/engine.js');
const { generateMarkingBatches } = await import('../../src/signage/markings.js');

const aliases = new Set(authored.aliases.flatMap(row => row.values));
for (const sign of SIGN_CATALOG) {
  aliases.add(sign.id);
  if (!sign.figure) continue;
  for (const prefix of ['ii:', 'ii.', 'ii', 'ii/']) aliases.add(prefix + sign.figure);
  if (/[a-z]$/.test(sign.figure)) {
    for (const prefix of ['ii:', 'ii.', 'ii']) aliases.add(prefix + sign.figure.replace(/([a-z])$/, '/$1'));
  }
}
const item = { k: 'sign', tag: 'traffic_sign=stop', x: 0, z: 0, direction: 'n', prov: 'mapped', dir: 'e', oid: 22 };
const lookups = [...aliases].map(sid => [sid, resolveSign({ ...item, sid, v: 50 })]);
for (const value of [SPEED_MIN - 1, SPEED_MIN, 30, 50, 100, SPEED_MAX, SPEED_MAX + 1]) {
  for (const sid of [`maxspeed=${value}`, `it:ii:71[${value}]`, value]) {
    lookups.push([sid, resolveSign({ ...item, sid })]);
  }
}

painting = [];
const { texture, regions } = createSignAtlas();
const { width, height } = texture.image;
const trace = painting;
painting = [];
const properties = m => [m.color.getHex(), m.roughness, m.metalness, m.side];
const boardMaterial = createSignMaterial(texture);
const boardShapes = SIGN_CATALOG.map(sign => {
  const graphic = ['speed-limit', 'end-speed-limit'].includes(sign.graphic) ? sign.graphic + ':50' : sign.graphic;
  const geometry = createSignBoardGeometry(sign.shape, regions.get(graphic));
  const shape = [sign.id, attributes(geometry), geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray()];
  geometry.dispose();
  return shape;
});

const zero = () => 0;
const scene = new THREE.Scene();
let onTile, unsubscribed = 0;
const world = { onTile(callback) { onTile = callback; return () => { unsubscribed++; }; } };
const engine = createSignageEngine({ scene, world, groundY: (x, z) => x * 0.02 + z * 0.01,
  raisedMask: x => x > 0 });
const source = {
  i: 0, j: 0, k: 0,
  data: { roads: [], props: { items: [] }, signage: { signs: [
    { ...item, sid: 'stop', panels: ['supplementary.all-day', 'supplementary.except-bicycles'] },
    { ...item, sid: 'ii.37', x: 5, z: 2, dir: 205, oid: 23, mount: 'wall' },
    { ...item, sid: 'give_way', x: 12, z: 1, dir: 'southwest', oid: 24 },
    { ...item, sid: 'it:ii:50[30]', x: 6, z: 2, dir: 177, oid: 25 },
  ] } },
};
onTile('full', source);
const batch = scene.children[0];
const owned = batch.children.map(mesh => [mesh.geometry, mesh.material]);
const tile = batch.children.map(mesh => [
  mesh.name, mesh.count, attributes(mesh.geometry), properties(mesh.material), Array.from(mesh.instanceMatrix.array),
]);
const stats = engine.stats();
onTile('drop', source);
assert.equal(scene.children.length, 0);
assert.equal(engine.stats().placed, 0);
onTile('full', source);
assert.ok(scene.children[0].children.every((mesh, i) => mesh.geometry === owned[i][0] && mesh.material === owned[i][1]));
assert.deepEqual(engine.stats(), stats);
engine.dispose();
assert.equal(scene.children.length, 0);
assert.equal(unsubscribed, 1);
boardMaterial.dispose();
texture.dispose();

const road = { k: 'primary', w: 8, l: 2, o: 0, pk: 'pq', p: [0, 0, 0, 20, 1, 40] };
const marking = generateMarkingBatches({ roads: [road], crossings: [{ x: 0.5, z: 20 }],
  signals: [{ x: 0.5, z: 20 }], arrows: [{ x: 0, z: 10, heading: 0, direction: 'straight' }] }, { groundY: zero });
const actual = {
  signs: SIGN_CATALOG.length, lookupCount: lookups.length, graphics: regions.size, dimensions: [width, height],
  descriptors: describe(SIGN_CATALOG), lookups: describe(lookups), canvas: describe(trace), atlas: describe([...regions]),
  boards: describe(boardShapes), material: properties(boardMaterial), tile: describe(tile), stats,
  markings: Object.fromEntries(Object.entries(marking).map(([name, array]) => [name, digest(Buffer.from(array.buffer))])),
};

if (process.argv.includes('--snapshot')) {
  console.log(JSON.stringify(actual, null, 2));
} else {
  const expected = JSON.parse(readFileSync(new URL('./fixtures/signage-catalog-legacy.json', import.meta.url)));
  assert.deepEqual(actual, expected);
  console.log('Road sign aliases, graphics, buffers, poses, markings and streamed resources match the legacy catalog.');
}
