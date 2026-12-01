import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import * as THREE from 'three';

const root = fileURLToPath(new URL('../..', import.meta.url));
const counts = [1, 100, 1000, 10000];
const { values } = parseArgs({ options: {
  baseline: { type: 'string', default: '2242da8' },
  samples: { type: 'string', default: '21' },
  warmup: { type: 'string', default: '6' },
} });
const samples = Number(values.samples), warmup = Number(values.warmup);
if (!Number.isSafeInteger(samples) || samples < 2 || !Number.isSafeInteger(warmup) || warmup < 0) {
  throw new RangeError('--samples requires at least two samples and --warmup a nonnegative integer');
}

const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const revision = git(['rev-parse', '--verify', '--end-of-options', values.baseline + '^{commit}']).toString('utf8').trim();
const color = hex => new THREE.Color(hex);
const measure = (times, key, work) => {
  const started = performance.now();
  const result = work();
  times[key] = performance.now() - started;
  return result;
};

async function loadAssetRuntime(directory) {
  const load = file => import(pathToFileURL(path.join(directory, file)).href);
  const [compiled, writer, catalog, compiler] = await Promise.all([
    load('src/engine/assets/compiled.js'), load('src/geometry/mesh-builder.js'),
    load('src/props/street-furniture.js'), load('tools/build/assets.mjs'),
  ]);
  return {
    directory, entries: compiled.entries, manifest: compiled.manifest, MeshBuilder: writer.createMeshBuilder(THREE),
    makeCatalog: catalog.createFurnitureCatalog, makeMaterial: catalog.createFurnitureMaterial,
    compileAssets: compiler.compileAssets,
  };
}

function legacyCafe(runtime) {
  const source = readFileSync(path.join(runtime.directory, 'src', 'props.js'), 'utf8');
  const start = source.indexOf('// Cafe set (front +z)');
  const variant = source.indexOf('  // the second look of the same set', start);
  assert.ok(start !== -1 && variant > start, 'The baseline must contain the original café builder');
  const snippet = source.slice(start, variant);
  const draft = 'const mb = new MB(), ch = chairModel(), tb = tableModel();';
  assert.ok(snippet.includes(draft), 'The baseline must expose the original raw component generation');
  const build = new Function('MB', 'C', 'def', 'prepare',
    snippet.replace(draft, 'const mb = new MB(), [ch, tb] = prepare(chairModel, tableModel);') + '\n}');
  const collider = /^\s+cafe_set:\s*(\{[^{}]+\})/m.exec(source);
  assert.ok(collider, 'baseline café collider');
  return {
    collider: new Function('return ' + collider[1])(),
    makeFocused(times = {}) {
      let parts;
      const models = {};
      function assemble(prepare) {
        let geometry;
        build(runtime.MeshBuilder, color, (_id, builder) => { geometry = builder.geo(); }, prepare);
        return geometry;
      }
      return {
        build() {
          models.cafe_set = assemble((chair, table) =>
            (parts = measure(times, 'legacyGeometryGeneration', () => [chair(), table()])));
          return models.cafe_set;
        },
        assemble: () => assemble(() => parts),
        reuse: () => models.cafe_set,
      };
    },
  };
}

function geometryBytes(geometry) {
  return (geometry.index?.array.byteLength ?? 0) +
    Object.values(geometry.attributes).reduce((total, attribute) => total + attribute.array.byteLength, 0);
}

const digest = geometry => createHash('sha256').update(JSON.stringify([
  geometry.index ? [...geometry.index.array] : null,
  Object.entries(geometry.attributes).map(([name, attribute]) => [name, [...attribute.array]]),
])).digest('hex');

function trial(runtime, count, makeFocused, collider) {
  const times = {};
  const compiled = measure(times, 'compile', () => runtime.compileAssets(runtime.directory));
  assert.equal(compiled.manifest.hash, runtime.manifest.hash, 'Benchmark requires current compiled assets for both revisions');
  const catalog = measure(times, 'validationAndRegistration', () => runtime.makeCatalog(runtime.entries));
  const models = new Map(), policies = new Set(), renderMaterials = new Set();
  measure(times, 'catalogGeometry', () => catalog.register(runtime.MeshBuilder, color, (id, geometry, material) => {
    models.set(id, geometry);
    policies.add(JSON.stringify(material));
    renderMaterials.add(material.dbl);
  }));
  const catalogGeometries = new Set(models.values());
  const focused = makeFocused(catalog, times);
  const geometry = measure(times, 'focusedColdBuild', () => focused.build());
  const prepared = measure(times, 'focusedAssemblyWithPreparedComponents', () => focused.assemble());
  prepared.dispose();
  const repeatedBuilds = 1000;
  let reuseHits = 0;
  measure(times, 'sharedLookup', () => {
    for (let i = 0; i < repeatedBuilds; i++) if (focused.reuse() === geometry) reuseHits++;
  });
  times.sharedLookup /= repeatedBuilds;
  assert.equal(reuseHits, repeatedBuilds);
  const material = measure(times, 'material', () => runtime.makeMaterial(THREE, false));
  const instances = measure(times, 'instanceAllocation', () => new THREE.InstancedMesh(geometry, material, count));
  const matrix = new THREE.Matrix4(), heading = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const position = new THREE.Vector3(), scale = new THREE.Vector3(1, 1, 1);
  measure(times, 'instanceTransformsAndBounds', () => {
    for (let i = 0; i < count; i++) {
      matrix.compose(position.set(i % 20, 0, Math.floor(i / 20)), heading.setFromAxisAngle(up, i % 8 * Math.PI / 4), scale);
      instances.setMatrixAt(i, matrix);
    }
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingSphere();
  });
  const colliders = measure(times, 'colliderRecordAllocation', () =>
    Array.from({ length: count }, (_, index) => ({ index, circles: collider.c })));
  const resources = {
    catalogDefinitions: runtime.entries.length,
    catalogModels: models.size,
    catalogGeometries: catalogGeometries.size,
    catalogGeometryBytes: [...catalogGeometries].reduce((total, value) => total + geometryBytes(value), 0),
    catalogMaterialPolicies: policies.size,
    catalogRenderMaterials: renderMaterials.size,
    focusedGeometries: 1,
    focusedMaterials: 1,
    focusedBatches: 1,
    focusedTriangles: count * (geometry.index?.count ?? geometry.attributes.position.count) / 3,
    focusedGeometryBytes: geometryBytes(geometry),
    instanceMatrixBytes: instances.instanceMatrix.array.byteLength,
    sharedLookupHits: reuseHits,
  };
  measure(times, 'dispose', () => {
    colliders.length = 0;
    instances.dispose();
    geometry.dispose();
    material.dispose();
  });
  measure(times, 'catalogDispose', () => {
    for (const owned of catalogGeometries) owned.dispose();
    models.clear();
  });
  return { times, resources };
}

function metrics(runs) {
  return Object.fromEntries(Object.keys(runs[0].times).map(key => {
    const sorted = runs.map(run => run.times[key]).sort((a, b) => a - b);
    const median = (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
    return [key, { median: +median.toFixed(5), p95: +sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(5) }];
  }));
}

function componentCache(composer, definition) {
  const report = [];
  for (let pass = 0; pass < 2; pass++) {
    const { tree, batches, movable, stats } = composer.build(definition, { diagnostics: true });
    const releaseTree = node => {
      node.geometry?.dispose();
      for (const child of node.children) releaseTree(child);
    };
    releaseTree(tree);
    for (const batch of [...batches, ...movable.flatMap(part => part.batches)]) batch.geometry.dispose();
    report.push(stats);
  }
  return { cold: report[0], warm: report[1] };
}

const tempRoot = path.resolve(tmpdir());
const tempPrefix = 'pd-asset-benchmark-';
const temp = mkdtempSync(path.join(tempRoot, tempPrefix));
try {
  const archive = git(['archive', '--format=tar', revision, 'src', 'assets/definitions', 'tools/build/assets.mjs']);
  execFileSync('tar', ['-xf', '-', '-C', temp], { input: archive });
  const [baseline, candidate, { CompositionModelBuilder }] = await Promise.all([
    loadAssetRuntime(temp), loadAssetRuntime(root), import('../../src/geometry/composition-model.js'),
  ]);
  const original = legacyCafe(baseline);
  const candidateCafe = catalog => {
    const definition = catalog.registry.get('cafe_set');
    const composer = new CompositionModelBuilder(candidate.MeshBuilder, color, catalog.registry);
    const build = () => composer.build(definition).batches[0].geometry;
    return { build, reuse: build, assemble: () => composer.build(definition, { parameters: {} }).batches[0].geometry };
  };
  const catalog = candidate.makeCatalog(candidate.entries);
  const originalGeometry = original.makeFocused().build(), composedGeometry = candidateCafe(catalog).build();
  assert.equal(digest(composedGeometry), digest(originalGeometry), 'Both builds must use the same café geometry');
  assert.deepEqual(catalog.colliders.cafe_set, original.collider);
  originalGeometry.dispose();
  composedGeometry.dispose();

  const cache = componentCache(new CompositionModelBuilder(candidate.MeshBuilder, color, catalog.registry),
    catalog.registry.get('cafe_set'));
  const before = count => trial(baseline, count, (_catalog, times) => original.makeFocused(times), original.collider);
  const after = count => trial(candidate, count, candidateCafe, catalog.colliders.cafe_set);
  const results = counts.map(count => {
    const runs = [[], []];
    for (let iteration = -warmup; iteration < samples; iteration++) {
      const order = Math.abs(iteration) % 2 ? [[1, after], [0, before]] : [[0, before], [1, after]];
      for (const [index, run] of order) {
        const result = run(count);
        if (iteration >= 0) runs[index].push(result);
      }
    }
    const [beforeSample, afterSample] = runs.map(values => ({ times: metrics(values), resources: values[0].resources }));
    return { count, baseline: beforeSample, candidate: afterSample };
  });
  console.log(JSON.stringify({
    node: process.version, three: THREE.REVISION, baseline: revision, samples, warmup,
    catalogHashes: { baseline: baseline.manifest.hash, candidate: candidate.manifest.hash },
    scope: 'CPU-only. Whole-catalog timings include all definitions in each revision. Focused cold build combines model generation and assembly for the same café asset. Prepared assembly reuses raw components, which isolates assembly without the final shared-model lookup. One batch uses one shared geometry and material.',
    rawComponentCache: { baseline: null, candidate: cache }, results,
  }, null, 2));
} finally {
  if (path.dirname(path.resolve(temp)) === tempRoot && path.basename(temp).startsWith(tempPrefix)) {
    rmSync(temp, { recursive: true, force: true });
  }
}
