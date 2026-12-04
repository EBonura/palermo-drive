import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpus, tmpdir } from 'node:os';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { brotliCompressSync } from 'node:zlib';

const root = fileURLToPath(new URL('../..', import.meta.url));
const { values } = parseArgs({ options: {
  baseline: { type: 'string', default: '2242da8' },
  pairs: { type: 'string', default: '15' },
  warmup: { type: 'string', default: '4' },
  out: { type: 'string' },
} });
const pairs = Number(values.pairs), warmup = Number(values.warmup);
assert.ok(Number.isInteger(pairs) && pairs >= 10, 'Use at least ten paired measurements');
assert.ok(Number.isInteger(warmup) && warmup >= 0);

const three = new URL('./node_modules/three/', import.meta.url);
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
const ignore = () => {};
globalThis.requestAnimationFrame = ignore;
const context = new Proxy({
  measureText: text => ({ width: text.length * 8 }),
  createLinearGradient: () => ({ addColorStop: ignore }),
  createRadialGradient: () => ({ addColorStop: ignore }),
}, { get: (target, key) => Reflect.has(target, key) ? target[key] : ignore });
globalThis.document = { createElement: () => ({ getContext: () => context }), getElementById: () => null };

function dispose(group) {
  for (const mesh of group.children) mesh.geometry.dispose();
}

async function load(directory, baseline = false) {
  const asset = file => import(pathToFileURL(path.join(directory, 'src', file)).href);
  const cutoSource = existsSync(path.join(directory, 'src', 'lmc-cuto.js')) ? 'lmc-cuto.js' : 'landmarks/package-builder.js';
  const [{ hooks }, kit, cuto, { POSTE }, { PONTE_AMM: PONTE }, { POLITEAMA }, { R2_G1 }, { CENTRO_LANDMARKS }] =
    await Promise.all(['core.js', 'lmc-kit.js', cutoSource, 'lmc-poste.js', 'lmc-g.js', 'lmc-a.js',
      'lmc-r2-g1.js', 'landmarks.js'].map(asset));
  const ARCO_CUTO = cuto.ARCO_CUTO ?? cuto.landmarkPackage('landmark-arco-di-cuto');
  hooks.ground = (x, z) => 12 + x / 1024 - z / 2048;
  const build = model => model.build({ skip: new Set() });
  // Warm the actual marble and masonry material definitions in both module graphs.
  dispose(build(ARCO_CUTO));
  const M = kit.frame(0, 12, 0, 0, 1);
  let column;
  if (baseline) {
    const source = readFileSync(path.join(directory, 'src/lmc-cuto.js'), 'utf8');
    const start = source.indexOf('function column(M, cx)');
    const end = source.indexOf('\nfunction lantern', start);
    assert.ok(start >= 0 && end > start, 'The baseline contains the original column builder');
    const legacy = new Function('bx', 'cyl', 'PI', source.slice(start, end) + '\nreturn column;')(kit.bx, kit.cyl, kit.PI);
    column = x => legacy(M, x);
  } else {
    const [{ emitArchitecture }, { landmarkPart, landmarkPartSink }] = await Promise.all([
      asset('architecture/generators.js'), asset('architecture/landmark-parts.js'),
    ]);
    const definition = landmarkPart('column-cuto-doric');
    const sink = landmarkPartSink(M);
    column = x => emitArchitecture(definition, sink, x);
  }
  const columns = count => () => {
    kit.begin(12);
    for (let i = 0; i < count; i++) column((i - (count - 1) / 2) * 4.2);
    return [kit.end('Doric column sample')];
  };
  const cattive = R2_G1.find(model => model.name === 'Mura delle Cattive');
  const massimo = CENTRO_LANDMARKS.find(model => model.name === 'Teatro Massimo');
  const group = (...models) => () => models.map(build);
  return {
    oneColumn: columns(1), sixColumns: columns(6), hundredColumns: columns(100),
    building: group(POSTE), buildings: group(POSTE, massimo, ARCO_CUTO),
    monument: group(ARCO_CUTO), urbanLandmarks: group(ARCO_CUTO, PONTE, POLITEAMA, POSTE, cattive, massimo),
  };
}

function time(build, iterations) {
  let generate = 0, release = 0;
  const geometrySize = { triangles: 0, vertices: 0, meshes: 0, typedArrayBytes: 0 };
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    const models = build();
    const built = performance.now();
    for (const model of models) dispose(model);
    const done = performance.now();
    generate += built - start;
    release += done - built;
    if (i !== 0) continue;
    const buffers = new Set();
    for (const model of models) for (const mesh of model.children) {
      const { geometry } = mesh;
      const positions = geometry.getAttribute('position').count;
      geometrySize.vertices += positions;
      geometrySize.triangles += (geometry.index?.count ?? positions) / 3;
      geometrySize.meshes++;
      for (const attribute of Object.values(geometry.attributes)) buffers.add(attribute.array.buffer);
      if (geometry.index) buffers.add(geometry.index.array.buffer);
    }
    for (const buffer of buffers) geometrySize.typedArrayBytes += buffer.byteLength;
  }
  return { generate: generate / iterations, release: release / iterations, geometrySize };
}

function distribution(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const q = p => {
    const index = (sorted.length - 1) * p, first = Math.floor(index);
    return sorted[first] + (sorted[Math.ceil(index)] - sorted[first]) * (index - first);
  };
  return { median: q(0.5), p10: q(0.1), p90: q(0.9) };
}

const snapshot = mkdtempSync(path.join(tmpdir(), 'pd-architecture-bench-'));
const git = args => execFileSync('git', args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
try {
  const baseline = git(['rev-parse', '--verify', '--end-of-options', values.baseline + '^{commit}']).toString().trim();
  const assetModules = git(['ls-tree', '-r', '--name-only', baseline, 'assets']).toString()
    .split(/\r?\n/).filter(file => file.endsWith('.js'));
  const tar = git(['archive', '--format=tar', baseline, 'src', ...assetModules]);
  execFileSync('tar', ['-xf', '-', '-C', snapshot], { input: tar, maxBuffer: 32 * 1024 * 1024 });
  const original = await load(snapshot, true);
  const candidate = await load(root);
  const volume = { oneColumn: 40, sixColumns: 12, hundredColumns: 2, building: 2 };
  const results = {};
  for (const name of Object.keys(original)) {
    const samples = [];
    for (let i = -warmup; i < pairs; i++) {
      global.gc?.();
      const entry = {};
      for (const arm of i % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']) {
        entry[arm] = time((arm === 'baseline' ? original : candidate)[name], volume[name] ?? 1);
      }
      assert.deepEqual(entry.baseline.geometrySize, entry.candidate.geometrySize, name + ' geometry size');
      if (i >= 0) samples.push(entry);
    }
    const [first] = samples;
    results[name] = {
      iterations: volume[name] ?? 1, ...first.baseline.geometrySize,
      distributions: Object.fromEntries(['generate', 'release'].map(metric => {
        const times = arm => samples.map(sample => sample[arm][metric]);
        return [metric, { baseline: distribution(times('baseline')), candidate: distribution(times('candidate')),
          pairedDelta: distribution(samples.map(sample => sample.candidate[metric] - sample.baseline[metric])) }];
      })),
      samples,
    };
  }
  const architectureDirectory = path.join(root, 'src/architecture');
  const additionalModules = readdirSync(architectureDirectory).filter(file => file.endsWith('.js')).sort()
    .map(file => readFileSync(path.join(architectureDirectory, file)));
  const { manifest } = await import('../../src/engine/assets/compiled.js');
  const report = JSON.stringify({
    baseline, candidateManifest: manifest.hash, node: process.version, platform: process.platform,
    cpu: cpus()[0]?.model, pairs, warmup, pairStartGC: Boolean(global.gc),
    scope: 'CPU generation and geometry disposal with actual landmark code. Canvas painter operations use stubs.',
    newArchitectureModuleBytes: { source: additionalModules.reduce((sum, module) => sum + module.length, 0),
      brotliTogether: brotliCompressSync(Buffer.concat(additionalModules)).length },
    results,
  }, null, 2) + '\n';
  if (values.out) writeFileSync(values.out, report);
  else process.stdout.write(report);
} finally {
  rmSync(snapshot, { recursive: true, force: true });
}
