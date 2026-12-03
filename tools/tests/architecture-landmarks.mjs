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
const urbanFamilies = process.argv.includes('--urban-families');
const palaceChurchMonument = process.argv.includes('--palace-church-monument');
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
  createElement: () => packages || urbanFamilies || palaceChurchMonument ? tracedCanvas() : { getContext: () => context }, getElementById: () => null,
};

const { hooks } = await import('../../src/core.js');
hooks.ground = (x, z) => 12 + x / 1024 - z / 2048;
const { getLandmarkPackage, landmarkPackage } = await import('../../src/landmarks/package-builder.js');
const { passageNavigation } = await import('../../src/landmarks/passage-parts.js');
const ARCO_CUTO = landmarkPackage('landmark-arco-di-cuto');
const CUTO_PASSAGE = passageNavigation(getLandmarkPackage('landmark-arco-di-cuto').passage);
const { PONTE_AMM } = await import('../../src/lmc-g.js');
const { POLITEAMA, SANTUARIO } = await import('../../src/lmc-a.js');
const { POSTE } = await import('../../src/lmc-poste.js');
const { R2_G1 } = await import('../../src/lmc-r2-g1.js');
const { BATCH_I } = await import('../../src/lmc-batchI.js');
const { BATCH_J } = await import('../../src/lmc-batchJ.js');
const { CENTRO_LANDMARKS, buildCentroPackage } = await import('../../src/landmarks.js');

const hash = data => createHash('sha256').update(data).digest('hex');
function bytes(array) {
  return Buffer.from(array.buffer, array.byteOffset, array.byteLength);
}

function snapshot(landmark, allowEmpty) {
  const { build, clearFences, ...placement } = landmark;
  const firstContext = { skip: new Set() };
  const group = build(firstContext);
  if (group === null && allowEmpty) return { placement: { ...placement, replaced: [...firstContext.skip] }, meshes: [], userData: null };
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

async function selectedLandmarkFingerprints() {
  verifyTeatroArchitecture();
  await verifyFountainArchitecture();
  await verifySanCataldoArchitecture();
  const { R2_P1 } = await import('../../src/lmc-r2.js');
  const landmarks = [
    ...BATCH_I, ...BATCH_J,
    ARCO_CUTO, PONTE_AMM, POLITEAMA, POSTE, SANTUARIO,
    R2_G1.find(landmark => landmark.name === 'Mura delle Cattive'),
    CENTRO_LANDMARKS.find(landmark => landmark.name === 'Teatro Massimo'),
    ...R2_P1.filter(landmark => ['Palazzo Utveggio', 'Palazzo Dato', 'Palazzo Ziino'].includes(landmark.name)),
  ];
  return { ...Object.fromEntries(landmarks.map(landmark => [landmark.name, fingerprint(landmark)])), passage: CUTO_PASSAGE };
}
async function verifySanCataldoArchitecture() {
  const definition = getLandmarkPackage('landmark-san-cataldo');
  const { groups, centre, normal, footprint } = definition.centro;
  const { validateCentroPackage } = await import('../../src/landmarks/centro-schema.js');
  const invalid = structuredClone(definition.centro);
  invalid.groups.find(group => group.linear).linear.count = 1;
  assert.throws(() => validateCentroPackage(invalid, (field, reason) => { throw Error(field + ' ' + reason); }), /linear/);

  const polygon = window.PALERMO_DATA.buildings.find(site => site.id === footprint).p;
  const datum = Math.min(...polygon.flatMap((x, i) => i % 2 ? [] : [hooks.ground(x, polygon[i + 1])]));
  const centres = new Set();
  let total = 0;
  for (const { name } of groups) {
    const group = buildCentroPackage(definition, { terrain: hooks.ground, onlyGroup: name });
    assert.ok(group.userData.tris > 0, name);
    total += group.userData.tris;
    for (const { geometry, userData } of group.children) {
      const { position, normal: normals, uv, color } = geometry.attributes;
      assert.equal(position.count, normals.count);
      assert.equal(position.count, uv.count);
      assert.equal(position.count, color.count);
      for (const attribute of [position, normals, uv, color]) assert.ok(attribute.array.every(Number.isFinite), name);
      assert.ok(geometry.index.array.every(i => i < position.count));
      geometry.computeBoundingBox();
      if (name === 'stereobate') assert.ok(geometry.boundingBox.min.y >= datum - 0.801);
      if (name === 'three-domes') {
        const crown = geometry.boundingBox.max.y;
        assert.ok(Math.abs(crown - datum - 15.28) < 0.001);
        for (let i = 0; i < position.count; i++) {
          if (crown - position.getY(i) > 0.001) continue;
          const x = position.getX(i) - centre[0], z = position.getZ(i) - centre[1];
          centres.add(Math.round(x * normal[1] - z * normal[0]) || 0);
        }
      }
      geometry.dispose();
      userData.releaseMaterial();
    }
  }
  assert.deepEqual([...centres].sort((a, b) => a - b), [-4, 0, 4], 'three separate roof crowns on the long axis');
  const ctx = { skip: new Set() };
  const model = CENTRO_LANDMARKS.find(site => site.name === definition.placement.name).build(ctx);
  assert.deepEqual([...ctx.skip], [footprint]);
  assert.equal(model.userData.tris, total, 'streamed and isolated architecture agree');
  for (const mesh of model.children) { mesh.geometry.dispose(); mesh.userData.releaseMaterial(); }
}

async function verifyFountainArchitecture() {
  const definition = getLandmarkPackage('landmark-fontana-pretoria');
  const { groups, fountain } = definition.centro;
  const find = name => groups.find(group => group.name === name);
  const { validateRadialFountain } = await import('../../src/landmarks/fountain-schema.js');
  const invalid = (change, expected) => {
    const model = structuredClone(definition.centro);
    change(model);
    assert.throws(() => validateRadialFountain(model, (path, reason) => { throw Error(path + ' ' + reason); }), expected);
  };
  invalid(model => { model.groups.find(g => g.name === 'basins').spouts[0][0] = 'missing'; }, /spouts/);
  invalid(model => { model.groups.find(g => g.name === 'precinct').postSpacing = 1e-10; }, /postSpacing/);
  invalid(model => { model.fountain.carvings['river-beard'][0].extra = true; }, /extra/);
  assert.equal(find('herms').placements.length, 8);
  assert.equal(find('rivers').placements.length, 4);
  assert.equal(find('stairs').risers, 9);
  const spouts = find('basins').spouts.flat();
  assert.equal(spouts.length, 24);
  assert.equal(new Set(spouts).size, 5);
  const tazze = fountain.carvings[find('shaft').carving].filter(p => p.kind === 'profile' && p.uvScale);
  assert.equal(tazze.length, 3);
  assert.ok(tazze.every(bowl => bowl.scale[0] > bowl.scale[2]));
  const walls = definition.placement.walls;
  const fence = find('precinct').fence;
  assert.equal(walls.length, fence.length + 32 + 24);
  assert.deepEqual(walls.slice(0, fence.length), fence.map((p, i) =>
    [...p, ...fence[(i + 1) % fence.length]].map(n => Math.round(n * 10) / 10)));
  const release = group => group.children.forEach(mesh => { mesh.geometry.dispose(); mesh.userData.releaseMaterial(); });
  const options = { terrain: hooks.ground };
  const entire = buildCentroPackage(definition, options);
  assert.equal(entire.children.length, 3);
  assert.equal(entire.getObjectByName('landmarks-pretrail').material.alphaTest, 0.45);
  let triangles = 0;
  for (const { name } of groups) {
    const group = buildCentroPackage(definition, { ...options, onlyGroup: name });
    assert.ok(group.children.length > 0, name);
    for (const mesh of group.children) {
      const { attributes, index } = mesh.geometry;
      assert.deepEqual(Object.keys(attributes).sort(), ['color', 'normal', 'position', 'uv']);
      assert.ok(Object.values(attributes).every(a => a.count === attributes.position.count && a.array.every(Number.isFinite)));
      assert.ok(index.array.every(i => i < attributes.position.count));
      triangles += index.count / 3;
    }
    release(group);
  }
  assert.equal(triangles, entire.userData.tris, 'independent architecture groups cover the complete fountain');
  release(entire);
}
function verifyTeatroArchitecture() {
  const definition = getLandmarkPackage('landmark-teatro-massimo');
  const { centre, normal, frames, groups } = definition.centro;
  const columnRow = groups.find(group => group.name === 'corinthian-colonnade');
  assert.equal(columnRow.instances.length, 10);
  assert.equal(columnRow.instances.filter(site => site.at[2] === 75.2).length, 6, 'hexastyle entrance');
  const release = group => group.children.forEach(mesh => { mesh.geometry.dispose(); mesh.userData.releaseMaterial(); });
  const domeAt = terrain => buildCentroPackage(definition, { onlyGroup: 'auditorium', terrain });
  const level = domeAt(() => 0);
  const sloping = domeAt(hooks.ground);
  const mesh = level.getObjectByName('landmarks-teDome');
  const other = sloping.getObjectByName(mesh.name);
  const [offsetX, , offsetZ] = frames.auditorium.offset;
  const length = Math.hypot(...normal);
  const x = centre[0] + (normal[1] * offsetX + normal[0] * offsetZ) / length;
  const z = centre[1] + (-normal[0] * offsetX + normal[1] * offsetZ) / length;
  const points = mesh.geometry.attributes.position;
  let eave = 0;
  for (let i = 0; i < points.count; i++) eave = Math.max(eave, Math.hypot(points.getX(i) - x, points.getZ(i) - z));
  assert.ok(Math.abs(2 * eave - 28.73) < 0.001, 'documented auditorium dome diameter');
  const footprint = window.PALERMO_DATA.buildings.find(site => site.id === definition.centro.footprint).p;
  let datum = Infinity;
  for (let i = 0; i < footprint.length; i += 2) datum = Math.min(datum, hooks.ground(footprint[i], footprint[i + 1]));
  assert.ok(Math.abs(other.geometry.attributes.position.getY(0) - points.getY(0) - datum) < 0.0001, 'lowest footprint terrain sample');
  assert.equal(mesh.material, other.material);
  assert.notEqual(mesh.geometry, other.geometry);
  let disposals = 0;
  mesh.material.addEventListener('dispose', () => disposals++);
  release(level);
  assert.equal(disposals, 0, 'second tile still owns the shared dome material');
  release(sloping);
  assert.equal(disposals, 1, 'last tile releases the material');
  const rebuilt = domeAt(() => 0);
  assert.deepEqual(rebuilt.getObjectByName(mesh.name).geometry.attributes.position.array, points.array);
  release(rebuilt);
  const stairs = buildCentroPackage(definition, { onlyGroup: 'monumental-stair', terrain: () => 0 });
  const stairPositions = stairs.children[0].geometry.attributes.position;
  const levels = new Set();
  for (let i = 0; i < stairPositions.count; i++) if (stairPositions.getY(i) > 0) levels.add(stairPositions.getY(i).toFixed(4));
  assert.equal(levels.size, 24, 'one tread per physical riser');
  assert.ok(levels.has('3.8000'));
  release(stairs);
}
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
  const { R2_P1, R2_P2 } = await import('../../src/lmc-r2.js');
  const active = new Set(CITY_LANDMARKS);
  const modules = [
    'lmc-batchA', 'lmc-batchB', 'lmc-batchC', 'lmc-batchD', 'lmc-batchE', 'lmc-batchF', 'lmc-batchG',
    'lmc-batchH', 'lmc-batchK', 'lmc-batchL', 'lmc-batchM', 'lmc-batchN', 'lmc-batchO', 'lmc-batchP',
    'lmc-batchQ', 'lmc-batchR', 'lmc-batchT', 'lmc-carmine', 'lmc-gesu', 'lmc-magione', 'lmc-martorana',
    'lmc-pieta', 'lmc-port', 'lmc-poste', 'lmc-r2-c1', 'lmc-r2-g2', 'lmc-r2-p1', 'lmc-r2-p2', 'lmc-r2-v1',
    'lmc-r2-v2', 'lmc-r2-x1', 'lmc-r2-x2', 'lmc-r2-c2', 'lmc-salvatore', 'lmc-sandomenico', 'lmc-sanfrancesco',
    'lmc-santacita', 'lmc-santagostino', 'lmc-santateresa', 'lmc-santignazio', 'lmc-teatini', 'lmc-towns',
  ];
  const paintedChurchNames = new Set([
    'Chiesa di Santa Ninfa dei Crociferi', 'Chiesa di San Matteo al Cassaro',
    "Chiesa di Sant'Anna la Misericordia", 'Chiesa di Santa Maria degli Angeli (La Gancia)',
  ]);
  const masonryChurchNames = new Set([
    'Chiesa di San Giorgio dei Genovesi', 'Chiesa di Santa Maria la Nova',
    "Chiesa di Sant'Eulalia dei Catalani", 'Chiesa di San Sebastiano',
  ]);
  const terracedChurchNames = new Set([
    'Chiesa di San Nicolo da Tolentino', 'Chiesa di San Mattia e Noviziato dei Crociferi',
    "Chiesa di Sant'Antonio abate", 'Chiesa di Santa Maria di Valverde',
  ]);
  const bandedChurchNames = new Set([
    "Chiesa di Sant'Orsola", 'Chiesa della Madonna del Lume',
    "Chiesa di Sant'Antonio di Padova", 'Chiesa di Santa Maria della Grotta al Cassaro',
  ]);
  const result = {};
  for (const name of modules) {
    const sites = name === 'lmc-port' ? CITY_LANDMARKS.filter(site => site.name === 'Floating dock')
      : name === 'lmc-batchA' ? CITY_LANDMARKS.filter(site => paintedChurchNames.has(site.name))
      : name === 'lmc-batchB' ? CITY_LANDMARKS.filter(site => masonryChurchNames.has(site.name))
      : name === 'lmc-batchC' ? CITY_LANDMARKS.filter(site => terracedChurchNames.has(site.name))
      : name === 'lmc-batchD' ? CITY_LANDMARKS.filter(site => bandedChurchNames.has(site.name))
      : name === 'lmc-r2-p1' ? R2_P1
      : name === 'lmc-r2-p2' ? R2_P2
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

async function urbanFamilyFingerprints() {
  const { CITY_LANDMARKS } = await import('../../src/landmarks-city.js');
  const { TREE_CLEAR } = await import('../../src/tree-clear.js');
  const { R2_G2 } = await import('../../src/lmc-r2-g2.js');
  const names = new Set([
    'Mondello cabins north', 'Mondello cabins centre', 'Mondello cabins Valdesi 1', 'Mondello cabins Valdesi 2',
    'Mondello lamps north', 'Mondello lamps middle', 'Mondello lamps south', 'Mondello harbour and tower',
    'Mondello harbour front', 'Hotel La Torre', 'Palazzo on Piazza Mondello', 'Giardino Inglese', 'Piazza Mondello',
    'Porta Nuova (passage)', 'Porta dei Greci', "Porta Sant'Agata", 'Porta Carini, west pylon', 'Porta Carini, east pylon',
    ...R2_G1.map(site => site.name), ...R2_G2.map(site => site.name), ARCO_CUTO.name, 'Porta Nuova',
  ]);
  const sites = [...CITY_LANDMARKS, ...CENTRO_LANDMARKS].filter(site => names.has(site.name));
  assert.equal(sites.length, 34);
  assert.equal(sites.length, names.size);
  const terrains = {
    slope: hooks.ground,
    intertidal: (x, z) => z < -9000 && z > -10200 && x > -3200 && x < -2500
      ? 0.3 + Math.sin(z / 8) / 4 : 12 + x / 1024 - z / 2048,
  };
  const scenes = Object.fromEntries(Object.entries(terrains).map(([name, terrain]) => {
    hooks.ground = terrain;
    return [name, Object.fromEntries(sites.map(site => {
      const start = canvasTrace.length;
      const model = fingerprint(site, site.name === 'Porta Nuova (passage)');
      const canvases = canvasTrace.slice(start).map(({ canvas, operations }) =>
        [canvas.width, canvas.height, operations.length, hash(JSON.stringify(operations))]);
      return [site.name, { ...model, canvases }];
    }))];
  }));
  return {
    order: sites.map(site => site.name), scenes, passage: CUTO_PASSAGE,
    treeClear: hash(JSON.stringify(TREE_CLEAR)),
  };
}

const geography = process.argv.includes('--geography');
// R2_P2 and Batches C, B and D were captured at 4005f15, 779bba0, 57a32dd and 0822d9f with their original renderers.
const palaceChurchMonumentReference = palaceChurchMonument && JSON.parse(readFileSync(new URL(
  './fixtures/palace-church-monument-78ffa66.json', import.meta.url,
), 'utf8'));
async function palaceChurchMonumentFingerprints() {
  const { CITY_LANDMARKS } = await import('../../src/landmarks-city.js');
  const { TREE_CLEAR } = await import('../../src/tree-clear.js');
  const { groups } = palaceChurchMonumentReference;
  const names = new Set(Object.values(groups).flat());
  const sites = CITY_LANDMARKS.filter(site => names.has(site.name));
  assert.equal(sites.length, names.size);
  const terrains = { slope: hooks.ground, alternating: (x, z) => 12 + x / 1024 - z / 2048 + Math.sin(x / 8 + z / 6) * 0.9 };
  const scenes = Object.fromEntries(Object.entries(terrains).map(([name, terrain]) => {
    hooks.ground = terrain;
    return [name, Object.fromEntries(sites.map(site => {
      const model = fingerprint(site);
      const canvases = canvasTrace.splice(0).map(({ canvas, operations }) =>
        [canvas.width, canvas.height, operations.length, hash(JSON.stringify(operations))]);
      return [site.name, { ...model, canvases }];
    }))];
  }));
  return { groups, order: sites.map(site => site.name), scenes, treeClear: hash(JSON.stringify(TREE_CLEAR)) };
}
const actual = palaceChurchMonument ? await palaceChurchMonumentFingerprints()
  : urbanFamilies ? await urbanFamilyFingerprints() : packages ? await packageFingerprints()
    : geography ? await geographicFingerprints() : await selectedLandmarkFingerprints();

if (process.argv.includes('--snapshot')) {
  console.log(JSON.stringify(actual, null, 2));
} else {
  const fixture = packages ? 'landmark-packages-2242da8.json' : geography ? 'architecture-geography-2242da8.json'
    : 'architecture-landmarks-2242da8.json';
  const expected = palaceChurchMonumentReference || JSON.parse(readFileSync(urbanFamilies
    ? new URL('./fixtures/urban-families-78ffa66.json', import.meta.url)
    : new URL('./fixtures/' + fixture, import.meta.url), 'utf8'));
  if (urbanFamilies) {
    // The historical first build painted every central texture. Keep the exact original paint trace
    // for every surface used by the gate, now that textures are acquired by their visible mesh.
    const gate = expected.scenes.slope['Porta Nuova'];
    const originalPainterOrder = ['ashlar', 'rustic', 'plaster', 'marble', 'lead', 'tile', 'red', 'balus', 'rail', 'majolica'];
    assert.equal(gate.canvases.length, originalPainterOrder.length);
    gate.canvases = gate.canvases.filter((_, i) => Object.hasOwn(gate.meshes, 'landmarks-' + originalPainterOrder[i]));
  }
  if (!packages && !urbanFamilies && !geography && !palaceChurchMonument) {
    const updated = JSON.parse(readFileSync(new URL('./fixtures/teatro-massimo-modernization.json', import.meta.url), 'utf8'));
    // Keep the historical placement, material ordering, wing masonry and front inscription hash checks.
    const teatro = expected['Teatro Massimo'];
    teatro.userData = updated.userData;
    Object.assign(teatro.meshes, updated.meshes);
  }
  assert.deepEqual(actual, expected);
  if (palaceChurchMonument || urbanFamilies) console.log(`Landmark geometry, collision, placement and canvas commands match across two terrains for ${actual.order.length} sites.`);
  else if (packages) console.log('Complete landmarks match geometry, collision, placement and canvas commands.');
  else if (geography) {
    const count = Object.values(actual).reduce((total, entry) => total + entry.siteCount, 0);
    console.log(`Geometry, materials, bounds, collisions and placement match the pre-extraction snapshot for ${count} city landmarks.`);
  } else console.log('Landmark geometry and placement match the original fixtures and the Teatro Massimo architectural revisions.');
}
