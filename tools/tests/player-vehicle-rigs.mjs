import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import definitions from '../../assets/definitions/vehicles/player-rigs.json' with { type: 'json' };
import sharedAssemblies from '../../assets/definitions/vehicles/ape-front.json' with { type: 'json' };
import { validatePlayerVehicleRig, validatePlayerVehicleAssembly } from '../../src/vehicles/vehicle-rig-data.js';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const args = new Map(process.argv.slice(2).map(argument => argument.split('=')));
const fixture = new URL('./fixtures/player-vehicle-rigs.json', import.meta.url);
const roundedBikeFixture = new URL('./fixtures/player-vehicle-rigs-rounded-bike.json', import.meta.url);
const digest = value => createHash('sha256').update(value).digest('hex');
const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;

const gradients = { addColorStop() {} };
const canvasContext = new Proxy({}, { get: (_, name) => name.startsWith('create') ? () => gradients : () => {} });
globalThis.document = { createElement: () => ({ getContext: () => canvasContext }), getElementById: () => null };
globalThis.window = { PALERMO_DATA: { bounds: [0, 0, 100, 100] } };
globalThis.location = { search: '' };
globalThis.Image = class {};
globalThis.requestAnimationFrame = () => {};
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } });

const invalid = (field, message) => { throw new Error(field + ': ' + message); };
for (const definition of definitions) validatePlayerVehicleRig(definition, invalid);
for (const assembly of sharedAssemblies) validatePlayerVehicleAssembly(assembly, invalid);
const vespa = definitions.find(definition => definition.vehicle === 'vespa');
const ape = definitions.find(definition => definition.vehicle === 'calessino');
const tascia = definitions.find(definition => definition.vehicle === 'tascia');
const rejects = (validator, definition, edit, pattern) => {
  const copy = structuredClone(definition);
  edit(copy);
  assert.throws(() => validator(copy, invalid), pattern);
};
rejects(validatePlayerVehicleRig, vespa, def => { def.mounts.barPos[0] = NaN; }, /mounts/);
rejects(validatePlayerVehicleRig, vespa, def => { def.components[0].mount = 'w100'; }, /components.0.mount/);
rejects(validatePlayerVehicleRig, vespa, def => { def.components[1].geometry[0] = 'unsupported'; }, /geometry/);
rejects(validatePlayerVehicleRig, ape, def => { def.dependencies = []; }, /declared front assembly/);
rejects(validatePlayerVehicleAssembly, sharedAssemblies[0], def => { def.components[1].material[0].paint.reverse(); }, /material/);

async function loadRuntime(root, profile = '') {
  globalThis.location.search = profile;
  const project = pathToFileURL(root + path.sep).href;
  const libraries = new URL('../build/node_modules/three/', import.meta.url);
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (specifier === 'three') return { url: new URL('build/three.module.js', libraries).href, shortCircuit: true };
    if (specifier.startsWith('three/addons/')) {
      return { url: new URL('examples/jsm/' + specifier.slice('three/addons/'.length), libraries).href, shortCircuit: true };
    }
    const result = next(specifier, context);
    if (!profile || !result.url.startsWith(project) || !context.parentURL?.startsWith(project)) return result;
    const url = new URL(result.url);
    if (url.pathname.includes('/node_modules/')) return result;
    url.searchParams.set('vehicle-fixture', profile);
    return { ...result, url: url.href };
  } });
  try {
    const [factory, garage, kit] = await Promise.all(['vehicles/vehicle-models', existsSync(path.join(root, 'src/vehicles/garage.js')) ? 'vehicles/garage' : 'garage', 'vehicles/vehicle-kit'].map(name => {
      const url = new URL('src/' + name + '.js', project);
      if (profile) url.searchParams.set('vehicle-fixture', profile);
      return import(url);
    }));
    return { ...factory, ...garage, ...kit };
  } finally { hooks.deregister(); }
}

function attribute(a) {
  return a ? [a.itemSize, a.count, a.normalized, digest(Buffer.from(a.array.buffer, a.array.byteOffset, a.array.byteLength))] : null;
}

function material(m) {
  return { type: m.type, color: m.color?.getHex(), roughness: m.roughness, metalness: m.metalness, emissive: m.emissive?.getHex(),
    glow: m.emissiveIntensity, transparency: [m.transparent, m.opacity, m.depthWrite, m.forceSinglePass], side: m.side,
    alphaTest: m.alphaTest, palette: m.customProgramCacheKey?.(), map: m.map ? [m.map.image?.width, m.map.image?.height,
      m.map.wrapS, m.map.wrapT, m.map.repeat.toArray(), m.map.colorSpace] : null };
}

function mesh(g, m) {
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return { attributes: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, attribute(a)])), index: attribute(g.index),
    box: [g.boundingBox.min.toArray(), g.boundingBox.max.toArray()], sphere: [g.boundingSphere.center.toArray(), g.boundingSphere.radius],
    groups: g.groups, material: Array.isArray(m) ? m.map(material) : material(m) };
}

function tree(node) {
  return { type: node.type, matrix: node.matrix.toArray(), world: node.matrixWorld.toArray(), visible: node.visible,
    mesh: node.isMesh ? [mesh(node.geometry, node.material), node.castShadow, node.renderOrder, node.frustumCulled] : null,
    children: node.children.filter(child => !child.userData?.licensePlatePair && child.name !== 'license-plates').map(tree) };
}

function characterize(rig) {
  rig.root.updateMatrixWorld(true);
  const stock = tree(rig.root);
  rig.pose({ pitch: 0.23, roll: -0.11, lean: 0.39, steer: 0.48, spin: 1.31, speed: 2.4, t: 1.87 });
  rig.root.updateMatrixWorld(true);
  const moving = [];
  rig.root.traverse(node => { moving.push(node.matrixWorld.toArray()); });
  rig.pose({ pitch: -0.2, lean: -0.39, steer: -0.4, spin: 4.1, speed: 0, lockRear: true, t: 6.4 });
  rig.setStripped(true);
  rig.root.updateMatrixWorld(true);
  const stripped = [];
  rig.root.traverse(node => { stripped.push([node.visible, node.matrixWorld.toArray()]); });
  const { chrome, ...anchors } = rig.A;
  return digest(JSON.stringify(canonical({
    stock, moving, stripped, anchors, pivots: rig.tpl.spec, wheels: rig.tpl.wheels, animations: rig.tpl.anims,
    palette: rig.tpl.pal.map(material), livery: rig.livery
  })));
}

async function checkCustomPaintLifetime(buildRig) {
  const { Material } = await import('../build/node_modules/three/build/three.module.js');
  const clone = Material.prototype.clone, copies = [], released = new Set();
  Material.prototype.clone = function () {
    const material = clone.call(this);
    copies.push(material);
    material.addEventListener('dispose', () => {
      assert.ok(!released.has(material), 'a private paint material is released once');
      released.add(material);
    });
    return material;
  };
  try {
    const look = { type: 'calessino', livery: 'c4321ab-efface' };
    const first = buildRig(look), peer = buildRig(look);
    assert.equal(copies.length, 7, 'matching live colors share one material set');
    first.dispose();
    first.dispose();
    assert.equal(released.size, 0, 'a visible peer still owns the materials');
    assert.equal(peer.tpl.users, 1);
    peer.dispose();
    assert.equal(released.size, 7);
    const fresh = buildRig(look);
    assert.equal(copies.length, 14, 'the next rig acquires a fresh set');
    fresh.dispose();
    assert.equal(released.size, copies.length);
  } finally {
    Material.prototype.clone = clone;
  }
}

const root = path.resolve(args.get('--source') ?? repo);
const observed = {};
for (const profile of ['', '?lapamat=off']) {
  const runtime = await loadRuntime(root, profile);
  if (!profile) {
    const panes = tascia.components.filter(piece => piece.kind === 'mesh' && piece.material === 'stock:glass');
    const doors = tascia.components.filter(piece => piece.kind === 'mesh' && piece.material === 'paint:body' &&
      piece.geometry?.[0] === 'box' && piece.geometry[1] === 0.035 && piece.geometry[2] === 0.46);
    const seams = tascia.components.filter(piece => piece.kind === 'mesh' && piece.material === 'stock:black' &&
      piece.geometry?.[0] === 'box' && piece.geometry[1] === 0.008 && piece.geometry[2] === 0.42);
    assert.equal(panes.length, 6, 'Tascia glazing is six separate panes, not a solid tinted cabin');
    assert.ok(panes.every(piece => piece.geometry[0] === 'box' && Math.min(...piece.geometry.slice(1, 4)) <= 0.014),
      'Tascia glazing remains thin');
    assert.equal(tascia.components.some(piece => piece.material === 'stock:tint'), false, 'Tascia no longer uses a solid tinted cabin shell');
    assert.equal(doors.length, 4, 'Tascia has distinct front and rear body-colored door panels');
    assert.equal(seams.length, 6, 'Tascia door panel breaks are defined on both sides');
    const seatSizes = [[0.48, 0.12, 0.44], [0.48, 0.44, 0.12], [0.9, 0.12, 0.32], [0.9, 0.38, 0.1]];
    assert.equal(tascia.components.filter(piece => piece.mount === 'tilt' && piece.material === 'stock:dark' &&
      seatSizes.some(size => JSON.stringify(piece.geometry) === JSON.stringify(['box', ...size]))).length, 6,
    'Tascia has front bucket seats and a rear bench');
    assert.ok(tascia.components.some(piece => piece.mount === 'bar' && piece.geometry?.[0] === 'torus'),
      'Tascia has a steering wheel on the shared steering mount');

    const rig = runtime.previewPlayerVehicleRig(tascia);
    assert.deepEqual(rig.A.seats, [{ x: -0.3, z: -0.55, y: 0.7 }, { x: 0.3, z: -0.55, y: 0.7 }]);
    assert.deepEqual(rig.A.cockpitEye, { x: 0.3, y: 1.14, z: -0.42 });
    assert.deepEqual(rig.tpl.wheels.map(({ x, y, z }) => [x, y, z]), [
      [-0.74, 0.29, 1.08], [0.74, 0.29, 1.08], [-0.74, 0.29, -1.08], [0.74, 0.29, -1.08],
    ]);
    assert.deepEqual(rig.bar.position.toArray(), [0.3, 0.7, 0.18]);
    rig.pose({ steer: 0.4 });
    assert.ok(Math.abs(rig.bar.rotation.z - 0.4 * (0.5 / 0.62) * 0.75) < 1e-9,
      'Car steering wheel rotates in its plane with steering input');
    rig.dispose();

    const bikeDefinition = definitions.find(definition => definition.vehicle === 'motorino');
    const bike = runtime.previewPlayerVehicleRig(bikeDefinition);
    const front = bike.wheels.find(wheel => wheel.front), rear = bike.wheels.filter(wheel => !wheel.front).sort((a, b) => a.z - b.z)[0];
    const point = () => ({ x: 0, y: 0, z: 0, setFromMatrixPosition(matrix) { this.x = matrix.elements[12]; this.y = matrix.elements[13]; this.z = matrix.elements[14]; return this; } });
    const frontAt = point(), rearAt = point();
    bike.root.updateMatrixWorld(true); front.pivot.getWorldPosition(frontAt); rear.pivot.getWorldPosition(rearAt);
    const frontY = frontAt.y, rearY = rearAt.y;
    bike.pose({ wheelieAngle: 0.42 }); bike.root.updateMatrixWorld(true);
    front.pivot.getWorldPosition(frontAt); rear.pivot.getWorldPosition(rearAt);
    assert.ok(frontAt.y > frontY + 0.1, 'player motorcycle front wheel rises during a wheelie');
    assert.ok(Math.abs(rearAt.y - rearY) < 1e-6, 'player motorcycle wheelie pivots around the rear tyre contact');
    bike.dispose();
  }
  if (!args.has('--source')) {
    const tire = runtime.bikeTyre(0.2, 0.1, 14);
    assert.equal(tire, runtime.bikeTyre(0.2, 0.1, 14), 'bike tire geometry is shared');
    const positions = tire.attributes.position, axial = new Set();
    let outerEdge = 0, middle = 0;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), radius = Math.hypot(positions.getY(i), positions.getZ(i));
      axial.add(x.toFixed(5));
      if (Math.abs(x) > 0.045) outerEdge = Math.max(outerEdge, radius);
      if (Math.abs(x) < 0.001) middle = Math.max(middle, radius);
    }
    assert.ok(axial.size >= 7 && middle > outerEdge && Math.abs(middle - 0.2) < 1e-5,
      'bike tire has rounded shoulders and preserves the rolling radius');
  }
  const results = observed[profile || 'palette'] = {};
  for (const { id } of [...runtime.VEHICLES, ...runtime.EVENT_VEHICLES]) {
    const livery = runtime.defaultLivery(id);
    const cases = [['stock', {}, livery, false], ['local', {}, livery, true]];
    for (const entry of runtime.LIVERIES[id]) cases.push(['livery:' + entry.id, {}, entry.id, false]);
    if (id !== 'sulky') cases.push(['custom-livery', {}, 'cabcd12-ff221a', false]);
    if (!profile) {
      const combined = {};
      for (const part of runtime.PARTS) {
        const options = runtime.partOpts(part.id, id);
        for (const option of options) cases.push([part.id + ':' + option.id, { [part.id]: option.id }, livery, false]);
        if (options.length) combined[part.id] = options[0].id;
      }
      if (Object.keys(combined).length) cases.push(['combined', combined, livery, false]);
    }
    results[id] = Object.fromEntries(cases.map(([name, parts, color, local]) => {
      const look = { type: id, livery: color, parts };
      const buildRig = local ? runtime.buildLocalRig : runtime.buildVehicleModel;
      const rig = buildRig(look), peer = buildRig(look);
      assert.equal(rig.tpl, peer.tpl, id + ' shares an immutable template with peers');
      assert.notEqual(rig.bar, peer.bar);
      assert.ok(rig.wheels.every((wheel, index) => wheel.spin !== peer.wheels[index].spin));
      const result = characterize(rig);
      if (name === 'stock' && !profile && !args.has('--capture')) {
        const definition = definitions.find(candidate => candidate.vehicle === id);
        const preview = runtime.previewPlayerVehicleRig(definition, { livery });
        assert.equal(characterize(preview), result, id + ' Inspector uses game geometry and pose');
        const disposals = new Set();
        const layers = Object.values(preview.tpl.groups).flat();
        for (const { geom } of layers) geom.addEventListener('dispose', () => disposals.add(geom));
        preview.dispose();
        preview.dispose();
        assert.equal(disposals.size, layers.length, 'preview releases only its owned meshes');
        assert.equal(rig.tpl.users, 2, 'preview does not own the active game template');
      }
      rig.dispose();
      assert.equal(peer.tpl.users, 1, 'disposal preserves the other live instance');
      peer.dispose();
      return [name, result];
    }));
  }
  if (!args.has('--capture') && !args.has('--source')) {
    await checkCustomPaintLifetime(runtime.buildVehicleModel);
    if (!profile) {
      const type = 'calessino', livery = runtime.defaultLivery(type), looks = new Map();
      for (const part of runtime.PARTS) {
        for (const option of runtime.partOpts(part.id, type)) {
          const look = { type, livery, parts: { [part.id]: option.id } };
          looks.set(runtime.geoKey(look), look);
        }
      }
      const pinnedLooks = Array.from(looks.values()).slice(0, 17);
      assert.equal(pinnedLooks.length, 17);
      const rigs = pinnedLooks.map(look => runtime.buildVehicleModel(look));
      const peer = runtime.buildVehicleModel(pinnedLooks[0]);
      const [shared, released] = rigs;
      const disposed = [];
      for (const rig of rigs) for (const { geom } of Object.values(rig.tpl.groups).flat()) {
        geom.addEventListener('dispose', () => disposed.push(rig.tpl));
      }
      try {
        assert.equal(new Set(rigs.map(rig => rig.tpl)).size, 17);
        assert.equal(shared.tpl, peer.tpl);
        shared.dispose();
        assert.equal(disposed.length, 0, 'a pinned template survives release of one user');
        released.dispose();
        assert.ok(disposed.length > 0, 'an oversized cache evicts unpinned templates immediately');
        assert.ok(disposed.every(template => template === released.tpl), 'active templates stay resident');
      } finally {
        for (const rig of rigs) rig.dispose();
        peer.dispose();
      }
    }
  }
}
const caseCount = Object.values(observed).flatMap(Object.values).reduce((sum, group) => sum + Object.keys(group).length, 0);
if (args.has('--capture')) writeFileSync(path.resolve(args.get('--capture')), JSON.stringify(observed, null, 2) + '\n');
else if (args.has('--capture-rounded')) {
  const previous = JSON.parse(readFileSync(roundedBikeFixture, 'utf8'));
  const rounded = Object.fromEntries(Object.entries(previous).map(([profile, models]) => [profile,
    Object.fromEntries(Object.keys(models).map(id => [id, observed[profile][id]]))]));
  writeFileSync(path.resolve(args.get('--capture-rounded')), JSON.stringify(rounded, null, 2) + '\n');
}
else {
  // The full snapshot covers all rig geometry, while the focused rounded-bike
  // snapshot makes those three tire cases independently reviewable.
  const expected = JSON.parse(readFileSync(fixture, 'utf8'));
  const roundedBikes = JSON.parse(readFileSync(roundedBikeFixture, 'utf8'));
  for (const profile of Object.keys(roundedBikes)) for (const id of Object.keys(roundedBikes[profile])) {
    assert.deepEqual(Object.keys(roundedBikes[profile][id]), Object.keys(expected[profile][id]), `${profile} ${id} retains all historical cases`);
    expected[profile][id] = roundedBikes[profile][id];
  }
  assert.deepEqual(observed, expected);
}
console.log(caseCount, 'player vehicle rigs match geometry, anchors, materials, animation, tuning and two independent instances');
