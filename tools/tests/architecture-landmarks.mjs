import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// The game resolves Three through its import map. Use the same installed version here.
const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

globalThis.window = {};
await import('../../palermo-data.js');
globalThis.location = { search: '' };
const packages = process.argv.includes('--packages');
const canvasTrace = [];
// Model painters execute their original commands and texture setup. Browser QA checks the resulting pixels.
const noPaint = () => {};
globalThis.requestAnimationFrame = noPaint;
const context = new Proxy({
  measureText: text => ({ width: text.length * 8 }),
  createLinearGradient: () => ({ addColorStop: noPaint }),
  createRadialGradient: () => ({ addColorStop: noPaint }),
}, { get: (target, key) => Reflect.has(target, key) ? target[key] : noPaint });
function tracedCanvas() {
  const operations = [];
  const styles = {};
  const trace = new Proxy(styles, {
    get(target, key) {
      if (key === 'measureText') return value => {
        operations.push([key, value]);
        const fontSize = Number(/(\d+)px/.exec(target.font)?.[1] ?? 12);
        return { width: value.length * fontSize * 0.6 };
      };
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return (...args) => {
        operations.push([key, ...args]);
        return { addColorStop: (...stop) => operations.push(['addColorStop', ...stop]) };
      };
      return Reflect.has(target, key) ? target[key] : (...args) => operations.push([key, ...args]);
    },
    set(target, key, value) {
      operations.push([key, value]);
      return Reflect.set(target, key, value);
    },
  });
  const canvas = { getContext: () => trace };
  canvasTrace.push({ canvas, operations });
  return canvas;
}
globalThis.document = {
  createElement: () => packages ? tracedCanvas() : { getContext: () => context }, getElementById: () => null,
};

const { hooks } = await import('../../src/core.js');
hooks.ground = (x, z) => 12 + x / 1024 - z / 2048;
const { ARCO_CUTO, CUTO_PASSAGE } = await import('../../src/lmc-cuto.js');
const { PONTE_AMM } = await import('../../src/lmc-g.js');
const { POLITEAMA, SANTUARIO } = await import('../../src/lmc-a.js');
const { POSTE } = await import('../../src/lmc-poste.js');
const { R2_G1 } = await import('../../src/lmc-r2-g1.js');
const { R2_P1 } = await import('../../src/lmc-r2-p1.js');
const { BATCH_I } = await import('../../src/lmc-batchI.js');
const { BATCH_J } = await import('../../src/lmc-batchJ.js');
const { CENTRO_LANDMARKS } = await import('../../src/landmarks.js');

const hash = data => createHash('sha256').update(data).digest('hex');
function bytes(array) {
  return Buffer.from(array.buffer, array.byteOffset, array.byteLength);
}

function snapshot(landmark, allowEmpty) {
  const { build, clearFences, ...placement } = landmark;
  const firstContext = { skip: new Set() };
  const group = build(firstContext);
  const materials = group.children.map(mesh => mesh.material);
  group.updateMatrixWorld(true);
  const meshes = group.children.map(mesh => {
    const { geometry, material } = mesh;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return {
      name: mesh.name,
      matrix: mesh.matrixWorld.toArray(),
      shadow: [mesh.castShadow, mesh.receiveShadow],
      groups: geometry.groups,
      index: geometry.index && hash(bytes(geometry.index.array)),
      attributes: Object.fromEntries(Object.entries(geometry.attributes).map(([name, attribute]) =>
        [name, [attribute.count, attribute.itemSize, hash(bytes(attribute.array))]])),
      box: [geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray()],
      sphere: [geometry.boundingSphere.center.toArray(), geometry.boundingSphere.radius],
      material: {
        type: material.type, color: material.color?.getHex(), roughness: material.roughness, metalness: material.metalness,
        side: material.side, alphaTest: material.alphaTest, vertexColors: material.vertexColors,
        emissive: material.emissive?.getHex(), emissiveIntensity: material.emissiveIntensity,
        texture: material.map && [
          material.map.image.width, material.map.image.height, material.map.wrapS, material.map.wrapT,
          material.map.colorSpace, material.map.anisotropy,
        ],
      },
    };
  });
  if (!allowEmpty) assert.ok(meshes.length > 0, landmark.name);
  const secondContext = { skip: new Set() };
  const second = build(secondContext);
  assert.deepEqual(secondContext.skip, firstContext.skip, landmark.name);
  assert.equal(second.children.length, group.children.length, landmark.name);
  for (const [i, mesh] of second.children.entries()) {
    assert.equal(mesh.material, materials[i], landmark.name + ' reuses materials');
    assert.notEqual(mesh.geometry, group.children[i].geometry, landmark.name + ' owns tile geometry');
    let disposed = false;
    mesh.geometry.addEventListener('dispose', () => { disposed = true; });
    mesh.geometry.dispose();
    assert.ok(disposed, landmark.name);
    group.children[i].geometry.dispose();
  }
  return { placement: { ...placement, replaced: [...firstContext.skip] }, meshes, userData: group.userData };
}

const landmarks = [
  ...BATCH_I, ...BATCH_J,
  ARCO_CUTO, PONTE_AMM, POLITEAMA, POSTE, SANTUARIO,
  R2_G1.find(landmark => landmark.name === 'Mura delle Cattive'),
  CENTRO_LANDMARKS.find(landmark => landmark.name === 'Teatro Massimo'),
  ...R2_P1.filter(landmark => ['Palazzo Utveggio', 'Palazzo Dato', 'Palazzo Ziino'].includes(landmark.name)),
];
function fingerprint(landmark, allowEmpty = false) {
  const { placement, meshes, userData } = snapshot(landmark, allowEmpty);
  return {
    placement: hash(JSON.stringify(placement)),
    userData: hash(JSON.stringify(userData)),
    batchOrder: hash(JSON.stringify(meshes.map(mesh => mesh.name))),
    meshes: Object.fromEntries(meshes.map(mesh => [mesh.name, hash(JSON.stringify(mesh))])),
  };
}

async function geographicFingerprints() {
  const { CITY_LANDMARKS } = await import('../../src/landmarks-city.js');
  const active = new Set(CITY_LANDMARKS);
  const modules = [
    'lmc-batchA', 'lmc-batchB', 'lmc-batchC', 'lmc-batchD', 'lmc-batchE', 'lmc-batchF', 'lmc-batchG',
    'lmc-batchH', 'lmc-batchK', 'lmc-batchL', 'lmc-batchM', 'lmc-batchN', 'lmc-batchO', 'lmc-batchP',
    'lmc-batchQ', 'lmc-batchR', 'lmc-batchT', 'lmc-carmine', 'lmc-gesu', 'lmc-magione', 'lmc-martorana',
    'lmc-pieta', 'lmc-port', 'lmc-poste', 'lmc-r2-c1', 'lmc-r2-g2', 'lmc-r2-p1', 'lmc-r2-p2', 'lmc-r2-v1',
    'lmc-r2-v2', 'lmc-r2-x1', 'lmc-r2-x2', 'lmc-r2-c2', 'lmc-salvatore', 'lmc-sandomenico', 'lmc-sanfrancesco',
    'lmc-santacita', 'lmc-santagostino', 'lmc-santateresa', 'lmc-santignazio', 'lmc-teatini', 'lmc-towns',
  ];
  const result = {};
  for (const name of modules) {
    const sites = name === 'lmc-port' ? CITY_LANDMARKS.filter(site => site.name === 'Floating dock')
      : [...new Set(Object.values(await import('../../src/' + name + '.js')).flat().filter(site => active.has(site)))];
    assert.ok(sites.length > 0, name + ' owns at least one active landmark');
    // Some city descriptors replace a footprint or pave a forecourt without emitting meshes.
    const entries = sites.map(site => [site.name, fingerprint(site, true)]);
    result[name] = { siteCount: entries.length, hash: hash(JSON.stringify(entries)) };
  }
  return result;
}

async function packageFingerprints() {
  const { CITY_LANDMARKS } = await import('../../src/landmarks-city.js');
  const { TREE_CLEAR } = await import('../../src/tree-clear.js');
  const names = ['Floating dock', 'Hotel Eufemia (sign)', 'Stele di Capaci', 'Porta Carini, west pylon', 'Porta Carini, east pylon'];
  const entries = names.map(name => {
    const site = CITY_LANDMARKS.find(candidate => candidate.name === name);
    assert.ok(site, name);
    for (const segment of site.walls ?? []) {
      // The streamed wall grid adds the terrain-dependent top to this runtime segment.
      segment.top = 25;
      assert.equal(segment.top, 25);
      delete segment.top;
    }
    const count = canvasTrace.length;
    const data = fingerprint(site);
    const canvases = canvasTrace.slice(count).map(({ canvas, operations }) =>
      [canvas.width, canvas.height, operations.length, hash(JSON.stringify(operations))]);
    return [name, { ...data, canvases }];
  });
  const inventory = CITY_LANDMARKS.map(({ build, clearFences, ...descriptor }) =>
    [descriptor, typeof build === 'function', typeof clearFences === 'function']);
  return {
    ...Object.fromEntries(entries),
    inventory: { city: inventory.length, descriptors: hash(JSON.stringify(inventory)), treeClear: hash(JSON.stringify(TREE_CLEAR)) },
  };
}

const geography = process.argv.includes('--geography');
const actual = packages ? await packageFingerprints() : geography ? await geographicFingerprints() : {
  ...Object.fromEntries(landmarks.map(landmark => [landmark.name, fingerprint(landmark)])),
  passage: CUTO_PASSAGE,
};

if (process.argv.includes('--snapshot')) {
  console.log(JSON.stringify(actual, null, 2));
} else {
  const fixture = packages ? 'landmark-packages-2242da8.json' : geography ? 'architecture-geography-2242da8.json'
    : 'architecture-landmarks-2242da8.json';
  const expected = JSON.parse(readFileSync(new URL('./fixtures/' + fixture, import.meta.url)));
  assert.deepEqual(actual, expected);
  if (packages) console.log('Complete landmarks match geometry, collision, placement and canvas commands.');
  else if (geography) {
    const count = Object.values(actual).reduce((total, entry) => total + entry.siteCount, 0);
    console.log(`Geometry, materials, bounds, collisions and placement match the pre-extraction snapshot for ${count} city landmarks.`);
  } else console.log('Landmark geometry, UVs, colors, material batches, bounds, collisions and placement match 2242da8.');
}
