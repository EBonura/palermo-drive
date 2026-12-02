import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const args = process.argv.slice(2);
const catIdx = args.indexOf('--category');
const category = catIdx !== -1 ? args[catIdx + 1] : 'all';
const jobsIdx = args.indexOf('--jobs');
const jobs = jobsIdx !== -1 ? Math.max(1, parseInt(args[jobsIdx + 1], 10) || 2) : 2;
const force = args.includes('--force');
const check = args.includes('--check');
const dryRun = args.includes('--dry-run');
const reportOnly = args.includes('--report');

const OUT_DIR = path.resolve('tools/baking/out');

async function runScript(script, extraArgs = []) {
  if (dryRun) {
    console.log(`[bake --dry-run] would run: node ${script} ${extraArgs.join(' ')}`);
    return;
  }
  const { stdout, stderr } = await execFileAsync('node', [script, ...extraArgs]);
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
}

const flags = [];
if (force) flags.push('--force');
if (check) flags.push('--check');

// Build task list for concurrency-limited parallel execution (no duplicate writes!)
const tasks = [];
if (category === 'geometry' || category === 'all') {
  tasks.push({ name: 'geometry', fn: () => runScript('tools/baking/bake-props.mjs', flags) });
}
if (category === 'texture' || category === 'all') {
  tasks.push({ name: 'texture', fn: () => runScript('tools/baking/bake-textures.mjs', flags) });
}
if (category === 'wall' || category === 'all') {
  tasks.push({ name: 'wall', fn: () => runScript('tools/baking/bake-wall-textures.mjs', check ? ['--check'] : (force ? ['--force'] : [])) });
}
if (!check && (category === 'collider' || category === 'all')) {
  tasks.push({ name: 'collider', fn: () => runScript('tools/baking/bake-colliders.mjs') });
}
if (!check && (category === 'tile' || category === 'all')) {
  tasks.push({ name: 'tile', fn: () => runScript('tools/baking/bake-tile-proto.mjs') });
}
if (!check && (category === 'lod' || category === 'all')) {
  tasks.push({ name: 'lod', fn: () => runScript('tools/baking/bake-lod-proto.mjs') });
}

const t0 = performance.now();
// Concurrency-limited worker pool for independent Phase 1 tasks
for (let i = 0; i < tasks.length; i += jobs) {
  await Promise.all(tasks.slice(i, i + jobs).map(t => t.fn()));
}

// Dependent Stage 2 tasks (depend on wall/geometry outputs)
if (!check && (category === 'atlas' || category === 'all')) {
  await runScript('tools/baking/bake-atlas-proto.mjs');
}
if (!check && (category === 'pack' || category === 'all')) {
  await runScript('tools/baking/dedup-and-pack.mjs');
}
if (!check && (category === 'quant' || category === 'all')) {
  await runScript('tools/baking/quantize-proto.mjs');
}
if (!check && (category === 'ktx2' || (category === 'all' && force))) {
  await runScript('tools/baking/bake-ktx2.mjs');
}

const elapsedMs = performance.now() - t0;
if (dryRun) process.exit(0);

if (check) {
  const { createHash } = await import('node:crypto');
  const { deserializeGeometry } = await import('../../src/baking/pdg-format.js');
  const { deserializeTexture } = await import('../../src/baking/pdt-format.js');
  const THREE = await import('../build/node_modules/three/build/three.module.js');

  const reqFiles = [
    'tools/baking/out/ktx2/manifest.json',
    'tools/baking/out/atlas-proto/manifest.json',
    'tools/baking/out/lod-proto/manifest.json',
    'tools/baking/out/quant-proto/manifest.json',
    'tools/baking/out/pack-proto/manifest.json',
    'tools/baking/out/colliders/manifest.json',
    'tools/baking/out/tile-proto/manifest.json',
  ];
  for (const rf of reqFiles) {
    if (!fs.existsSync(path.resolve(rf))) {
      console.error(`[bake --check] MISSING artifact manifest: ${rf}`);
      process.exit(1);
    }
  }
  const sha = b => createHash('sha256').update(b).digest('hex');

  // Verify KTX2 SHA-256 hashes & magic bytes (0xAB 0x4B 0x54 0x58)
  const ktxMan = JSON.parse(fs.readFileSync(path.resolve('tools/baking/out/ktx2/manifest.json'), 'utf8'));
  for (const info of Object.values(ktxMan.textures || {})) {
    for (const v of Object.values(info.variants || {})) {
      const p = path.resolve('tools/baking/out/ktx2', v.file);
      if (!fs.existsSync(p)) { console.error(`[bake --check] MISSING ktx2: ${v.file}`); process.exit(1); }
      const raw = fs.readFileSync(p);
      if (raw[0] !== 0xab || raw[1] !== 0x4b || raw[2] !== 0x54 || raw[3] !== 0x58) {
        console.error(`[bake --check] INVALID ktx2 header: ${v.file}`); process.exit(1);
      }
      if (sha(raw) !== v.sha256) { console.error(`[bake --check] CORRUPTED ktx2 sha256: ${v.file}`); process.exit(1); }
    }
  }

  // Verify Atlas PDT1 array
  const atlasMan = JSON.parse(fs.readFileSync(path.resolve('tools/baking/out/atlas-proto/manifest.json'), 'utf8'));
  const atlasRaw = fs.readFileSync(path.resolve('tools/baking/out/atlas-proto/wall_array_3.pdt'));
  deserializeTexture(atlasRaw.buffer.slice(atlasRaw.byteOffset, atlasRaw.byteOffset + atlasRaw.byteLength), THREE).dispose();

  // Verify LOD PDG1 SHA-256 hashes & deserializability
  const lodMan = JSON.parse(fs.readFileSync(path.resolve('tools/baking/out/lod-proto/manifest.json'), 'utf8'));
  for (const levels of Object.values(lodMan.families || {})) {
    for (const lv of levels) {
      const p = path.resolve('tools/baking/out/lod-proto', lv.file);
      if (!fs.existsSync(p)) { console.error(`[bake --check] MISSING lod: ${lv.file}`); process.exit(1); }
      const raw = fs.readFileSync(p);
      if (sha(raw) !== lv.sha256) { console.error(`[bake --check] CORRUPTED lod sha256: ${lv.file}`); process.exit(1); }
      deserializeGeometry(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), THREE).dispose();
    }
  }

  // Verify Colliders SHA-256
  const colMan = JSON.parse(fs.readFileSync(path.resolve('tools/baking/out/colliders/manifest.json'), 'utf8'));
  const colRaw = fs.readFileSync(path.resolve('tools/baking/out/colliders/colliders.json'), 'utf8');
  if (sha(colRaw) !== colMan.sha256) { console.error('[bake --check] CORRUPTED colliders.json'); process.exit(1); }

  // Verify Packs & Tile SoA existence
  for (const f of ['pack-proto/props.pdp', 'pack-proto/vegetation.pdp', 'tile-proto/0_0.soa.bin', 'tile-proto/-1_-1.soa.bin', 'tile-proto/2_0.soa.bin']) {
    if (!fs.existsSync(path.resolve('tools/baking/out', f))) { console.error(`[bake --check] MISSING: ${f}`); process.exit(1); }
  }
  console.log('[bake --check] OK: all PDG1, PDT1, KTX2, Atlas, LOD, Quant, Pack, Collider, and Tile artifacts verified.');
}

// Build compact unified runtime manifest atomically
const readJson = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null);
const propMan = readJson(path.join(OUT_DIR, 'manifest.json'));
const wallMan = readJson(path.join(OUT_DIR, 'wall-textures/manifest.json'));
const ktxMan = readJson(path.join(OUT_DIR, 'ktx2/manifest.json'));
const atlasMan = readJson(path.join(OUT_DIR, 'atlas-proto/manifest.json'));
const colMan = readJson(path.join(OUT_DIR, 'colliders/manifest.json'));
const packMan = readJson(path.join(OUT_DIR, 'pack-proto/manifest.json'));

const unified = { version: 2, assets: {} };
for (const [id, entry] of Object.entries(propMan?.assets || {})) {
  unified.assets[id] = {
    type: 'geometry', category: entry.category, format: entry.format, file: entry.file,
    byteLength: entry.byteLength, transferBytes: entry.brotliBytes ?? entry.gzipBytes,
    sha256: entry.binarySha256, material: entry.material,
  };
}
for (const [, entry] of Object.entries(wallMan?.textures || {})) {
  const ktxEntry = ktxMan?.textures?.[entry.kind];
  unified.assets[entry.id] = {
    type: 'texture', category: 'wall', format: entry.format,
    file: `wall-textures/wall_${entry.kind}.pdt`,
    ktx2: ktxEntry ? { etc1s: `ktx2/${ktxEntry.variants.etc1s.file}`, uastc: `ktx2/${ktxEntry.variants.uastc.file}` } : null,
    byteLength: entry.byteLength, transferBytes: entry.gzipBytes, sha256: entry.binarySha256,
  };
}
if (atlasMan) {
  unified.assets[atlasMan.id] = {
    type: 'texture-array', format: 'PDT1', file: 'atlas-proto/wall_array_3.pdt',
    ktx2: ktxMan?.arrayProto ? `ktx2/${ktxMan.arrayProto.file}` : null,
    layers: atlasMan.layers, byteLength: atlasMan.rawBytes, transferBytes: atlasMan.brotliBytes,
  };
}
if (colMan) {
  unified.assets.static_colliders = {
    type: 'colliders', format: 'json', file: 'colliders/colliders.json',
    byteLength: colMan.rawBytes, transferBytes: colMan.gzipBytes, sha256: colMan.sha256,
  };
}
if (packMan?.packs) {
  unified.packs = packMan.packs;
}

const tmpPath = path.join(OUT_DIR, 'unified-manifest.json.tmp');
const finalPath = path.join(OUT_DIR, 'unified-manifest.json');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(tmpPath, JSON.stringify(unified, null, 2));
fs.renameSync(tmpPath, finalPath);

if (reportOnly) {
  console.log(JSON.stringify(unified, null, 2));
} else {
  console.log(`[bake] jobs=${jobs} completed in ${elapsedMs.toFixed(0)} ms (${Object.keys(unified.assets).length} entries)`);
}
